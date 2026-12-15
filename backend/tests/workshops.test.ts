import type { APIGatewayProxyEvent } from 'aws-lambda';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handler as createWorkshop } from '../src/handlers/create-workshop';
import { handler as deleteWorkshop } from '../src/handlers/delete-workshop';
import { handler as getWorkshop } from '../src/handlers/get-workshop';
import { handler as healthHandler } from '../src/handlers/health';
import { handler as listWorkshops } from '../src/handlers/list-workshops';
import { handler as updateWorkshop } from '../src/handlers/update-workshop';
import { resetClients, setClientsForTesting } from '../src/lib/aws-clients';

function makeEvent(overrides: Partial<APIGatewayProxyEvent> = {}): APIGatewayProxyEvent {
  return {
    body: null,
    headers: { origin: 'https://d123.cloudfront.net' },
    multiValueHeaders: {},
    httpMethod: 'GET',
    isBase64Encoded: false,
    path: '/workshops',
    pathParameters: null,
    queryStringParameters: null,
    multiValueQueryStringParameters: null,
    stageVariables: null,
    resource: '/workshops',
    requestContext: {
      accountId: '123456789012',
      apiId: 'api-id',
      authorizer: undefined,
      protocol: 'HTTP/1.1',
      httpMethod: 'GET',
      identity: {} as never,
      path: '/workshops',
      stage: 'api',
      requestId: 'req-1',
      requestTimeEpoch: Date.now(),
      resourceId: 'res-1',
      resourcePath: '/workshops',
    },
    ...overrides,
  };
}

function withClaims(claims: Record<string, unknown>): Partial<APIGatewayProxyEvent> {
  return {
    requestContext: {
      ...makeEvent().requestContext,
      authorizer: { claims },
    },
  };
}

describe('Workshops API handlers', () => {
  const ddbSend = vi.fn();
  const ebSend = vi.fn();

  beforeEach(() => {
    process.env.WORKSHOPS_TABLE_NAME = 'formacionpro-workshops-test';
    process.env.EVENT_BUS_NAME = 'formacionpro-bus-test';
    process.env.ALLOWED_ORIGINS = 'https://d123.cloudfront.net,http://localhost:5173';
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

  it('returns 200 ok on /healthz', async () => {
    const res = await healthHandler(makeEvent({ path: '/healthz', resource: '/healthz' }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('formacionpro-api');
  });

  it('returns 200 API index with endpoints on root /', async () => {
    const res = await healthHandler(makeEvent({ path: '/', resource: '/' }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.status).toBe('ok');
    expect(body.service).toBe('formacionpro-api');
    expect(body.endpoints.health).toBe('/api/healthz');
    expect(body.endpoints.workshops).toBe('/api/workshops');
  });

  it('lists workshops paginated using GSI1 and returns nextCursor', async () => {
    ddbSend.mockResolvedValueOnce({
      Items: [
        {
          PK: 'WORKSHOP#w1',
          SK: 'META',
          GSI1PK: 'WORKSHOP#ALL',
          GSI1SK: '2026-12-20T15:00:00.000Z',
          GSI2PK: 'CATEGORY#CLOUD',
          GSI2SK: '2026-12-20T15:00:00.000Z',
          entityType: 'WORKSHOP',
          id: 'w1',
          name: 'AWS Serverless 101',
          description: 'Taller practico de Lambda y DynamoDB.',
          category: 'Cloud',
          location: 'Online',
          startAt: '2026-12-20T15:00:00.000Z',
          endAt: '2026-12-20T17:00:00.000Z',
          status: 'scheduled',
          capacity: 30,
          registeredCount: 5,
          createdAt: '2026-12-13T00:00:00.000Z',
          updatedAt: '2026-12-13T00:00:00.000Z',
        },
      ],
      LastEvaluatedKey: { PK: 'WORKSHOP#w1', SK: 'META' },
    });

    const res = await listWorkshops(makeEvent({ queryStringParameters: { limit: '10' } }));
    expect(res.statusCode).toBe(200);
    const body = JSON.parse(res.body);
    expect(body.count).toBe(1);
    expect(body.items[0].id).toBe('w1');
    expect(body.nextCursor).toBeTruthy();
  });

  it('rejects malformed cursor with application/problem+json 400', async () => {
    const res = await listWorkshops(makeEvent({ queryStringParameters: { cursor: 'not-valid-json' } }));
    expect(res.statusCode).toBe(400);
    expect(res.headers?.['Content-Type']).toContain('application/problem+json');
    const body = JSON.parse(res.body);
    expect(body.title).toBe('Invalid Cursor');
  });

  it('returns 404 problem+json when workshop does not exist', async () => {
    ddbSend.mockResolvedValueOnce({ Item: undefined });
    const res = await getWorkshop(makeEvent({ path: '/workshops/missing', pathParameters: { id: 'missing' } }));
    expect(res.statusCode).toBe(404);
    expect(res.headers?.['Content-Type']).toContain('application/problem+json');
  });

  it('blocks non-admin from creating workshop with 403', async () => {
    const res = await createWorkshop(
      makeEvent({
        httpMethod: 'POST',
        ...withClaims({ sub: 'u-1', email: 'student@test.com', 'cognito:groups': 'student' }),
        body: JSON.stringify({
          name: 'DevOps Pro',
          description: 'Automatizacion CI/CD profesional.',
          category: 'DevOps',
          location: 'Remoto',
          startAt: '2026-12-22T14:00:00.000Z',
          endAt: '2026-12-22T16:00:00.000Z',
          capacity: 20,
        }),
      })
    );
    expect(res.statusCode).toBe(403);
    expect(res.headers?.['Content-Type']).toContain('application/problem+json');
  });

  it('allows admin to create workshop and emits WORKSHOP_CREATED event', async () => {
    ddbSend.mockResolvedValueOnce({});
    ebSend.mockResolvedValueOnce({ FailedEntryCount: 0 });

    const res = await createWorkshop(
      makeEvent({
        httpMethod: 'POST',
        ...withClaims({ sub: 'admin-1', email: 'admin@test.com', 'cognito:groups': 'admin,student' }),
        body: JSON.stringify({
          name: 'Arquitectura Serverless',
          description: 'Aprende a disenar APIs con Lambda, Cognito y DynamoDB.',
          category: 'Cloud',
          location: 'Sala Virtual 1',
          startAt: '2026-12-25T15:00:00.000Z',
          endAt: '2026-12-25T18:00:00.000Z',
          capacity: 40,
        }),
      })
    );

    expect(res.statusCode).toBe(201);
    const body = JSON.parse(res.body);
    expect(body.name).toBe('Arquitectura Serverless');
    expect(body.registeredCount).toBe(0);
    expect(ebSend).toHaveBeenCalledTimes(1);
  });

  it('rejects workshop creation when endAt is before startAt with 422', async () => {
    const res = await createWorkshop(
      makeEvent({
        httpMethod: 'POST',
        ...withClaims({ sub: 'admin-1', email: 'admin@test.com', 'cognito:groups': ['admin'] }),
        body: JSON.stringify({
          name: 'Taller Invalido',
          description: 'Fecha de fin anterior a fecha de inicio.',
          category: 'Cloud',
          location: 'Online',
          startAt: '2026-12-25T18:00:00.000Z',
          endAt: '2026-12-25T15:00:00.000Z',
          capacity: 15,
        }),
      })
    );
    expect(res.statusCode).toBe(422);
    const body = JSON.parse(res.body);
    expect(body.errors?.[0]?.field).toBe('endAt');
  });

  it('prevents lowering capacity below current registeredCount on update', async () => {
    ddbSend.mockResolvedValueOnce({
      Item: {
        PK: 'WORKSHOP#w1',
        SK: 'META',
        id: 'w1',
        name: 'Taller Existente',
        description: 'Descripcion valida del taller.',
        category: 'Cloud',
        location: 'Online',
        startAt: '2026-12-25T15:00:00.000Z',
        endAt: '2026-12-25T17:00:00.000Z',
        status: 'scheduled',
        capacity: 20,
        registeredCount: 12,
        createdAt: '2026-12-13T00:00:00.000Z',
        updatedAt: '2026-12-13T00:00:00.000Z',
      },
    });

    const res = await updateWorkshop(
      makeEvent({
        httpMethod: 'PUT',
        pathParameters: { id: 'w1' },
        ...withClaims({ sub: 'admin-1', email: 'admin@test.com', 'cognito:groups': 'admin' }),
        body: JSON.stringify({ capacity: 10 }),
      })
    );

    expect(res.statusCode).toBe(409);
  });

  it('deletes workshop and associated registrations returning 204', async () => {
    ddbSend
      .mockResolvedValueOnce({ Item: { PK: 'WORKSHOP#w1', SK: 'META', id: 'w1', name: 'Taller' } })
      .mockResolvedValueOnce({ Items: [] })
      .mockResolvedValueOnce({});
    ebSend.mockResolvedValueOnce({});

    const res = await deleteWorkshop(
      makeEvent({
        httpMethod: 'DELETE',
        pathParameters: { id: 'w1' },
        ...withClaims({ sub: 'admin-1', email: 'admin@test.com', 'cognito:groups': 'admin' }),
      })
    );

    expect(res.statusCode).toBe(204);
    expect(ebSend).toHaveBeenCalledTimes(1);
  });
});
