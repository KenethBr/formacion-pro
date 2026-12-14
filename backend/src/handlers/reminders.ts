import { PublishCommand } from '@aws-sdk/client-sns';
import { QueryCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { getClients } from '../lib/aws-clients';
import { Keys, type RegistrationDynamoItem, type WorkshopDynamoItem } from '../lib/types';

export interface ReminderResult {
  checkedWorkshops: number;
  remindersSent: number;
}

function sanitizeSnsSubject(raw: string): string {
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\x20-\x7E]/g, '')
    .slice(0, 100)
    .trim();
}

export async function handler(): Promise<ReminderResult> {
  const tableName = process.env.WORKSHOPS_TABLE_NAME;
  const topicArn = process.env.NOTIFICATIONS_TOPIC_ARN;

  if (!tableName || !topicArn) {
    throw new Error('WORKSHOPS_TABLE_NAME and NOTIFICATIONS_TOPIC_ARN must be configured');
  }

  const now = Date.now();
  const windowStart = new Date(now + 23 * 60 * 60 * 1000).toISOString();
  const windowEnd = new Date(now + 25 * 60 * 60 * 1000).toISOString();

  const { ddb, sns } = getClients();

  const upcomingRes = await ddb.send(
    new QueryCommand({
      TableName: tableName,
      IndexName: 'GSI1',
      KeyConditionExpression: 'GSI1PK = :pk AND GSI1SK BETWEEN :start AND :end',
      FilterExpression: '#status = :scheduled AND attribute_not_exists(reminderSentAt)',
      ExpressionAttributeNames: {
        '#status': 'status',
      },
      ExpressionAttributeValues: {
        ':pk': Keys.gsi1AllWorkshopsPk(),
        ':start': windowStart,
        ':end': windowEnd,
        ':scheduled': 'scheduled',
      },
    })
  );

  const workshops = (upcomingRes.Items || []) as WorkshopDynamoItem[];
  let remindersSent = 0;

  for (const workshop of workshops) {
    const regsRes = await ddb.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': Keys.workshopPk(workshop.id),
          ':prefix': 'REG#USER#',
        },
      })
    );

    const attendees = (regsRes.Items || []) as RegistrationDynamoItem[];
    const attendeeList =
      attendees.length > 0 ? attendees.map((a) => a.userEmail).join(', ') : 'Sin inscritos registrados';

    await sns.send(
      new PublishCommand({
        TopicArn: topicArn,
        Subject: sanitizeSnsSubject(`[FormacionPro] Recordatorio 24h: ${workshop.name}`),
        Message: [
          'Recordatorio automatico: el siguiente taller comienza en aproximadamente 24 horas.',
          `Taller: ${workshop.name} (${workshop.id})`,
          `Inicio: ${workshop.startAt}`,
          `Ubicacion: ${workshop.location}`,
          `Inscritos (${attendees.length}): ${attendeeList}`,
        ].join('\n'),
      })
    );

    try {
      await ddb.send(
        new UpdateCommand({
          TableName: tableName,
          Key: {
            PK: Keys.workshopPk(workshop.id),
            SK: Keys.workshopMetaSk(),
          },
          UpdateExpression: 'SET reminderSentAt = :sentAt',
          ConditionExpression: 'attribute_not_exists(reminderSentAt)',
          ExpressionAttributeValues: {
            ':sentAt': new Date().toISOString(),
          },
        })
      );
      remindersSent += 1;
    } catch (updateErr: unknown) {
      if ((updateErr as { name?: string })?.name !== 'ConditionalCheckFailedException') {
        throw updateErr;
      }
    }
  }

  return {
    checkedWorkshops: workshops.length,
    remindersSent,
  };
}
