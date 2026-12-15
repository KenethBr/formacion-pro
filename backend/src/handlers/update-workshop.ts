/**
 * Handler Lambda para actualizar los atributos o estado de un taller existente.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `PUT /api/workshops/{id}`
 * - Permisos / rol: Requiere JWT válido de Amazon Cognito y pertenencia al grupo `admin`.
 * - Servicios AWS: Amazon DynamoDB (lectura y actualización condicional recalculando claves GSI1/GSI2)
 *   y Amazon EventBridge (publicación de `WORKSHOP_UPDATED` o `WORKSHOP_CANCELLED`).
 */
import { PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { GetCommand, PutCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser, isAdminUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys, toPublicWorkshop, type WorkshopDynamoItem } from '../lib/types';
import { formatZodErrors, parseJsonBody, updateWorkshopSchema } from '../lib/validation';

/**
 * Valida la actualización parcial, comprueba invariantes de negocio (fechas válidas y capacidad >= inscritos),
 * recalcula las claves de `GSI1`/`GSI2` y publica `WORKSHOP_CANCELLED` o `WORKSHOP_UPDATED` en EventBridge.
 *
 * @param event Evento HTTP de API Gateway con `pathParameters.id` y campos parciales en el cuerpo JSON.
 * @returns Respuesta `200` con el taller actualizado o error RFC 7807 (`400`/`401`/`403`/`404`/`409`/`422`/`500`).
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
    return problemResponse(403, 'Forbidden', 'Admin role is required to update workshops', {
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

  const parsedBody = parseJsonBody(event.body);
  if (!parsedBody.ok) {
    return problemResponse(400, 'Bad Request', parsedBody.error, {
      instance: event.path,
      requestOrigin: origin,
    });
  }

  const validated = updateWorkshopSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return problemResponse(422, 'Validation Failed', 'One or more fields are invalid', {
      instance: event.path,
      requestOrigin: origin,
      errors: formatZodErrors(validated.error),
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

    const existing = existingRes.Item as WorkshopDynamoItem;
    const patch = validated.data;

    // Revalida el rango temporal tras fusionar el parche parcial con las fechas persistidas
    const nextStartAt = patch.startAt ?? existing.startAt;
    const nextEndAt = patch.endAt ?? existing.endAt;
    if (Date.parse(nextEndAt) <= Date.parse(nextStartAt)) {
      return problemResponse(422, 'Validation Failed', 'endAt must be strictly after startAt', {
        instance: event.path,
        requestOrigin: origin,
        errors: [{ field: 'endAt', message: 'endAt must be strictly after startAt' }],
      });
    }

    // Impide reducir el aforo por debajo del número actual de estudiantes ya inscritos
    const nextCapacity = patch.capacity ?? existing.capacity;
    const registeredCount = existing.registeredCount ?? 0;
    if (nextCapacity < registeredCount) {
      return problemResponse(
        409,
        'Capacity Conflict',
        `Capacity (${nextCapacity}) cannot be lower than current registered students (${registeredCount})`,
        {
          instance: event.path,
          requestOrigin: origin,
        }
      );
    }

    const nextCategory = patch.category ?? existing.category;
    const now = new Date().toISOString();

    // Recalcula claves de GSI1/GSI2 para mantener sincronizados los índices si cambiaron `startAt` o `category`
    const updated: WorkshopDynamoItem = {
      ...existing,
      ...patch,
      startAt: nextStartAt,
      endAt: nextEndAt,
      category: nextCategory,
      capacity: nextCapacity,
      GSI1PK: Keys.gsi1AllWorkshopsPk(),
      GSI1SK: nextStartAt,
      GSI2PK: Keys.gsi2CategoryPk(nextCategory),
      GSI2SK: nextStartAt,
      updatedAt: now,
    };

    await ddb.send(
      new PutCommand({
        TableName: tableName,
        Item: updated,
        ConditionExpression: 'attribute_exists(PK)',
      })
    );

    if (eventBusName) {
      // Emite `WORKSHOP_CANCELLED` únicamente en la transición hacia estado cancelado; en otro caso `WORKSHOP_UPDATED`
      const detailType =
        existing.status !== 'cancelled' && updated.status === 'cancelled'
          ? 'WORKSHOP_CANCELLED'
          : 'WORKSHOP_UPDATED';

      await eventBridge.send(
        new PutEventsCommand({
          Entries: [
            {
              EventBusName: eventBusName,
              Source: 'formacionpro.workshops',
              DetailType: detailType,
              Detail: JSON.stringify({
                workshopId: updated.id,
                name: updated.name,
                category: updated.category,
                status: updated.status,
                startAt: updated.startAt,
                updatedBy: user.email,
                occurredAt: now,
              }),
            },
          ],
        })
      );
    }

    return jsonResponse(200, toPublicWorkshop(updated), { requestOrigin: origin });
  } catch (err) {
    console.error('Failed to update workshop', err);
    return problemResponse(500, 'Internal Server Error', 'Could not update workshop', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
