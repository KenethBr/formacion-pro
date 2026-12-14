import { PublishCommand } from '@aws-sdk/client-sns';
import type { EventBridgeEvent } from 'aws-lambda';
import { getClients } from '../lib/aws-clients';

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

function sanitizeSnsSubject(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .slice(0, 100)
    .trim();
}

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
