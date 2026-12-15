/**
 * Utilidades para construir respuestas HTTP estandarizadas en Amazon API Gateway.
 *
 * Responsabilidad arquitectónica:
 * - Unifica encabezados CORS (`ALLOWED_ORIGINS` y `Vary: Origin`) y directivas `Cache-Control`.
 * - Formatea respuestas JSON de éxito (`200`/`201`), vacías (`204`) y errores según RFC 7807 (`application/problem+json`).
 *
 * Servicios AWS relacionados: Amazon API Gateway (integración Lambda Proxy).
 */
import type { APIGatewayProxyResult } from 'aws-lambda';

/**
 * Resuelve el valor de `Access-Control-Allow-Origin` contrastando el origen entrante
 * contra la lista blanca configurada en `ALLOWED_ORIGINS` (o `*` si no se definió ninguna).
 */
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

/**
 * Genera el conjunto estándar de encabezados CORS para respuestas de API Gateway.
 *
 * @param requestOrigin Valor del encabezado HTTP `Origin` recibido en la solicitud.
 * @returns Mapa de encabezados CORS incluyendo `Vary: Origin` para cachés intermedias.
 */
export function buildCorsHeaders(requestOrigin?: string): Record<string, string> {
  return {
    'Access-Control-Allow-Origin': resolveCorsOrigin(requestOrigin),
    'Access-Control-Allow-Headers': 'Content-Type,Authorization,X-Amz-Date,X-Api-Key,X-Amz-Security-Token',
    'Access-Control-Allow-Methods': 'GET,POST,PUT,DELETE,OPTIONS',
    Vary: 'Origin',
  };
}

/**
 * Construye una respuesta HTTP JSON (`application/json`) con encabezados CORS y caché opcional.
 *
 * @param statusCode Código de estado HTTP (ej. `200`, `201`).
 * @param body Carga útil serializable a JSON.
 * @param options Configuración opcional de origen CORS y cabecera `Cache-Control`.
 * @returns Objeto compatible con la respuesta de API Gateway Proxy.
 */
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

/**
 * Construye una respuesta HTTP `204 No Content` con encabezados CORS.
 *
 * @param requestOrigin Origen de la solicitud para resolución CORS.
 * @returns Respuesta vacía de API Gateway Proxy.
 */
export function noContentResponse(requestOrigin?: string): APIGatewayProxyResult {
  return {
    statusCode: 204,
    headers: buildCorsHeaders(requestOrigin),
    body: '',
  };
}

/** Estructura de error estandarizada conforme a RFC 7807 (Problem Details for HTTP APIs). */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  detail: string;
  instance?: string;
  errors?: Array<{ field: string; message: string }>;
}

/**
 * Construye una respuesta de error HTTP con formato RFC 7807 (`application/problem+json`).
 *
 * @param status Código de estado HTTP de error (4xx o 5xx).
 * @param title Resumen corto y legible del tipo de problema.
 * @param detail Explicación específica de esta ocurrencia del error.
 * @param options Metadatos adicionales (`type`, `instance`, lista de `errors` por campo y `requestOrigin`).
 * @returns Respuesta de error formateada para API Gateway Proxy.
 */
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

/**
 * Extrae el encabezado `Origin` de forma insensible a la capitalización inicial (`origin` / `Origin`).
 *
 * @param headers Mapa de encabezados HTTP del evento de API Gateway.
 * @returns Valor del encabezado `Origin` si está presente.
 */
export function getRequestOrigin(headers?: Record<string, string | undefined> | null): string | undefined {
  if (!headers) return undefined;
  return headers.origin || headers.Origin;
}
