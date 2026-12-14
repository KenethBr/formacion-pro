import type { EventBridgeEvent } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler as notificationsHandler, type WorkshopEventDetail } from '../src/handlers/notifications';
import { handler as remindersHandler } from '../src/handlers/reminders';
import { resetClients, setClientsForTesting } from '../src/lib/aws-clients';

describe('Notifications & Reminders handlers', () => {
  const ddbSend = vi.fn();
  const snsSend = vi.fn();

  beforeEach(() => {
    process.env.WORKSHOPS_TABLE_NAME = 'formacionpro-workshops-test';
    process.env.NOTIFICATIONS_TOPIC_ARN = 'arn:aws:sns:us-east-1:123456789012:formacionpro-notifications-test';
    ddbSend.mockReset();
    snsSend.mockReset();
    setClientsForTesting({
      ddb: { send: ddbSend } as never,
      sns: { send: snsSend } as never,
    });
  });

  afterEach(() => {
    resetClients();
  });

  it('sanitizes Spanish accents in SNS subject and publishes STUDENT_REGISTERED', async () => {
    snsSend.mockResolvedValueOnce({ MessageId: 'msg-1' });

    const event: EventBridgeEvent<string, WorkshopEventDetail> = {
      version: '0',
      id: 'evt-1',
      'detail-type': 'STUDENT_REGISTERED',
      source: 'formacionpro.workshops',
      account: '123456789012',
      time: new Date().toISOString(),
      region: 'us-east-1',
      resources: [],
      detail: {
        workshopId: 'w1',
        workshopName: 'Introducción a Computación en la Nube',
        userEmail: 'ana@formacionpro.dev',
        startAt: '2026-12-20T15:00:00.000Z',
        location: 'Online',
      },
    };

    const result = await notificationsHandler(event);
    expect(result.delivered).toBe(true);
    expect(snsSend).toHaveBeenCalledTimes(1);

    const publishCommand = snsSend.mock.calls[0][0];
    expect(publishCommand.input.Subject).toMatch(/^[\x20-\x7E]+$/);
    expect(publishCommand.input.Subject).toContain('Introduccion a Computacion');
  });

  it('sends 24h reminders for upcoming workshops and marks reminderSentAt', async () => {
    ddbSend
      .mockResolvedValueOnce({
        Items: [
          {
            PK: 'WORKSHOP#w2',
            SK: 'META',
            id: 'w2',
            name: 'Diseño de APIs REST',
            startAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
            location: 'Aula 4',
            status: 'scheduled',
          },
        ],
      })
      .mockResolvedValueOnce({
        Items: [{ userEmail: 'est1@test.com' }, { userEmail: 'est2@test.com' }],
      })
      .mockResolvedValueOnce({});
    snsSend.mockResolvedValueOnce({ MessageId: 'msg-2' });

    const res = await remindersHandler();
    expect(res.checkedWorkshops).toBe(1);
    expect(res.remindersSent).toBe(1);
    expect(snsSend).toHaveBeenCalledTimes(1);
    expect(ddbSend).toHaveBeenCalledTimes(3);
  });
});
