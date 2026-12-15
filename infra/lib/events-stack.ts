/**
 * Stack de eventos (`EventsStack`): EventBridge Event Bus, SNS, SQS DLQ, notificaciones
 * asíncronas y recordatorios programados cada hora con EventBridge Scheduler.
 * Depende de `DataStack` (`workshopsTable`) y exporta `eventBus`, `notificationsTopic`,
 * `deadLetterQueue`, `notificationsFn`, `remindersFn` y sus CfnOutputs.
 */
import * as path from 'path';
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import type * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as events from 'aws-cdk-lib/aws-events';
import * as targets from 'aws-cdk-lib/aws-events-targets';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import { NodejsFunction } from 'aws-cdk-lib/aws-lambda-nodejs';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as scheduler from 'aws-cdk-lib/aws-scheduler';
import * as secretsmanager from 'aws-cdk-lib/aws-secretsmanager';
import * as sns from 'aws-cdk-lib/aws-sns';
import * as subscriptions from 'aws-cdk-lib/aws-sns-subscriptions';
import * as sqs from 'aws-cdk-lib/aws-sqs';
import * as ssm from 'aws-cdk-lib/aws-ssm';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

/** Propiedades de entrada para `EventsStack`. */
export interface EventsStackProps extends StackProps {
  config: StageConfig;
  workshopsTable: dynamodb.ITable;
}

/** Provisiona mensajería de dominio, manejo de fallos con DLQ y recordatorios programados. */
export class EventsStack extends Stack {
  public readonly eventBus: events.EventBus;
  public readonly notificationsTopic: sns.Topic;
  public readonly deadLetterQueue: sqs.Queue;
  public readonly notificationsFn: NodejsFunction;
  public readonly remindersFn: NodejsFunction;

  constructor(scope: Construct, id: string, props: EventsStackProps) {
    super(scope, id, props);
    const { config, workshopsTable } = props;

    // Bus personalizado para eventos de dominio de talleres e inscripciones
    this.eventBus = new events.EventBus(this, 'WorkshopsEventBus', {
      eventBusName: `${config.projectName}-bus-${config.stage}`,
    });

    // SQS DLQ cifrada con TLS obligatorio y retención de 14 días para capturar eventos fallidos
    this.deadLetterQueue = new sqs.Queue(this, 'EventsDeadLetterQueue', {
      queueName: `${config.projectName}-events-dlq-${config.stage}`,
      encryption: sqs.QueueEncryption.SQS_MANAGED,
      enforceSSL: true,
      retentionPeriod: Duration.days(14),
      removalPolicy: config.removalPolicy,
    });

    // Tópico SNS compartido para notificaciones de negocio y alarmas CloudWatch
    this.notificationsTopic = new sns.Topic(this, 'NotificationsTopic', {
      topicName: `${config.projectName}-notifications-${config.stage}`,
      displayName: `FormacionPro ${config.stage.toUpperCase()}`,
    });

    if (config.alertEmail) {
      this.notificationsTopic.addSubscription(new subscriptions.EmailSubscription(config.alertEmail));
    }

    // SSM Parameter Store estándar (gratuito) para configuración no sensible del canal activo
    new ssm.StringParameter(this, 'NotificationChannelParam', {
      parameterName: `/${config.projectName}/${config.stage}/notifications/channel`,
      stringValue: 'sns',
      description: 'Active notification channel (sns or webhook)',
    });

    // Secreto opcional en Secrets Manager (deshabilitado en dev para mantener costo $0 en Capa Gratuita)
    if (config.enableSecretsManager) {
      new secretsmanager.Secret(this, 'ExternalWebhookSecret', {
        secretName: `${config.projectName}/${config.stage}/webhook-credentials`,
        description: 'Optional external webhook/SMTP secret for FormacionPro notifications',
        generateSecretString: {
          secretStringTemplate: JSON.stringify({ webhookUrl: '' }),
          generateStringKey: 'signingToken',
        },
        removalPolicy: config.removalPolicy,
      });
    }

    const notificationsLogGroup = new logs.LogGroup(this, 'NotificationsLogGroup', {
      logGroupName: `/aws/lambda/${config.projectName}-notifications-${config.stage}`,
      retention: config.logRetention,
      removalPolicy: config.removalPolicy,
    });

    // Lambda ARM64 que procesa eventos de dominio con 2 reintentos asíncronos y respaldo en DLQ
    this.notificationsFn = new NodejsFunction(this, 'NotificationsFunction', {
      functionName: `${config.projectName}-notifications-${config.stage}`,
      projectRoot: path.join(__dirname, '../../backend'),
      depsLockFilePath: path.join(__dirname, '../../backend/package-lock.json'),
      entry: path.join(__dirname, '../../backend/src/handlers/notifications.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(15),
      tracing: lambda.Tracing.ACTIVE,
      logGroup: notificationsLogGroup,
      deadLetterQueue: this.deadLetterQueue,
      retryAttempts: 2,
      environment: {
        STAGE: config.stage,
        NOTIFICATIONS_TOPIC_ARN: this.notificationsTopic.topicArn,
      },
      bundling: {
        minify: true,
        sourceMap: false,
        target: 'node22',
        externalModules: [],
      },
    });

    // Mínimo privilegio IAM: solo sns:Publish sobre el tópico de notificaciones
    this.notificationsTopic.grantPublish(this.notificationsFn);

    // Regla EventBridge: enruta eventos de dominio a notificationsFn (3 reintentos, máx. 1 h y DLQ)
    new events.Rule(this, 'WorkshopDomainEventsRule', {
      ruleName: `${config.projectName}-domain-events-${config.stage}`,
      eventBus: this.eventBus,
      eventPattern: {
        source: ['formacionpro.workshops'],
        detailType: [
          'WORKSHOP_CREATED',
          'WORKSHOP_UPDATED',
          'WORKSHOP_CANCELLED',
          'WORKSHOP_DELETED',
          'STUDENT_REGISTERED',
        ],
      },
      targets: [
        new targets.LambdaFunction(this.notificationsFn, {
          deadLetterQueue: this.deadLetterQueue,
          maxEventAge: Duration.hours(1),
          retryAttempts: 3,
        }),
      ],
    });

    const remindersLogGroup = new logs.LogGroup(this, 'RemindersLogGroup', {
      logGroupName: `/aws/lambda/${config.projectName}-reminders-${config.stage}`,
      retention: config.logRetention,
      removalPolicy: config.removalPolicy,
    });

    // Lambda ARM64 que busca talleres próximos (24 h) y despacha recordatorios por SNS
    this.remindersFn = new NodejsFunction(this, 'RemindersFunction', {
      functionName: `${config.projectName}-reminders-${config.stage}`,
      projectRoot: path.join(__dirname, '../../backend'),
      depsLockFilePath: path.join(__dirname, '../../backend/package-lock.json'),
      entry: path.join(__dirname, '../../backend/src/handlers/reminders.ts'),
      handler: 'handler',
      runtime: lambda.Runtime.NODEJS_22_X,
      architecture: lambda.Architecture.ARM_64,
      memorySize: 256,
      timeout: Duration.seconds(30),
      tracing: lambda.Tracing.ACTIVE,
      logGroup: remindersLogGroup,
      environment: {
        STAGE: config.stage,
        WORKSHOPS_TABLE_NAME: workshopsTable.tableName,
        NOTIFICATIONS_TOPIC_ARN: this.notificationsTopic.topicArn,
      },
      bundling: {
        minify: true,
        sourceMap: false,
        target: 'node22',
        externalModules: [],
      },
    });

    // Mínimo privilegio IAM: lectura/escritura en DynamoDB y publicación en SNS
    workshopsTable.grantReadWriteData(this.remindersFn);
    this.notificationsTopic.grantPublish(this.remindersFn);

    // Rol IAM de mínimo privilegio para EventBridge Scheduler con protección confused deputy (aws:SourceAccount)
    const schedulerRole = new iam.Role(this, 'ReminderSchedulerRole', {
      assumedBy: new iam.ServicePrincipal('scheduler.amazonaws.com', {
        conditions: {
          StringEquals: {
            'aws:SourceAccount': this.account,
          },
        },
      }),
    });

    this.remindersFn.grantInvoke(schedulerRole);
    this.deadLetterQueue.grantSendMessages(schedulerRole);

    // Programación horaria (ventana flexible de 5 min) con 3 reintentos, máx. 1 h y respaldo en DLQ
    new scheduler.CfnSchedule(this, 'WorkshopReminderSchedule', {
      name: `${config.projectName}-reminders-24h-${config.stage}`,
      description: 'Checks every hour for workshops starting in 24 hours and sends reminders via SNS',
      scheduleExpression: 'rate(1 hour)',
      flexibleTimeWindow: {
        mode: 'FLEXIBLE',
        maximumWindowInMinutes: 5,
      },
      state: 'ENABLED',
      target: {
        arn: this.remindersFn.functionArn,
        roleArn: schedulerRole.roleArn,
        retryPolicy: {
          maximumRetryAttempts: 3,
          maximumEventAgeInSeconds: 3600,
        },
        deadLetterConfig: {
          arn: this.deadLetterQueue.queueArn,
        },
      },
    });

    new CfnOutput(this, 'EventBusName', {
      value: this.eventBus.eventBusName,
      description: 'Custom EventBridge Event Bus name',
    });

    new CfnOutput(this, 'NotificationsTopicArn', {
      value: this.notificationsTopic.topicArn,
      description: 'SNS Topic ARN for workshop notifications and alarms',
    });

    new CfnOutput(this, 'EventsDlqUrl', {
      value: this.deadLetterQueue.queueUrl,
      description: 'SQS Dead-Letter Queue URL for failed event deliveries',
    });
  }
}
