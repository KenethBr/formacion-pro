import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import AWSXRay from 'aws-xray-sdk-core';

const region = process.env.AWS_REGION || 'us-east-1';

function maybeTrace<T>(client: T): T {
  if (process.env.AWS_XRAY_DAEMON_ADDRESS && process.env.NODE_ENV !== 'test') {
    AWSXRay.setContextMissingStrategy('LOG_ERROR');
    return AWSXRay.captureAWSv3Client(client as never) as unknown as T;
  }
  return client;
}

const rawDynamo = maybeTrace(new DynamoDBClient({ region }));

export const defaultClients = {
  ddb: DynamoDBDocumentClient.from(rawDynamo, {
    marshallOptions: {
      removeUndefinedValues: true,
    },
  }),
  s3: maybeTrace(new S3Client({ region })),
  eventBridge: maybeTrace(new EventBridgeClient({ region })),
  sns: maybeTrace(new SNSClient({ region })),
};

export type AwsClients = typeof defaultClients;

let activeClients: AwsClients = defaultClients;

export function getClients(): AwsClients {
  return activeClients;
}

export function setClientsForTesting(overrides: Partial<AwsClients>): void {
  activeClients = {
    ...defaultClients,
    ...overrides,
  };
}

export function resetClients(): void {
  activeClients = defaultClients;
}
