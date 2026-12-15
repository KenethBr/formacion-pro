/**
 * Fábrica centralizada e inyección de dependencias para clientes AWS SDK v3.
 *
 * Responsabilidad arquitectónica:
 * - Reutiliza instancias singleton entre invocaciones calientes de AWS Lambda para minimizar latencia.
 * - Instrumenta automáticamente las llamadas con AWS X-Ray cuando el daemon está activo fuera de pruebas.
 * - Permite sustituir clientes en tests unitarios sin acoplar los handlers a mocks globales de módulos.
 *
 * Servicios AWS que utiliza: Amazon DynamoDB, Amazon S3, Amazon EventBridge, Amazon SNS y AWS X-Ray.
 */
import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { S3Client } from '@aws-sdk/client-s3';
import { SNSClient } from '@aws-sdk/client-sns';
import AWSXRay from 'aws-xray-sdk-core';

const region = process.env.AWS_REGION || 'us-east-1';

/**
 * Envuelve un cliente AWS SDK v3 con trazado de AWS X-Ray solo cuando el daemon está disponible
 * en el runtime de Lambda y no se está ejecutando la suite de pruebas.
 */
function maybeTrace<T>(client: T): T {
  if (process.env.AWS_XRAY_DAEMON_ADDRESS && process.env.NODE_ENV !== 'test') {
    // Evita fallos si un segmento X-Ray no está presente en contexto (ej. inicialización fuera de handler)
    AWSXRay.setContextMissingStrategy('LOG_ERROR');
    return AWSXRay.captureAWSv3Client(client as never) as unknown as T;
  }
  return client;
}

const rawDynamo = maybeTrace(new DynamoDBClient({ region }));

/** Conjunto por defecto de clientes AWS SDK v3 compartidos por las funciones Lambda. */
export const defaultClients = {
  ddb: DynamoDBDocumentClient.from(rawDynamo, {
    marshallOptions: {
      // Omite propiedades `undefined` al serializar ítems para evitar errores de validación en DynamoDB
      removeUndefinedValues: true,
    },
  }),
  s3: maybeTrace(new S3Client({ region })),
  eventBridge: maybeTrace(new EventBridgeClient({ region })),
  sns: maybeTrace(new SNSClient({ region })),
};

/** Tipo estructural que agrupa todos los clientes AWS expuestos a los handlers. */
export type AwsClients = typeof defaultClients;

let activeClients: AwsClients = defaultClients;

/**
 * Devuelve el contenedor activo de clientes AWS (producción o dobles de prueba inyectados).
 *
 * @returns Instancias activas de DynamoDB, S3, EventBridge y SNS.
 */
export function getClients(): AwsClients {
  return activeClients;
}

/**
 * Sobrescribe parcialmente los clientes AWS activos para pruebas unitarias aisladas.
 *
 * @param overrides Clientes simulados que reemplazarán a los de {@link defaultClients}.
 */
export function setClientsForTesting(overrides: Partial<AwsClients>): void {
  activeClients = {
    ...defaultClients,
    ...overrides,
  };
}

/** Restaura los clientes activos a las instancias reales por defecto ({@link defaultClients}). */
export function resetClients(): void {
  activeClients = defaultClients;
}
