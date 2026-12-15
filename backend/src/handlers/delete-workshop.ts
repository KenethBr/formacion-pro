/**
 * Handler Lambda para eliminar un taller y limpiar en cascada sus inscripciones asociadas.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `DELETE /api/workshops/{id}`
 * - Permisos / rol: Requiere JWT válido de Amazon Cognito y pertenencia al grupo `admin`.
 * - Servicios AWS: Amazon DynamoDB (consulta de inscripciones, borrado por lotes con reintentos y eliminación del taller)
 *   y Amazon EventBridge (publicación del evento de dominio `WORKSHOP_DELETED`).
 */
import { PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { BatchWriteCommand, DeleteCommand, GetCommand, QueryCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser, isAdminUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, noContentResponse, problemResponse } from '../lib/response';
import { Keys, type RegistrationDynamoItem, type WorkshopDynamoItem } from '../lib/types';

/**
 * Verifica existencia del taller, elimina en lotes sus registros `REGISTRATION` y los espejos
 * `USER_REGISTRATION`, borra el ítem `META` del taller y emite `WORKSHOP_DELETED` en EventBridge.
 *
 * @param event Evento HTTP de API Gateway con `pathParameters.id`.
 * @returns Respuesta `204 No Content` o error RFC 7807 (`400`/`401`/`403`/`404`/`500`).
 */
export async function handler(event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> {
  const origin = getRequestOrigin(event.headers);
  const tableName = process.env.WORKSHOPS_TABLE_NAME;
  const eventBusName = process.env.EVENT_BUS_NAME;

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
  if (!isAdminUser(user)) {
    return problemResponse(403, 'Forbidden', 'Admin role is required to delete workshops', {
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

  const { ddb, eventBridge } = getClients();

  try {
    const existingRes = await ddb.send(
      new GetCommand({
        TableName: tableName,
        Key: {
          PK: Keys.workshopPk(workshopId),
          SK: Keys.workshopMetaSk(),
        },
      })
    );

    if (!existingRes.Item) {
      return problemResponse(404, 'Workshop Not Found', `Workshop ${workshopId} does not exist`, {
        instance: event.path,
        requestOrigin: origin,
      });
    }

    const workshop = existingRes.Item as WorkshopDynamoItem;

    // Consulta todas las inscripciones del taller (`PK=WORKSHOP#<id>`, `SK begins_with REG#USER#`) para limpieza en cascada
    const regsRes = await ddb.send(
      new QueryCommand({
        TableName: tableName,
        KeyConditionExpression: 'PK = :pk AND begins_with(SK, :prefix)',
        ExpressionAttributeValues: {
          ':pk': Keys.workshopPk(workshopId),
          ':prefix': 'REG#USER#',
        },
      })
    );

    const regs = (regsRes.Items || []) as RegistrationDynamoItem[];
    const deleteRequests: Array<{ DeleteRequest: { Key: { PK: string; SK: string } } }> = [];

    // Por cada inscripción se eliminan ambos registros single-table: el del taller y su espejo en la partición del usuario
    for (const reg of regs) {
      deleteRequests.push({
        DeleteRequest: { Key: { PK: reg.PK, SK: reg.SK } },
      });
      deleteRequests.push({
        DeleteRequest: {
          Key: {
            PK: Keys.userPk(reg.userId),
            SK: Keys.userRegistrationSk(workshopId),
          },
        },
      });
    }

    // Ejecuta BatchWrite en bloques de 25 ítems (límite de DynamoDB) con backoff lineal ante `UnprocessedItems`
    for (let i = 0; i < deleteRequests.length; i += 25) {
      let pending = deleteRequests.slice(i, i + 25);
      for (let attempt = 0; attempt < 4 && pending.length > 0; attempt += 1) {
        const batchRes = await ddb.send(
          new BatchWriteCommand({
            RequestItems: {
              [tableName]: pending,
            },
          })
        );
        const unprocessed = batchRes.UnprocessedItems?.[tableName];
        if (!unprocessed || unprocessed.length === 0) {
          pending = [];
          break;
        }
        pending = unprocessed as typeof pending;
        await new Promise((resolve) => setTimeout(resolve, 100 * (attempt + 1)));
      }
    }

    await ddb.send(
      new DeleteCommand({
        TableName: tableName,
        Key: {
          PK: Keys.workshopPk(workshopId),
          SK: Keys.workshopMetaSk(),
        },
      })
    );

    if (eventBusName) {
      await eventBridge.send(
        new PutEventsCommand({
          Entries: [
            {
              EventBusName: eventBusName,
              Source: 'formacionpro.workshops',
              DetailType: 'WORKSHOP_DELETED',
              Detail: JSON.stringify({
                workshopId: workshop.id,
                name: workshop.name,
                deletedBy: user.email,
                occurredAt: new Date().toISOString(),
              }),
            },
          ],
        })
      );
    }

    return noContentResponse(origin);
  } catch (err) {
    console.error('Failed to delete workshop', err);
    return problemResponse(500, 'Internal Server Error', 'Could not delete workshop', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
