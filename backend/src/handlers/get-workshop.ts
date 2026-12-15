/**
 * Handler Lambda para consultar el detalle público de un taller por identificador.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `GET /api/workshops/{id}`
 * - Permisos / rol: Ruta pública (sin Cognito Authorizer).
 * - Servicios AWS: Amazon DynamoDB (lectura puntual por `PK`/`SK`) y Amazon S3 (Presigned URL GET opcional para el folleto).
 */
import { GetCommand } from '@aws-sdk/lib-dynamodb';
import { GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys, toPublicWorkshop, type WorkshopDynamoItem } from '../lib/types';

/**
 * Recupera el ítem `META` de un taller y, si tiene `brochureKey`, genera una Presigned URL temporal de descarga en S3.
 *
 * @param event Evento HTTP de API Gateway con `pathParameters.id`.
 * @returns Respuesta `200` con el taller público (`Cache-Control: public, max-age=15`) o error RFC 7807 (`400`/`404`/`500`).
 */
export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);
  const tableName = process.env.WORKSHOPS_TABLE_NAME;
  const assetsBucket = process.env.ASSETS_BUCKET_NAME;

  if (!tableName) {
    return problemResponse(500, 'Configuration Error', 'WORKSHOPS_TABLE_NAME is not configured', {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const workshopId = event.pathParameters?.id?.trim();
  if (!workshopId) {
    return problemResponse(400, 'Missing Path Parameter', 'Workshop id is required', {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const { ddb, s3 } = getClients();

  try {
    const result = await ddb.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: Keys.workshopPk(workshopId),
          SK: Keys.workshopMetaSk(),
        },
      })
    );

    if (!result.Item) {
      return problemResponse(404, 'Workshop Not Found', `Workshop ${workshopId} does not exist`, {
        instance: event.path,
        requestOrigin: origin,
      });
    }

    const item = result.Item as WorkshopDynamoItem;
    let brochureUrl: string | undefined;

    // Genera una Presigned URL de descarga (15 min) de forma degradable: si falla S3, devuelve el taller sin `brochureUrl`
    if (item.brochureKey && assetsBucket) {
      try {
        brochureUrl = await getSignedUrl(
          s3,
          new GetObjectCommand({
            Bucket: assetsBucket,
            Key: item.brochureKey,
          }),
          { expiresIn: 900 }
        );
      } catch (signErr) {
        console.warn('Could not presign brochure download URL', signErr);
      }
    }

    return jsonResponse(200, toPublicWorkshop(item, brochureUrl), {
      requestOrigin: origin,
      cacheControl: 'public, max-age=15',
    });
  } catch (err) {
    console.error('Failed to get workshop', err);
    return problemResponse(500, 'Internal Server Error', 'Could not retrieve workshop', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
