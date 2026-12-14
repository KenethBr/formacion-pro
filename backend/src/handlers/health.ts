import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getRequestOrigin, jsonResponse } from '../lib/response';

export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);

  return jsonResponse(
    200,
    {
      status: 'ok',
      service: 'formacionpro-api',
      stage: process.env.STAGE || 'dev',
      timestamp: new Date().toISOString(),
    },
    { requestOrigin: origin, cacheControl: 'no-store' }
  );
}
