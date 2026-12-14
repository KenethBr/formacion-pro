#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack';
import { AuthStack } from '../lib/auth-stack';
import { buildStageConfig, type StageName } from '../lib/config';
import { DataStack } from '../lib/data-stack';
import { EventsStack } from '../lib/events-stack';
import { FrontendStack } from '../lib/frontend-stack';
import { ObservabilityStack } from '../lib/observability-stack';

const app = new cdk.App();

const rawStage = (app.node.tryGetContext('stage') || 'dev') as string;
if (rawStage !== 'dev' && rawStage !== 'prod') {
  throw new Error(`Unsupported stage "${rawStage}". Use -c stage=dev or -c stage=prod.`);
}
const stage: StageName = rawStage;

const config = buildStageConfig(stage, {
  alertEmail: app.node.tryGetContext('alertEmail'),
  enableWaf: app.node.tryGetContext('enableWaf'),
  enableSecretsManager: app.node.tryGetContext('enableSecretsManager'),
  customDomainName: app.node.tryGetContext('customDomainName'),
  acmCertificateArn: app.node.tryGetContext('acmCertificateArn'),
  budgetUsd: app.node.tryGetContext('budgetUsd'),
});

const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
};

const prefix = `FormacionPro-${stage}`;

const dataStack = new DataStack(app, `${prefix}-Data`, {
  env,
  config,
  terminationProtection: config.terminationProtection,
});

const authStack = new AuthStack(app, `${prefix}-Auth`, {
  env,
  config,
  terminationProtection: config.terminationProtection,
});

const eventsStack = new EventsStack(app, `${prefix}-Events`, {
  env,
  config,
  workshopsTable: dataStack.workshopsTable,
});

const apiStack = new ApiStack(app, `${prefix}-Api`, {
  env,
  config,
  workshopsTable: dataStack.workshopsTable,
  assetsBucket: dataStack.assetsBucket,
  userPool: authStack.userPool,
  eventBus: eventsStack.eventBus,
});

const frontendStack = new FrontendStack(app, `${prefix}-Frontend`, {
  env,
  config,
  restApi: apiStack.restApi,
});

const observabilityStack = new ObservabilityStack(app, `${prefix}-Observability`, {
  env,
  config,
  restApi: apiStack.restApi,
  workshopsTable: dataStack.workshopsTable,
  lambdaFunctions: [...apiStack.monitoredFunctions, eventsStack.notificationsFn, eventsStack.remindersFn],
  deadLetterQueue: eventsStack.deadLetterQueue,
  notificationsTopic: eventsStack.notificationsTopic,
});

// Cost Governance tags across all stacks and resources
cdk.Tags.of(app).add('Project', 'Workshops');
cdk.Tags.of(app).add('Application', 'FormacionPro');
cdk.Tags.of(app).add('Env', stage === 'prod' ? 'Prod' : 'Dev');
cdk.Tags.of(app).add('ManagedBy', 'AWS-CDK');
