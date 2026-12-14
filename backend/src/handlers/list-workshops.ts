import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys, toPublicWorkshop, type WorkshopDynamoItem } from '../lib/types';
import { decodeCursor, encodeCursor } from '../lib/validation';

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);
  const tableName = process.env.WORKSHOPS_TABLE_NAME;
  if (!tableName) {
    return problemResponse(500, 'Configuration Error', 'WORKSHOPS_TABLE_NAME is not configured', {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const query = event.queryStringParameters || {};
  const rawLimit = query.limit ? Number(query.limit) : 12;
  if (!Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 50) {
    return problemResponse(400, 'Invalid Query Parameter', 'limit must be an integer between 1 and 50', {
      instance: event.path,
      requestOrigin: origin,
      errors: [{ field: 'limit', message: 'Must be an integer between 1 and 50' }],
    });
  }

  const decoded = decodeCursor(query.cursor);
  if (!decoded.ok) {
    return problemResponse(400, 'Invalid Cursor', 'The pagination cursor is malformed', {
      instance: event.path,
      requestOrigin: origin,
      errors: [{ field: 'cursor', message: 'Malformed cursor token' }],
    });
  }

  const category = query.category?.trim();
  const statusFilter = query.status?.trim();
  if (statusFilter && statusFilter !== 'scheduled' && statusFilter !== 'cancelled') {
    return problemResponse(400, 'Invalid Query Parameter', 'status must be scheduled or cancelled', {
      instance: event.path,
      requestOrigin: origin,
      errors: [{ field: 'status', message: 'Must be scheduled or cancelled' }],
    });
  }

  const { ddb } = getClients();

  try {
    const commandInput = category
      ? {
          TableName: tableName,
          IndexName: 'GSI2',
          KeyConditionExpression: 'GSI2PK = :pk',
          ExpressionAttributeValues: {
            ':pk': Keys.gsi2CategoryPk(category),
            ...(statusFilter ? { ':status': statusFilter } : {}),
          },
          ...(statusFilter
            ? {
                FilterExpression: '#status = :status',
                ExpressionAttributeNames: { '#status': 'status' },
              }
            : {}),
          Limit: rawLimit,
          ScanIndexForward: true,
          ExclusiveStartKey: decoded.key,
        }
      : {
          TableName: tableName,
          IndexName: 'GSI1',
          KeyConditionExpression: 'GSI1PK = :pk',
          ExpressionAttributeValues: {
            ':pk': Keys.gsi1AllWorkshopsPk(),
            ...(statusFilter ? { ':status': statusFilter } : {}),
          },
          ...(statusFilter
            ? {
                FilterExpression: '#status = :status',
                ExpressionAttributeNames: { '#status': 'status' },
              }
            : {}),
          Limit: rawLimit,
          ScanIndexForward: true,
          ExclusiveStartKey: decoded.key,
        };

    const result = await ddb.send(new QueryCommand(commandInput));
    const items = ((result.Items || []) as WorkshopDynamoItem[]).map((item) => toPublicWorkshop(item));
    const nextCursor = encodeCursor(result.LastEvaluatedKey as Record<string, unknown> | undefined);

    return jsonResponse(
      200,
      {
        items,
        count: items.length,
        nextCursor,
      },
      {
        requestOrigin: origin,
        cacheControl: 'public, max-age=30',
      }
    );
  } catch (err) {
    console.error('Failed to list workshops', err);
    return problemResponse(500, 'Internal Server Error', 'Could not retrieve workshops', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
