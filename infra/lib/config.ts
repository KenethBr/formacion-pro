import { RemovalPolicy } from 'aws-cdk-lib';
import * as logs from 'aws-cdk-lib/aws-logs';

export type StageName = 'dev' | 'prod';

export interface StageConfig {
  stage: StageName;
  projectName: string;
  alertEmail?: string;
  enableWaf: boolean;
  enableSecretsManager: boolean;
  customDomainName?: string;
  acmCertificateArn?: string;
  monthlyBudgetUsd: number;
  apiRateLimit: number;
  apiBurstLimit: number;
  apiDailyQuota: number;
  logRetention: logs.RetentionDays;
  removalPolicy: RemovalPolicy;
  ddbReadCapacity: number;
  ddbWriteCapacity: number;
  enablePitr: boolean;
  terminationProtection: boolean;
}

function parseBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return fallback;
}

export function buildStageConfig(
  stage: StageName,
  context: {
    alertEmail?: string;
    enableWaf?: unknown;
    enableSecretsManager?: unknown;
    customDomainName?: string;
    acmCertificateArn?: string;
    budgetUsd?: string;
  }
): StageConfig {
  const isProd = stage === 'prod';

  return {
    stage,
    projectName: 'formacionpro',
    alertEmail: context.alertEmail?.trim() || undefined,
    enableWaf: parseBool(context.enableWaf, isProd),
    enableSecretsManager: parseBool(context.enableSecretsManager, false),
    customDomainName: context.customDomainName?.trim() || undefined,
    acmCertificateArn: context.acmCertificateArn?.trim() || undefined,
    monthlyBudgetUsd: context.budgetUsd ? Number(context.budgetUsd) : isProd ? 10 : 1,
    apiRateLimit: isProd ? 100 : 20,
    apiBurstLimit: isProd ? 200 : 40,
    apiDailyQuota: isProd ? 50000 : 5000,
    logRetention: isProd ? logs.RetentionDays.THREE_MONTHS : logs.RetentionDays.ONE_MONTH,
    removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    // 2 RCU/WCU on table + 2 GSIs = 6 RCU / 6 WCU total (well inside 25 RCU / 25 WCU Always Free)
    ddbReadCapacity: isProd ? 5 : 2,
    ddbWriteCapacity: isProd ? 5 : 2,
    enablePitr: isProd,
    terminationProtection: isProd,
  };
}
