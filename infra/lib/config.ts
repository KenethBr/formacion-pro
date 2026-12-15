/**
 * Configuración por entorno (`dev` / `prod`) para los stacks CDK de FormacionPro.
 * Exporta `StageName`, `StageConfig` y `buildStageConfig` con ajustes de seguridad y Capa Gratuita.
 */
import { RemovalPolicy } from 'aws-cdk-lib';
import * as logs from 'aws-cdk-lib/aws-logs';

/** Entorno de despliegue soportado. */
export type StageName = 'dev' | 'prod';

/** Parámetros operativos, de seguridad y costos inyectados en todos los stacks. */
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

/** Convierte un valor del contexto CDK (`true`/`false`) a booleano usando un fallback. */
function parseBool(value: unknown, fallback: boolean): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    if (value.toLowerCase() === 'true') return true;
    if (value.toLowerCase() === 'false') return false;
  }
  return fallback;
}

/** Construye la configuración del entorno combinando valores por defecto y contexto CDK. */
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
    // WAFv2 deshabilitado por defecto en dev para proteger la Capa Gratuita
    enableWaf: parseBool(context.enableWaf, isProd),
    // Secrets Manager deshabilitado por defecto para evitar costo fijo mensual
    enableSecretsManager: parseBool(context.enableSecretsManager, false),
    customDomainName: context.customDomainName?.trim() || undefined,
    acmCertificateArn: context.acmCertificateArn?.trim() || undefined,
    monthlyBudgetUsd: context.budgetUsd ? Number(context.budgetUsd) : isProd ? 10 : 1,
    apiRateLimit: isProd ? 100 : 20,
    apiBurstLimit: isProd ? 200 : 40,
    apiDailyQuota: isProd ? 50000 : 5000,
    logRetention: isProd ? logs.RetentionDays.THREE_MONTHS : logs.RetentionDays.ONE_MONTH,
    removalPolicy: isProd ? RemovalPolicy.RETAIN : RemovalPolicy.DESTROY,
    // 2 RCU/WCU en tabla + 2 GSIs = 6 RCU/WCU en dev (15 en prod), dentro de 25 RCU/WCU Always Free
    ddbReadCapacity: isProd ? 5 : 2,
    ddbWriteCapacity: isProd ? 5 : 2,
    enablePitr: isProd,
    terminationProtection: isProd,
  };
}
