import type { APIGatewayProxyEvent } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler as registerWorkshop } from '../src/handlers/register-workshop';
import { resetClients, setClientsForTesting } from '../src/lib/aws-clients';

function makeAuthEvent(workshopId: string): APIGatewayProxyEvent {
  return {
    body: null,
    headers: {},
    multiValueHeaders: {},
    httpMethod: 'POST',
    isBase64Encoded: false,
    path: `/workshops/${workshopId}/register`,
    pathParameters: { id: workshopId },
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    resource: '/workshops/{id}/register',
    requestContext: {
      accountId: '123456789012',
      apiId: 'api-id',
      authorizer: {
        claims: {
          sub: 'user-999',
          email: 'estudiante@formacionpro.dev',
          'cognito:groups': 'student',
        },
      },
      protocol: 'HTTP/1.1',
      httpMethod: 'POST',
      identity: {} as never,
      path: `/workshops/${workshopId}/register`,
      stage: 'api',
      requestId: 'req-reg',
      requestTimeEpoch: Date.now(),
      resourceId: 'res-reg',
      resourcePath: '/workshops/{id}/register',
    },
  };
}

describe('Workshop registration handler (idempotent)', () => {
  const ddbSend = vi.fn();
  const ebSend = vi.fn();

  beforeEach(() => {
    process.env.WORKSHOPS_TABLE_NAME = 'formacionpro-workshops-test';
    process.env.EVENT_BUS_NAME = 'formacionpro-bus-test';
    ddbSend.mockReset();
    ebSend.mockReset();
    setClientsForTesting({
      ddb: { send: ddbSend } as never,
      eventBridge: { send: ebSend } as never,
    });
  });

  afterEach(() => {
    resetClients();
  });

  it('registers student atomically and emits STUDENT_REGISTERED', async () => {
    ddbSend
      .mockResolvedValueOnce({
        Item: {
          PK: 'WORKSHOP#w1',
          SK: 'META',
          id: 'w1',
          name: 'Docker & Kubernetes',
          category: 'DevOps',
          location: 'Online',
          startAt: '2026-12-26T16:00:00.000Z',
          endAt: '2026-12-26T18:00:00.000Z',
          status: 'scheduled',
          capacity: 25,
          registeredCount: 3,
        },
      })
      .mockResolvedValueOnce({ Item: undefined })
      .mockResolvedValueOnce({});
    ebSend.mockResolvedValueOnce({ FailedEntryCount: 0 });

    const res = await registerWorkshop(makeAuthEvent('w1'));
    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('registered');
    expect(body.alreadyRegistered).toBe(false);
    expect(ebSend).toHaveBeenCalledTimes(1);

    // Ensure DynamoDB reserved keyword 'capacity' is aliased as '#capacity'
    const txCommand = ddbSend.mock.calls[2][0];
    const updateOp = txCommand.input.TransactItems[3].Update;
    expect(updateOp.ConditionExpression).toContain('#capacity');
    expect(updateOp.ExpressionAttributeNames['#capacity']).toBe('capacity');
  });

  it('returns idempotent 200 without duplicating when already registered', async () => {
    ddbSend
      .mockResolvedValueOnce({
        Item: {
          PK: 'WORKSHOP#w1',
          SK: 'META',
          id: 'w1',
          status: 'scheduled',
          capacity: 25,
          registeredCount: 4,
        },
      })
      .mockResolvedValueOnce({
        Item: {
          PK: 'WORKSHOP#w1',
          SK: 'REG#USER#user-999',
          registeredAt: '2026-12-13T10:00:00.000Z',
        },
      });

    const res = await registerWorkshop(makeAuthEvent('w1'));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.alreadyRegistered).toBe(true);
    expect(ebSend).not.toHaveBeenCalled();
  });

  it('returns 409 when workshop is full', async () => {
    ddbSend
      .mockResolvedValueOnce({
        Item: {
          PK: 'WORKSHOP#w1',
          SK: 'META',
          id: 'w1',
          status: 'scheduled',
          capacity: 10,
          registeredCount: 10,
        },
      })
      .mockResolvedValueOnce({ Item: undefined });

    const res = await registerWorkshop(makeAuthEvent('w1'));
    expect(res.statusCode).toBe(409);
    expect(res.headers?.['Content-Type']).toContain('application/problem+json');
  });

  it('returns 409 when workshop is cancelled', async () => {
    ddbSend
      .mockResolvedValueOnce({
        Item: {
          PK: 'WORKSHOP#w1',
          SK: 'META',
          id: 'w1',
          status: 'cancelled',
          capacity: 20,
          registeredCount: 2,
        },
      })
      .mockResolvedValueOnce({ Item: undefined });

    const res = await registerWorkshop(makeAuthEvent('w1'));
    expect(res.statusCode).toBe(409);
  });
});
