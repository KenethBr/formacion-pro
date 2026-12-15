/**
 * Handler Lambda de estado de servicio (health check) y descubrimiento básico de endpoints.
 *
 * Responsabilidad arquitectónica:
 * - Rutas HTTP: `GET /api` (o raíz `/`) y `GET /api/healthz`
 * - Permisos / rol: Ruta pública; sin permisos IAM sobre DynamoDB, S3 ni EventBridge (principio de mínimo privilegio).
 * - Servicios AWS: Amazon API Gateway y AWS Lambda.
 */
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getRequestOrigin, jsonResponse } from '../lib/response';

/**
 * Devuelve metadatos de salud del servicio (`status: 'ok'`, stage y timestamp) con `Cache-Control: no-store`.
 * En la ruta raíz incluye además el mapa de endpoints disponibles de la API.
 *
 * @param event Evento HTTP de API Gateway.
 * @returns Respuesta `200` JSON con el estado del servicio.
 */
export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);
  const stage = process.env.STAGE || 'dev';
  const timestamp = new Date().toISOString();
  const isRoot = event.resource === '/' || event.path === '/' || event.path === '/api' || event.path === '/api/';

  if (isRoot) {
    return jsonResponse(
      200,
      {
        status: 'ok',
        service: 'formacionpro-api',
        version: '1.0.0',
        stage,
        message: 'FormacionPro Serverless Workshops API',
        endpoints: {
          health: '/api/healthz',
          workshops: '/api/workshops',
          workshopById: '/api/workshops/{id}',
          register: '/api/workshops/{id}/register',
          brochureUrl: '/api/workshops/{id}/brochure-url',
          myRegistrations: '/api/me/registrations',
        },
        timestamp,
      },
      { requestOrigin: origin, cacheControl: 'no-store' }
    );
  }

  return jsonResponse(
    200,
    {
      status: 'ok',
      service: 'formacionpro-api',
      stage,
      timestamp,
    },
    { requestOrigin: origin, cacheControl: 'no-store' }
  );
}
