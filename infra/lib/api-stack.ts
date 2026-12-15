/**
 * Stack de API (`ApiStack`): API Gateway REST (stage `/api`), autorizador Cognito JWT,
 * validadores JSON Schema, 9 funciones Lambda con mínimo privilegio IAM y CodeDeploy Blue/Green & Canary.
 * Depende de `DataStack`, `AuthStack` y `EventsStack`; exporta `restApi`, `monitoredFunctions` y CfnOutputs.
 */
import * as path from 'path';
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as apigateway from 'aws-cdk-lib/aws-apigateway';
import * as cloudwatch from 'aws-cdk-lib/aws-cloudwatch';
import * as codedeploy from 'aws-cdk-lib/aws-codedeploy';
import type * as cognito from 'aws-cdk-lib/aws-cognito';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import type * as events from 'aws-cdk-lib/aws-events';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import type * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

/** Propiedades de entrada para `ApiStack`. */
export interface ApiStackProps extends StackProps {
  config: StageConfig;
  workshopsTable: dynamodb.ITable;
  assetsBucket: s3.IBucket;
  userPool: cognito.IUserPool;
  eventBus: events.IEventBus;
}

/** Expone la API REST serverless de talleres, inscripciones y folletos sobre API Gateway y Lambda. */
export class ApiStack extends Stack {
  public readonly restApi: apigateway.RestApi;
  public readonly apiStageName = 'api';
  public readonly monitoredFunctions: NodejsFunction[] = [];

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);
    const { config, workshopsTable, assetsBucket, userPool, eventBus } = props;

    const apiAccessLogGroup = new logs.LogGroup(this, 'ApiAccessLogs', {
      logGroupName: `/aws/apigateway/${config.projectName}-api-${config.stage}`,
      retention: config.logRetention,
      removalPolicy: config.removalPolicy,
    });

    // API Gateway REST regional (stage /api) con X-Ray, métricas, throttling y access logs JSON
    this.restApi = new apigateway.RestApi(this, 'WorkshopsRestApi', {
      restApiName: `${config.projectName}-api-${config.stage}`,
      description: `FormacionPro Serverless Workshops REST API (${config.stage})`,
      cloudWatchRole: true,
      endpointConfiguration: {
        types: [apigateway.EndpointType.REGIONAL],
      },
      deployOptions: {
        stageName: this.apiStageName,
        tracingEnabled: true,
        metricsEnabled: true,
        throttlingRateLimit: config.apiRateLimit,
        throttlingBurstLimit: config.apiBurstLimit,
        accessLogDestination: new apigateway.LogGroupLogDestination(apiAccessLogGroup),
        accessLogFormat: apigateway.AccessLogFormat.jsonWithStandardFields({
          caller: true,
          httpMethod: true,
          ip: true,
          protocol: true,
          requestTime: true,
          resourcePath: true,
          responseLength: true,
          status: true,
          user: true,
        }),
      },
      defaultCorsPreflightOptions: {
        allowOrigins: apigateway.Cors.ALL_ORIGINS,
        allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        allowHeaders: ['Content-Type', 'Authorization', 'X-Amz-Date', 'X-Api-Key', 'X-Amz-Security-Token'],
      },
    });

    // Asegura cabeceras CORS también en respuestas 4XX/5XX generadas directamente por API Gateway (ej. 401/403)
    const corsResponseHeaders = {
      'gatewayresponse.header.Access-Control-Allow-Origin': "'*'",
      'gatewayresponse.header.Access-Control-Allow-Headers':
        "'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token'",
      'gatewayresponse.header.Access-Control-Allow-Methods': "'GET,POST,PUT,DELETE,OPTIONS'",
    };

    this.restApi.addGatewayResponse('Default4xxCors', {
      type: apigateway.ResponseType.DEFAULT_4XX,
      responseHeaders: corsResponseHeaders,
    });

    this.restApi.addGatewayResponse('Default5xxCors', {
      type: apigateway.ResponseType.DEFAULT_5XX,
      responseHeaders: corsResponseHeaders,
    });

    // Usage Plan con throttling y cuota diaria para control de abuso y costos
    const usagePlan = this.restApi.addUsagePlan('DefaultUsagePlan', {
      name: `${config.projectName}-usage-plan-${config.stage}`,
      throttle: {
        rateLimit: config.apiRateLimit,
        burstLimit: config.apiBurstLimit,
      },
      quota: {
        limit: config.apiDailyQuota,
        period: apigateway.Period.DAY,
      },
    });
    usagePlan.addApiStage({ stage: this.restApi.deploymentStage });

    // Autorizador JWT de Cognito para rutas protegidas de estudiantes y administradores
    const cognitoAuthorizer = new apigateway.CognitoUserPoolsAuthorizer(this, 'CognitoAuthorizer', {
      authorizerName: `${config.projectName}-cognito-auth-${config.stage}`,
      cognitoUserPools: [userPool],
      resultsCacheTtl: Duration.minutes(5),
    });

    const authMethodOptions: apigateway.MethodOptions = {
      authorizer: cognitoAuthorizer,
      authorizationType: apigateway.AuthorizationType.COGNITO,
    };

    // Validador de request y modelos JSON Schema para rechazar payloads inválidos antes de invocar Lambda
    const bodyValidator = new apigateway.RequestValidator(this, 'BodyRequestValidator', {
      restApi: this.restApi,
      requestValidatorName: `${config.projectName}-body-validator-${config.stage}`,
      validateRequestBody: true,
      validateRequestParameters: true,
    });

    const createWorkshopModel = new apigateway.Model(this, 'CreateWorkshopModel', {
      restApi: this.restApi,
      modelName: 'CreateWorkshopInput',
      contentType: 'application/json',
      schema: {
        schema: apigateway.JsonSchemaVersion.DRAFT4,
        title: 'CreateWorkshopInput',
        type: apigateway.JsonSchemaType.OBJECT,
        required: ['name', 'description', 'category', 'location', 'startAt', 'endAt', 'capacity'],
        properties: {
          name: { type: apigateway.JsonSchemaType.STRING, minLength: 3, maxLength: 120 },
          description: { type: apigateway.JsonSchemaType.STRING, minLength: 10, maxLength: 2000 },
          category: { type: apigateway.JsonSchemaType.STRING, minLength: 2, maxLength: 50 },
          location: { type: apigateway.JsonSchemaType.STRING, minLength: 2, maxLength: 200 },
          startAt: { type: apigateway.JsonSchemaType.STRING },
          endAt: { type: apigateway.JsonSchemaType.STRING },
          status: { type: apigateway.JsonSchemaType.STRING, enum: ['scheduled', 'cancelled'] },
          capacity: { type: apigateway.JsonSchemaType.INTEGER, minimum: 1, maximum: 1000 },
        },
      },
    });

    const updateWorkshopModel = new apigateway.Model(this, 'UpdateWorkshopModel', {
      restApi: this.restApi,
      modelName: 'UpdateWorkshopInput',
      contentType: 'application/json',
      schema: {
        schema: apigateway.JsonSchemaVersion.DRAFT4,
        title: 'UpdateWorkshopInput',
        type: apigateway.JsonSchemaType.OBJECT,
        minProperties: 1,
        properties: {
          name: { type: apigateway.JsonSchemaType.STRING, minLength: 3, maxLength: 120 },
          description: { type: apigateway.JsonSchemaType.STRING, minLength: 10, maxLength: 2000 },
          category: { type: apigateway.JsonSchemaType.STRING, minLength: 2, maxLength: 50 },
          location: { type: apigateway.JsonSchemaType.STRING, minLength: 2, maxLength: 200 },
          startAt: { type: apigateway.JsonSchemaType.STRING },
          endAt: { type: apigateway.JsonSchemaType.STRING },
          status: { type: apigateway.JsonSchemaType.STRING, enum: ['scheduled', 'cancelled'] },
          capacity: { type: apigateway.JsonSchemaType.INTEGER, minimum: 1, maximum: 1000 },
        },
      },
    });

    /** Crea una función Lambda Node.js 22 ARM64 con LogGroup dedicado, X-Ray y registro en `monitoredFunctions`. */
    const createFn = (
      constructId: string,
      fileName: string,
      shortName: string,
      extraEnv: Record<string, string> = {}
    ): NodejsFunction => {
      const logGroup = new logs.LogGroup(this, `${constructId}LogGroup`, {
        logGroupName: `/aws/lambda/${config.projectName}-${shortName}-${config.stage}`,
        retention: config.logRetention,
        removalPolicy: config.removalPolicy,
      });

      const fn = new NodejsFunction(this, constructId, {
        functionName: `${config.projectName}-${shortName}-${config.stage}`,
        projectRoot: path.join(__dirname, '../../backend'),
        depsLockFilePath: path.join(__dirname, '../../backend/package-lock.json'),
        entry: path.join(__dirname, `../../backend/src/handlers/${fileName}`),
        handler: 'handler',
        runtime: lambda.Runtime.NODEJS_22_X,
        architecture: lambda.Architecture.ARM_64,
        memorySize: 256,
        timeout: Duration.seconds(15),
        tracing: lambda.Tracing.ACTIVE,
        logGroup,
        environment: {
          STAGE: config.stage,
          ...extraEnv,
        },
        bundling: {
          minify: true,
          sourceMap: false,
          target: 'node22',
          externalModules: [],
        },
      });

      this.monitoredFunctions.push(fn);
      return fn;
    };

    /** Envuelve una Lambda con alias `live`, alarma CloudWatch y CodeDeploy (Canary en prod, Blue/Green en dev) con rollback automático. */
    const withBlueGreenAlias = (fn: NodejsFunction, idPrefix: string): lambda.Alias => {
      const alias = new lambda.Alias(this, `${idPrefix}LiveAlias`, {
        aliasName: 'live',
        version: fn.currentVersion,
      });

      const rollbackAlarm = new cloudwatch.Alarm(this, `${idPrefix}RollbackAlarm`, {
        alarmName: `${config.projectName}-${idPrefix.toLowerCase()}-deploy-errors-${config.stage}`,
        alarmDescription: `Triggers automatic CodeDeploy rollback if ${idPrefix} reports Lambda errors`,
        metric: alias.metricErrors({ period: Duration.minutes(1) }),
        threshold: 1,
        evaluationPeriods: 1,
        comparisonOperator: cloudwatch.ComparisonOperator.GREATER_THAN_OR_EQUAL_TO_THRESHOLD,
        treatMissingData: cloudwatch.TreatMissingData.NOT_BREACHING,
      });

      new codedeploy.LambdaDeploymentGroup(this, `${idPrefix}DeploymentGroup`, {
        alias,
        deploymentConfig:
          config.stage === 'prod'
            ? codedeploy.LambdaDeploymentConfig.CANARY_10PERCENT_5MINUTES
            : codedeploy.LambdaDeploymentConfig.ALL_AT_ONCE,
        alarms: [rollbackAlarm],
        autoRollback: {
          failedDeployment: true,
          stoppedDeployment: true,
          deploymentInAlarm: true,
        },
      });

      return alias;
    };

    // 1. GET /healthz — sin permisos de datos (mínimo privilegio IAM estricto)
    const healthFn = createFn('HealthFn', 'health.ts', 'health');

    // 2. GET /workshops — solo lectura en DynamoDB + alias CodeDeploy
    const listWorkshopsFn = createFn('ListWorkshopsFn', 'list-workshops.ts', 'list-workshops', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
    });
    workshopsTable.grantReadData(listWorkshopsFn);
    const listWorkshopsLive = withBlueGreenAlias(listWorkshopsFn, 'ListWorkshops');

    // 3. GET /workshops/{id} — lectura en DynamoDB y lectura en S3 para presigned URL de descarga
    const getWorkshopFn = createFn('GetWorkshopFn', 'get-workshop.ts', 'get-workshop', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
      ASSETS_BUCKET_NAME: assetsBucket.bucketName,
    });
    workshopsTable.grantReadData(getWorkshopFn);
    assetsBucket.grantRead(getWorkshopFn);

    // 4. POST /workshops — solo escritura en DynamoDB + PutEvents en EventBridge
    const createWorkshopFn = createFn('CreateWorkshopFn', 'create-workshop.ts', 'create-workshop', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
      EVENT_BUS_NAME: eventBus.eventBusName,
    });
    workshopsTable.grantWriteData(createWorkshopFn);
    eventBus.grantPutEventsTo(createWorkshopFn);

    // 5. PUT /workshops/{id} — lectura/escritura en DynamoDB + PutEvents
    const updateWorkshopFn = createFn('UpdateWorkshopFn', 'update-workshop.ts', 'update-workshop', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
      EVENT_BUS_NAME: eventBus.eventBusName,
    });
    workshopsTable.grantReadWriteData(updateWorkshopFn);
    eventBus.grantPutEventsTo(updateWorkshopFn);

    // 6. DELETE /workshops/{id} — lectura/escritura en DynamoDB + PutEvents
    const deleteWorkshopFn = createFn('DeleteWorkshopFn', 'delete-workshop.ts', 'delete-workshop', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
      EVENT_BUS_NAME: eventBus.eventBusName,
    });
    workshopsTable.grantReadWriteData(deleteWorkshopFn);
    eventBus.grantPutEventsTo(deleteWorkshopFn);

    // 7. POST /workshops/{id}/register — lectura/escritura en DynamoDB + PutEvents + alias CodeDeploy
    const registerWorkshopFn = createFn('RegisterWorkshopFn', 'register-workshop.ts', 'register-workshop', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
      EVENT_BUS_NAME: eventBus.eventBusName,
    });
    workshopsTable.grantReadWriteData(registerWorkshopFn);
    eventBus.grantPutEventsTo(registerWorkshopFn);
    const registerWorkshopLive = withBlueGreenAlias(registerWorkshopFn, 'RegisterWorkshop');

    // 8. GET /me/registrations — solo lectura en DynamoDB
    const myRegistrationsFn = createFn('MyRegistrationsFn', 'my-registrations.ts', 'my-registrations', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
    });
    workshopsTable.grantReadData(myRegistrationsFn);

    // 9. POST /workshops/{id}/brochure-url — lectura/escritura en DynamoDB y en bucket S3 de assets
    const brochureUrlFn = createFn('BrochureUrlFn', 'brochure-url.ts', 'brochure-url', {
      WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
      ASSETS_BUCKET_NAME: assetsBucket.bucketName,
    });
    workshopsTable.grantReadWriteData(brochureUrlFn);
    assetsBucket.grantReadWrite(brochureUrlFn);

    // Cableado de rutas y métodos HTTP en API Gateway
    const healthIntegration = new apigateway.LambdaIntegration(healthFn);
    this.restApi.root.addMethod('GET', healthIntegration);

    const healthResource = this.restApi.root.addResource('healthz');
    healthResource.addMethod('GET', healthIntegration);

    const workshopsResource = this.restApi.root.addResource('workshops');
    workshopsResource.addMethod('GET', new apigateway.LambdaIntegration(listWorkshopsLive));
    workshopsResource.addMethod('POST', new apigateway.LambdaIntegration(createWorkshopFn), {
      ...authMethodOptions,
      requestValidator: bodyValidator,
      requestModels: { 'application/json': createWorkshopModel },
    });

    const workshopByIdResource = workshopsResource.addResource('{id}');
    workshopByIdResource.addMethod('GET', new apigateway.LambdaIntegration(getWorkshopFn));
    workshopByIdResource.addMethod('PUT', new apigateway.LambdaIntegration(updateWorkshopFn), {
      ...authMethodOptions,
      requestValidator: bodyValidator,
      requestModels: { 'application/json': updateWorkshopModel },
    });
    workshopByIdResource.addMethod('DELETE', new apigateway.LambdaIntegration(deleteWorkshopFn), authMethodOptions);

    const registerResource = workshopByIdResource.addResource('register');
    registerResource.addMethod('POST', new apigateway.LambdaIntegration(registerWorkshopLive), authMethodOptions);

    const brochureResource = workshopByIdResource.addResource('brochure-url');
    brochureResource.addMethod('POST', new apigateway.LambdaIntegration(brochureUrlFn), authMethodOptions);

    const meResource = this.restApi.root.addResource('me');
    const myRegistrationsResource = meResource.addResource('registrations');
    myRegistrationsResource.addMethod(
      'GET',
      new apigateway.LambdaIntegration(myRegistrationsFn),
      authMethodOptions
    );

    new CfnOutput(this, 'ApiEndpoint', {
      value: this.restApi.url,
      description: 'Direct API Gateway REST API base URL (stage /api)',
    });

    new CfnOutput(this, 'RestApiId', {
      value: this.restApi.restApiId,
      description: 'API Gateway REST API ID',
    });
  }
}
