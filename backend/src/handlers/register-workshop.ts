/**
 * Handler Lambda para inscribir a un usuario autenticado en un taller de forma atómica e idempotente.
 *
 * Responsabilidad arquitectónica:
 * - Ruta HTTP: `POST /api/workshops/{id}/register` (desplegado con alias `live` y CodeDeploy Blue/Green).
 * - Permisos / rol: Requiere JWT válido de Amazon Cognito (`student` o `admin`).
 * - Servicios AWS: Amazon DynamoDB (`TransactWriteCommand` multi-ítem en tabla única)
 *   y Amazon EventBridge (publicación no bloqueante del evento `STUDENT_REGISTERED`).
 */
import { PutEventsCommand } from '@aws-sdk/client-eventbridge';
import { GetCommand, TransactWriteCommand } from '@aws-sdk/lib-dynamodb';
import type { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import { getAuthUser } from '../lib/auth';
import { getClients } from '../lib/aws-clients';
import { getRequestOrigin, jsonResponse, problemResponse } from '../lib/response';
import {
  Keys,
  type RegistrationDynamoItem,
  type UserMetaItem,
  type UserRegistrationMirrorItem,
  type WorkshopDynamoItem,
} from '../lib/types';

/**
 * Registra al usuario en el taller garantizando idempotencia y control de cupo bajo concurrencia.
 * Ejecuta una transacción atómica en DynamoDB que inserta la inscripción, su espejo por usuario,
 * los metadatos de usuario e incrementa `registeredCount` de forma condicional.
 *
 * @param event Evento HTTP de API Gateway con `pathParameters.id` y claims JWT de Cognito.
 * @returns Respuesta `201` si es nueva inscripción, `200` (`alreadyRegistered: true`) si ya existía,
 *   o error RFC 7807 (`400`/`401`/`404`/`409`/`500`).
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
    return problemResponse(401, 'Unauthorized', 'Authentication required to register for a workshop', {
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
    // Verifica en paralelo la existencia del taller y si el usuario ya cuenta con una inscripción previa
    const [workshopRes, existingRegRes] = await Promise.all([
      ddb.send(
        new GetCommand({
          TableName: tableName,
          Key: {
            PK: Keys.workshopPk(workshopId),
            SK: Keys.workshopMetaSk(),
          },
        })
      ),
      ddb.send(
        new GetCommand({
          TableName: tableName,
          Key: {
            PK: Keys.workshopPk(workshopId),
            SK: Keys.registrationSk(user.userId),
          },
        })
      ),
    ]);

    if (!workshopRes.Item) {
      return problemResponse(404, 'Workshop Not Found', `Workshop ${workshopId} does not exist`, {
        instance: event.path,
        requestOrigin: origin,
      });
    }

    // Respuesta idempotente temprana si el usuario ya estaba inscrito en este taller
    if (existingRegRes.Item) {
      const reg = existingRegRes.Item as RegistrationDynamoItem;
      return jsonResponse(
        200,
        {
          status: 'registered',
          alreadyRegistered: true,
          workshopId,
          userId: user.userId,
          registeredAt: reg.registeredAt,
        },
        { requestOrigin: origin }
      );
    }

    const workshop = workshopRes.Item as WorkshopDynamoItem;
    if (workshop.status !== 'scheduled') {
      return problemResponse(409, 'Workshop Cancelled', 'Cannot register for a cancelled workshop', {
        instance: event.path,
        requestOrigin: origin,
      });
    }

    if ((workshop.registeredCount ?? 0) >= workshop.capacity) {
      return problemResponse(409, 'Workshop Full', 'This workshop has reached maximum capacity', {
        instance: event.path,
        requestOrigin: origin,
      });
    }

    const now = new Date().toISOString();

    const registrationItem: RegistrationDynamoItem = {
      PK: Keys.workshopPk(workshopId),
      SK: Keys.registrationSk(user.userId),
      entityType: 'REGISTRATION',
      workshopId,
      userId: user.userId,
      userEmail: user.email,
      userName: user.name,
      registeredAt: now,
    };

    const userMirrorItem: UserRegistrationMirrorItem = {
      PK: Keys.userPk(user.userId),
      SK: Keys.userRegistrationSk(workshopId),
      entityType: 'USER_REGISTRATION',
      workshopId,
      workshopName: workshop.name,
      category: workshop.category,
      location: workshop.location,
      startAt: workshop.startAt,
      endAt: workshop.endAt,
      registeredAt: now,
    };

    const userMetaItem: UserMetaItem = {
      PK: Keys.userPk(user.userId),
      SK: Keys.userMetaSk(),
      entityType: 'USER',
      userId: user.userId,
      email: user.email,
      role: user.role,
      updatedAt: now,
    };

    // Transacción atómica single-table (4 operaciones):
    // [0] Inscripción única (falla si ya existe), [1] espejo del usuario, [2] perfil del usuario
    // y [3] incremento condicional de `registeredCount` validando estado `scheduled` y cupo disponible
    await ddb.send(
      new TransactWriteCommand({
        TransactItems: [
          {
            Put: {
              TableName: tableName,
              Item: registrationItem,
              ConditionExpression: 'attribute_not_exists(PK)',
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: userMirrorItem,
            },
          },
          {
            Put: {
              TableName: tableName,
              Item: userMetaItem,
            },
          },
          {
            Update: {
              TableName: tableName,
              Key: {
                PK: Keys.workshopPk(workshopId),
                SK: Keys.workshopMetaSk(),
              },
              UpdateExpression: 'SET registeredCount = if_not_exists(registeredCount, :zero) + :one, updatedAt = :now',
              ConditionExpression:
                'attribute_exists(PK) AND #status = :scheduled AND (attribute_not_exists(registeredCount) OR registeredCount < #capacity)',
              ExpressionAttributeNames: {
                '#status': 'status',
                '#capacity': 'capacity',
              },
              ExpressionAttributeValues: {
                ':zero': 0,
                ':one': 1,
                ':now': now,
                ':scheduled': 'scheduled',
              },
            },
          },
        ],
      })
    );

    // Publicación no bloqueante en EventBridge: un fallo de mensajería no revierte la inscripción ya confirmada
    if (eventBusName) {
      try {
        await eventBridge.send(
          new PutEventsCommand({
            Entries: [
              {
                EventBusName: eventBusName,
                Source: 'formacionpro.workshops',
                DetailType: 'STUDENT_REGISTERED',
                Detail: JSON.stringify({
                  workshopId,
                  workshopName: workshop.name,
                  startAt: workshop.startAt,
                  location: workshop.location,
                  userId: user.userId,
                  userEmail: user.email,
                  registeredAt: now,
                }),
              },
            ],
          })
        );
      } catch (ebErr) {
        console.error('Failed to publish STUDENT_REGISTERED event', ebErr);
      }
    }

    return jsonResponse(
      201,
      {
        status: 'registered',
        alreadyRegistered: false,
        workshopId,
        userId: user.userId,
        registeredAt: now,
      },
      { requestOrigin: origin }
    );
  } catch (err: unknown) {
    // Traduce cancelaciones concurrentes de `TransactWriteCommand` según el índice de operación fallida:
    // [0] => inscripción duplicada en carrera (idempotente `200`), [3] => taller lleno o cancelado (`409`)
    const txErr = err as { name?: string; CancellationReasons?: Array<{ Code?: string }> };
    if (txErr?.name === 'TransactionCanceledException') {
      const reasons = txErr.CancellationReasons || [];
      if (reasons[0]?.Code === 'ConditionalCheckFailed') {
        return jsonResponse(
          200,
          {
            status: 'registered',
            alreadyRegistered: true,
            workshopId,
            userId: user.userId,
          },
          { requestOrigin: origin }
        );
      }
      if (reasons[3]?.Code === 'ConditionalCheckFailed') {
        return problemResponse(
          409,
          'Registration Conflict',
          'Workshop is full or no longer scheduled',
          {
            instance: event.path,
            requestOrigin: origin,
          }
        );
      }
    }

    console.error('Failed to register for workshop', err);
    return problemResponse(500, 'Internal Server Error', 'Could not complete registration', {
      instance: event.path,
      requestOrigin: origin,
    });
  }
}
