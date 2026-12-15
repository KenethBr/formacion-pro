/**
 * Handler Lambda para crear nuevos talleres en el catálogo.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `POST /api/workshops`
 * - Permisos / rol: Requiere JWT válido de Amazon Cognito y pertenencia al grupo `admin`.
 * - Servicios AWS: Amazon DynamoDB (escritura condicional en tabla única con proyección GSI1/GSI2)
 *   y Amazon EventBridge (publicación del evento de dominio `WORKSHOP_CREATED`).
 */
import { randomUUID } from 'crypto';
import { PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { PutCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser, isAdminUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import { Keys, toPublicWorkshop, type WorkshopDynamoItem } from '../lib/types';
import { createWorkshopSchema, formatZodErrors, parseJsonBody } from '../lib/validation';

/**
 * Valida el payload con Zod, persiste el taller en DynamoDB evitando colisiones de clave
 * y publica el evento `WORKSHOP_CREATED` en el bus de EventBridge si está configurado.
 *
 * @param event Evento HTTP de API Gateway con el cuerpo JSON del taller a crear.
 * @returns Respuesta `201` con el taller público creado o error RFC 7807 (`400`/`401`/`403`/`422`/`500`).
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
    return problemResponse(403, 'Forbidden', 'Admin role is required to create workshops', {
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

  const validated = createWorkshopSchema.safeParse(parsedBody.data);
  if (!validated.success) {
    return problemResponse(422, 'Validation Failed', 'One or more fields are invalid', {
      instance: event.path,
      requestOrigin: origin,
      errors: formatZodErrors(validated.error),
    });
  }

  const now = new Date().toISOString();
  const id = randomUUID().slice(0, 8);
  const data = validated.data;

  // Construye el ítem single-table con claves de índice GSI1 (global por fecha) y GSI2 (categoría por fecha)
  const item: WorkshopDynamoItem = {
    PK: Keys.workshopPk(id),
    SK: Keys.workshopMetaSk(),
    GSI1PK: Keys.gsi1AllWorkshopsPk(),
    GSI1SK: data.startAt,
    GSI2PK: Keys.gsi2CategoryPk(data.category),
    GSI2SK: data.startAt,
    entityType: 'WORKSHOP',
    id,
    name: data.name,
    description: data.description,
    category: data.category,
    location: data.location,
    startAt: data.startAt,
    endAt: data.endAt,
    status: data.status,
    capacity: data.capacity,
    registeredCount: 0,
    createdAt: now,
    updatedAt: now,
    createdBy: user.email,
  };

  const { ddb, eventBridge } = getClients();

  try {
    // Escritura condicional para impedir sobrescribir un taller si coincidiera el ID corto generado
    await ddb.send(
      new PutCommand({
        TableName: tableName,
        Item: item,
        ConditionExpression: 'attribute_not_exists(PK)',
      })
    );

    // Emite el evento de dominio al bus personalizado para disparar notificaciones desacopladas
    if (eventBusName) {
      await eventBridge.send(
        new PutEventsCommand({
          Entries: [
            {
              EventBusName: eventBusName,
              Source: 'formacionpro.workshops',
              DetailType: 'WORKSHOP_CREATED',
              Detail: JSON.stringify({
                workshopId: item.id,
                name: item.name,
                category: item.category,
                location: item.location,
                startAt: item.startAt,
                endAt: item.endAt,
                capacity: item.capacity,
                createdBy: user.email,
                occurredAt: now,
              }),
            },
          ],
        })
      );
    }

    return jsonResponse(201, toPublicWorkshop(item), { requestOrigin: origin });
  } catch (err) {
    console.error('Failed to create workshop', err);
    return problemResponse(500, 'Internal Server Error', 'Could not create workshop', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
