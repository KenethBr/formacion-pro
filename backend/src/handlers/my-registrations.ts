/**
 * Handler Lambda para listar las inscripciones activas del usuario autenticado.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `GET /api/me/registrations`
 * - Permisos / rol: Requiere JWT válido de Amazon Cognito (cualquier usuario autenticado: `student` o `admin`).
 * - Servicios AWS: Amazon DynamoDB (consulta de solo lectura sobre los ítems espejo del usuario).
 */
import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys, type UserRegistrationMirrorItem } from '../lib/types';

/**
 * Consulta la partición del usuario (`PK=USER#<userId>`, `SK begins_with REG#WORKSHOP#`)
 * para devolver sus talleres inscritos sin requerir lecturas adicionales a cada taller.
 *
 * @param event Evento HTTP de API Gateway con claims JWT de Cognito.
 * @returns Respuesta `200` con perfil básico e inscripciones (`Cache-Control: no-store`) o error RFC 7807 (`401`/`500`).
 */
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
    // Lee los ítems espejo desnormalizados bajo `USER#<userId>` para evitar un patrón N+1 contra los talleres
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
