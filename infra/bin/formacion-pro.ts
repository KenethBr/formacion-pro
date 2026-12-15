#!/usr/bin/env node
/**
 * Punto de entrada de la app AWS CDK de FormacionPro.
 * Instancia en orden los stacks Data, Auth, Events, Api, Frontend y Observability,
 * y aplica etiquetas globales de gobernanza de costos.
 */
import * as cdk from 'aws-cdk-lib';
import { ApiStack } from '../lib/api-stack';
import { AuthStack } from '../lib/auth-stack';
import { buildStageConfig, type StageName } from '../lib/config';
import { DataStack } from '../lib/data-stack';
import { EventsStack } from '../lib/events-stack';
import { FrontendStack } from '../lib/frontend-stack';
import { ObservabilityStack } from '../lib/observability-stack';

const app = new cdk.App();

// Valida el entorno destino recibido vía `-c stage=dev|prod`
const rawStage = (app.node.tryGetContext('stage') || 'dev') as string;
if (rawStage !== 'dev' && rawStage !== 'prod') {
  throw new Error(`Unsupported stage "${rawStage}". Use -c stage=dev or -c stage=prod.`);
}
const stage: StageName = rawStage;

// Resuelve configuración del entorno (seguridad, límites y Capa Gratuita)
const config = buildStageConfig(stage, {
  alertEmail: app.node.tryGetContext('alertEmail'),
  enableWaf: app.node.tryGetContext('enableWaf'),
  enableSecretsManager: app.node.tryGetContext('enableSecretsManager'),
  customDomainName: app.node.tryGetContext('customDomainName'),
  acmCertificateArn: app.node.tryGetContext('acmCertificateArn'),
  budgetUsd: app.node.tryGetContext('budgetUsd'),
});

// Región por defecto us-east-1 (requerida para WAFv2 CLOUDFRONT y certificados ACM)
const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION || 'us-east-1',
};

const prefix = `FormacionPro-${stage}`;

// Stacks con estado crítico: protegen datos e identidades con terminationProtection en prod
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

// Bus de eventos, notificaciones SNS, DLQ y recordatorios programados
const eventsStack = new EventsStack(app, `${prefix}-Events`, {
  env,
  config,
  workshopsTable: dataStack.workshopsTable,
});

// API Gateway REST, autorizador Cognito, Lambdas CRUD y CodeDeploy
const apiStack = new ApiStack(app, `${prefix}-Api`, {
  env,
  config,
  workshopsTable: dataStack.workshopsTable,
  assetsBucket: dataStack.assetsBucket,
  userPool: authStack.userPool,
  eventBus: eventsStack.eventBus,
});

// S3 privado con OAC, CloudFront (SPA + proxy /api y /api/*) y WAFv2 opcional
const frontendStack = new FrontendStack(app, `${prefix}-Frontend`, {
  env,
  config,
  restApi: apiStack.restApi,
});

// Alarmas CloudWatch, dashboard operativo y AWS Budgets
const observabilityStack = new ObservabilityStack(app, `${prefix}-Observability`, {
  env,
  config,
  restApi: apiStack.restApi,
  workshopsTable: dataStack.workshopsTable,
  lambdaFunctions: [...apiStack.monitoredFunctions, eventsStack.notificationsFn, eventsStack.remindersFn],
  deadLetterQueue: eventsStack.deadLetterQueue,
  notificationsTopic: eventsStack.notificationsTopic,
});

// Etiquetas globales de gobernanza de costos para todos los recursos
cdk.Tags.of(app).add('Project', 'Workshops');
cdk.Tags.of(app).add('Application', 'FormacionPro');
cdk.Tags.of(app).add('Env', stage === 'prod' ? 'Prod' : 'Dev');
cdk.Tags.of(app).add('ManagedBy', 'AWS-CDK');
