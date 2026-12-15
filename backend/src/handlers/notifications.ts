/**
 * Handler Lambda consumidor de eventos de dominio para despachar notificaciones vía Amazon SNS.
 *
 * Responsabilidad arquitectónica:
 * - Disparador: Regla de Amazon EventBridge (`source: "formacionpro.workshops"`) para eventos
 *   `WORKSHOP_CREATED`, `WORKSHOP_UPDATED`, `WORKSHOP_CANCELLED`, `WORKSHOP_DELETED` y `STUDENT_REGISTERED`.
 * - Permisos / rol: Invocación asíncrona desde EventBridge con SQS Dead-Letter Queue; permiso IAM `sns:Publish`.
 * - Servicios AWS: Amazon EventBridge (entrada), Amazon SNS (publicación de notificaciones) y Amazon SQS (DLQ).
 */
import { PublishCommand } from '@aws-sdk/client-sns';
import type { EventBridgeEvent } from 'aws-lambda';
import { getClients } from '../lib/aws-clients';

/** Carga útil del campo `detail` en los eventos de dominio emitidos por el servicio de talleres. */
export interface WorkshopEventDetail {
  workshopId: string;
  name?: string;
  workshopName?: string;
  category?: string;
  location?: string;
  startAt?: string;
  userEmail?: string;
  userId?: string;
  status?: string;
  occurredAt?: string;
  registeredAt?: string;
}

/**
 * Limpia el asunto para cumplir las restricciones de Amazon SNS (solo ASCII imprimible y máximo 100 caracteres),
 * eliminando diacríticos y caracteres fuera del rango `0x20-0x7E`.
 */
function sanitizeSnsSubject(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .slice(0, 100)
    .trim();
}

/**
 * Formatea el asunto y cuerpo de la notificación según el `detail-type` recibido desde EventBridge.
 */
function buildMessage(detailType: string, detail: WorkshopEventDetail): { subject: string; message: string } {
  const title = detail.workshopName || detail.name || detail.workshopId;

  switch (detailType) {
    case 'STUDENT_REGISTERED':
      return {
        subject: sanitizeSnsSubject(`[FormacionPro] Confirmacion de registro: ${title}`),
        message: [
          'Se registro un nuevo estudiante en FormacionPro.',
          `Taller: ${title} (${detail.workshopId})`,
          `Estudiante: ${detail.userEmail || detail.userId || 'N/A'}`,
          `Fecha del taller: ${detail.startAt || 'Por confirmar'}`,
          `Ubicacion: ${detail.location || 'Por confirmar'}`,
          `Fecha de registro: ${detail.registeredAt || new Date().toISOString()}`,
        ].join('\n'),
      };
    case 'WORKSHOP_CREATED':
      return {
        subject: sanitizeSnsSubject(`[FormacionPro] Nuevo taller publicado: ${title}`),
        message: [
          'Se publico un nuevo taller en FormacionPro.',
          `Taller: ${title} (${detail.workshopId})`,
          `Categoria: ${detail.category || 'General'}`,
          `Fecha de inicio: ${detail.startAt || 'N/A'}`,
          `Ubicacion: ${detail.location || 'N/A'}`,
        ].join('\n'),
      };
    case 'WORKSHOP_CANCELLED':
      return {
        subject: sanitizeSnsSubject(`[FormacionPro] Taller cancelado: ${title}`),
        message: [
          'Un taller fue marcado como cancelado en FormacionPro.',
          `Taller: ${title} (${detail.workshopId})`,
          `Fecha original: ${detail.startAt || 'N/A'}`,
        ].join('\n'),
      };
    default:
      return {
        subject: sanitizeSnsSubject(`[FormacionPro] Evento ${detailType}`),
        message: JSON.stringify({ detailType, detail }, null, 2),
      };
  }
}

/**
 * Procesa un evento de dominio de EventBridge y publica el mensaje formateado en el tópico SNS configurado,
 * adjuntando `eventType` y `workshopId` como `MessageAttributes` para filtrado de suscriptores.
 *
 * @param event Evento de Amazon EventBridge con `detail-type` y detalle del taller/inscripción.
 * @returns Confirmación `{ delivered: true }` cuando SNS acepta la publicación.
 */
export async function handler(event: EventBridgeEvent<string, WorkshopEventDetail>): Promise<{ delivered: boolean }> {
  const topicArn = process.env.NOTIFICATIONS_TOPIC_ARN;
  if (!topicArn) {
    throw new Error('NOTIFICATIONS_TOPIC_ARN is not configured');
  }

  const { sns } = getClients();
  const { subject, message } = buildMessage(event['detail-type'], event.detail);

  await sns.send(
    new PublishCommand({
      TopicArn: topicArn,
      Subject: subject,
      Message: message,
      MessageAttributes: {
        eventType: {
          DataType: 'String',
          StringValue: event['detail-type'],
        },
        workshopId: {
          DataType: 'String',
          StringValue: event.detail.workshopId || 'unknown',
        },
      },
    })
  );

  return { delivered: true };
}
