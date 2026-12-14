import type { APIGatewayProxyResult } from 'aws-lambda';

function resolveCorsOrigin(requestOrigin?: string): string {
  const configured = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);

  if (configured.length === 0) {
    return '*';
  }

  if (requestOrigin && configured.includes(requestOrigin)) {
    return requestOrigin;
  }

  return configured[0];
}

export function buildCorsHeaders(requestOrigin?: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveCorsOrigin(requestOrigin),
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    Vary: 'Origin',
  };
}

export function jsonResponse(
  statusCode: number,
  body: unknown,
  options?: {
    requestOrigin?: string;
    cacheControl?: string;
  }
): APIGatewayProxyResult {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json; charset=utf-8',
    ...buildCorsHeaders(options?.requestOrigin),
  };

  if (options?.cacheControl) {
    headers['Cache-Control'] = options.cacheControl;
  }

  return {
    statusCode,
    headers,
    body: JSON.stringify(body),
  };
}

export function noContentResponse(requestOrigin?: string): APIGatewayProxyResult {
  return {
    statusCode: 204,
    headers: buildCorsHeaders(requestOrigin),
    body: '',
  };
}

export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ field: string; message: string }>;
}

export function problemResponse(
  status: number,
  title: string,
  detail: string,
  options?: {
    type?: string;
    instance?: string;
    errors?: Array<{ field: string; message: string }>;
    requestOrigin?: string;
  }
): APIGatewayProxyResult {
  const payload: ProblemDetails = {
    type: options?.type || `https://formacionpro.dev/problems/${status}`,
    title,
    status,
    detail,
  };

  if (options?.instance) {
    payload.instance = options.instance;
  }
  if (options?.errors && options.errors.length > 0) {
    payload.errors = options.errors;
  }

  return {
    statusCode: status,
    headers: {
      'Content-Type': 'application/problem+json; charset=utf-8',
      ...buildCorsHeaders(options?.requestOrigin),
    },
    body: JSON.stringify(payload),
  };
}

export function getRequestOrigin(headers?: Record<string, string | undefined> | null): string | undefined {
  if (!headers) return undefined;
  return headers.origin || headers.Origin;
}
