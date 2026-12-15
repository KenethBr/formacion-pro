/**
 * Handler Lambda para generar Presigned URLs de carga y descarga de folletos en Amazon S3.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `POST /api/workshops/{id}/brochure-url`
 * - Permisos / rol: Requiere JWT válido de Amazon Cognito y pertenencia al grupo `admin`.
 * - Servicios AWS: Amazon DynamoDB (lectura/actualización de `brochureKey`) y Amazon S3 (Presigned URLs PUT/GET).
 */
import { GetObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import { GetCommand, UpdateCommand } from '@aws-sdk/lib-dynamodb';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser, isAdminUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys } from '../lib/types';
import { brochureUploadSchema, formatZodErrors, parseJsonBody } from '../lib/validation';

/**
 * Valida la solicitud y el rol de administrador, verifica la existencia del taller,
 * genera Presigned URLs en S3 (PUT de 5 min y GET de 15 min) y persiste `brochureKey` en DynamoDB.
 *
 * @param event Evento HTTP de API Gateway con `pathParameters.id` y payload JSON `{ fileName, contentType }`.
 * @returns Respuesta `200` con las URLs firmadas o error RFC 7807 (`400`/`401`/`403`/`404`/`422`/`500`).
 */
export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);
  const tableName = process.env.WORKSHOPS_TABLE_NAME;
  const assetsBucket = process.env.ASSETS_BUCKET_NAME;

  if (!tableName || !assetsBucket) {
    return problemResponse(500, 'Configuration Error', 'Storage environment variables are not configured', {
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
  if (!isAdminUser(user)) {
    return problemResponse(403, 'Forbidden', 'Admin role is required to upload brochures', {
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

  const parsed = parseJsonBody(event.body);
  if (!parsed.ok) {
    return problemResponse(400, 'Bad Request', parsed.error, {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const validated = brochureUploadSchema.safeParse(parsed.data);
  if (!validated.success) {
    return problemResponse(422, 'Validation Failed', 'Invalid brochure upload payload', {
      instance: event.path,
      requestOrigin: origin,
      errors: formatZodErrors(validated.error),
    });
  }

  const { ddb, s3 } = getClients();

  try {
    const existing = await ddb.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: Keys.workshopPk(workshopId),
          SK: Keys.workshopMetaSk(),
        },
      })
    );

    if (!existing.Item) {
      return problemResponse(404, 'Workshop Not Found', `Workshop ${workshopId} does not exist`, {
        instance: event.path,
        requestOrigin: origin,
      });
    }

    // Clave S3 con prefijo por taller y timestamp para evitar colisiones de nombre entre versiones
    const brochureKey = `brochures/${workshopId}/${Date.now()}-${validated.data.fileName}`;

    // Emite en paralelo la Presigned URL de subida (5 min, ligada al Content-Type) y la de descarga (15 min)
    const [uploadUrl, downloadUrl] = await Promise.all([
      getSignedUrl(
        s3,
        new PutObjectCommand({
          Bucket: assetsBucket,
          Key: brochureKey,
          ContentType: validated.data.contentType,
        }),
        { expiresIn: 300 }
      ),
      getSignedUrl(
        s3,
        new GetObjectCommand({
          Bucket: assetsBucket,
          Key: brochureKey,
        }),
        { expiresIn: 900 }
      ),
    ]);

    // Registra la referencia S3 en los metadatos del taller (`PK=WORKSHOP#<id>`, `SK=META`)
    await ddb.send(
      new UpdateCommand({
        TableName: tableName,
        Key: {
          PK: Keys.workshopPk(workshopId),
          SK: Keys.workshopMetaSk(),
        },
        UpdateExpression: 'SET brochureKey = :key, updatedAt = :now',
        ExpressionAttributeValues: {
          ':key': brochureKey,
          ':now': new Date().toISOString(),
        },
      })
    );

    return jsonResponse(
      200,
      {
        workshopId,
        brochureKey,
        uploadUrl,
        downloadUrl,
        expiresInSeconds: 300,
      },
      { requestOrigin: origin }
    );
  } catch (err) {
    console.error('Failed to generate brochure presigned URL', err);
    return problemResponse(500, 'Internal Server Error', 'Could not generate brochure upload URL', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
