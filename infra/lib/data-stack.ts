/**
 * Stack de datos (`DataStack`): tabla single-table en DynamoDB (con GSI1/GSI2) y bucket S3 privado de archivos.
 * Depende de `StageConfig` y exporta `workshopsTable`, `assetsBucket` y sus CfnOutputs.
 */
import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

/** Propiedades de entrada para `DataStack`. */
export interface DataStackProps extends StackProps {
  config: StageConfig;
}

/** Provisiona la tabla DynamoDB de talleres/inscripciones y el bucket S3 privado de folletos. */
export class DataStack extends Stack {
  public readonly workshopsTable: dynamodb.Table;
  public readonly assetsBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props);
    const { config } = props;

    // Tabla single-table en modo PROVISIONED (dentro de 25 RCU/WCU Always Free), cifrado AWS y PITR en prod
    this.workshopsTable = new dynamodb.Table(this, 'WorkshopsTable', {
      tableName: `${config.projectName}-workshops-${config.stage}`,
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PROVISIONED,
      readCapacity: config.ddbReadCapacity,
      writeCapacity: config.ddbWriteCapacity,
      encryption: dynamodb.TableEncryption.AWS_MANAGED,
      pointInTimeRecoverySpecification: {
        pointInTimeRecoveryEnabled: config.enablePitr,
      },
      removalPolicy: config.removalPolicy,
    });

    // GSI1: lista todos los talleres ordenados por fecha de inicio (startAt)
    this.workshopsTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
      readCapacity: config.ddbReadCapacity,
      writeCapacity: config.ddbWriteCapacity,
    });

    // GSI2: filtra talleres por categoría ordenados por startAt
    this.workshopsTable.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
      readCapacity: config.ddbReadCapacity,
      writeCapacity: config.ddbWriteCapacity,
    });

    // Bucket S3 privado para folletos y evidencias: sin acceso público, TLS obligatorio y acceso solo vía presigned URLs
    this.assetsBucket = new s3.Bucket(this, 'AssetsBucket', {
      bucketName: `${config.projectName}-assets-${config.stage}-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      encryption: s3.BucketEncryption.S3_MANAGED,
      enforceSSL: true,
      versioned: config.stage === 'prod',
      removalPolicy: config.removalPolicy,
      autoDeleteObjects: config.stage === 'dev',
      lifecycleRules: [
        {
          id: 'AbortIncompleteMultipartUploads',
          abortIncompleteMultipartUploadAfter: Duration.days(7),
        },
      ],
      cors: [
        {
          allowedMethods: [s3.HttpMethods.GET, s3.HttpMethods.PUT, s3.HttpMethods.HEAD],
          allowedOrigins: ['*'],
          allowedHeaders: ['*'],
          maxAge: 3000,
        },
      ],
    });

    new CfnOutput(this, 'WorkshopsTableName', {
      value: this.workshopsTable.tableName,
      description: 'DynamoDB single-table name for workshops and registrations',
    });

    new CfnOutput(this, 'WorkshopsTableArn', {
      value: this.workshopsTable.tableArn,
      description: 'DynamoDB table ARN',
    });

    new CfnOutput(this, 'AssetsBucketName', {
      value: this.assetsBucket.bucketName,
      description: 'Private S3 bucket for brochures and workshop files',
    });
  }
}
