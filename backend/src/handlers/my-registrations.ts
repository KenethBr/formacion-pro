import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys, type UserRegistrationMirrorItem } from '../lib/types';

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);
  const tableName = process.env.WORKSHOPS_TABLE_NAME;

  if (!tableName) {
    return problemResponse(500, 'Configuration Error', 'WORKSHOPS_TABLE_NAME is not configured', {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const user = getAuthUser(event);
  if (!user) {
    return problemResponse(401, 'Unauthorized', 'Authentication required', {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const { ddb } = getClients();

  try {
    const res = await ddb.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': Keys.userPk(user.userId),
          ':prefix': 'REG#WORKSHOP#',
        },
      })
    );

    const registrations = ((res.Items || []) as UserRegistrationMirrorItem[]).map((item) => ({
      workshopId: item.workshopId,
      workshopName: item.workshopName,
      category: item.category,
      location: item.location,
      startAt: item.startAt,
      endAt: item.endAt,
      registeredAt: item.registeredAt,
    }));

    return jsonResponse(
      200,
      {
        userId: user.userId,
        email: user.email,
        role: user.role,
        items: registrations,
        count: registrations.length,
      },
      { requestOrigin: origin, cacheControl: 'no-store' }
    );
  } catch (err) {
    console.error('Failed to list user registrations', err);
    return problemResponse(500, 'Internal Server Error', 'Could not retrieve registrations', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
