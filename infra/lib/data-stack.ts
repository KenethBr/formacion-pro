import { CfnOutput, Duration, Stack, type StackProps } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as s3 from 'aws-cdk-lib/aws-s3';
import type { Construct } from 'constructs';
import type { StageConfig } from './config';

export interface DataStackProps extends StackProps {
  config: StageConfig;
}

export class DataStack extends Stack {
  public readonly workshopsTable: dynamodb.Table;
  public readonly assetsBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props);
    const { config } = props;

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

    // GSI1: list all workshops ordered by startAt
    this.workshopsTable.addGlobalSecondaryIndex({
      indexName: 'GSI1',
      partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
      readCapacity: config.ddbReadCapacity,
      writeCapacity: config.ddbWriteCapacity,
    });

    // GSI2: filter workshops by category ordered by startAt
    this.workshopsTable.addGlobalSecondaryIndex({
      indexName: 'GSI2',
      partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING },
      projectionType: dynamodb.ProjectionType.ALL,
      readCapacity: config.ddbReadCapacity,
      writeCapacity: config.ddbWriteCapacity,
    });

    // Private S3 bucket for brochures & evidences accessed strictly via presigned URLs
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
