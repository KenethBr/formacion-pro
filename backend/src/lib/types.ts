/**
 * Contratos de dominio, esquema single-table de DynamoDB y generadores de claves PK/SK/GSI.
 *
 * Responsabilidad arquitectónica:
 * - Define los modelos públicos de la API y los ítems almacenados en la tabla única de DynamoDB.
 * - Centraliza la convención de claves compuestas (`PK`, `SK`, `GSI1`, `GSI2`) para soportar
 *   consultas por taller, listado cronológico global, filtrado por categoría e inscripciones por usuario.
 *
 * Servicios AWS relacionados: Amazon DynamoDB (diseño single-table con GSI1 y GSI2).
 */

/** Estados permitidos del ciclo de vida de un taller. */
export type WorkshopStatus = 'scheduled' | 'cancelled';

/** Representación pública de un taller expuesta por la API REST. */
export interface Workshop {
  id: string;
  name: string;
  description: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  status: WorkshopStatus;
  capacity: number;
  registeredCount: number;
  brochureKey?: string;
  brochureUrl?: string;
  reminderSentAt?: string;
  createdAt: string;
  updatedAt: string;
  createdBy?: string;
}

/**
 * Ítem principal de un taller en DynamoDB (`PK = WORKSHOP#<id>`, `SK = META`).
 * Se proyecta en `GSI1` (catálogo cronológico global) y `GSI2` (catálogo por categoría).
 */
export interface WorkshopDynamoItem extends Omit<Workshop, 'brochureUrl'> {
  PK: string;
  SK: string;
  GSI1PK: string;
  GSI1SK: string;
  GSI2PK: string;
  GSI2SK: string;
  entityType: 'WORKSHOP';
}

/**
 * Ítem de inscripción bajo la partición del taller (`PK = WORKSHOP#<workshopId>`, `SK = REG#USER#<userId>`).
 * Garantiza unicidad por usuario/taller y permite consultar asistentes de un taller en una sola Query.
 */
export interface RegistrationDynamoItem {
  PK: string;
  SK: string;
  entityType: 'REGISTRATION';
  workshopId: string;
  userId: string;
  userEmail: string;
  userName?: string;
  registeredAt: string;
}

/**
 * Ítem espejo desnormalizado bajo la partición del usuario (`PK = USER#<userId>`, `SK = REG#WORKSHOP#<workshopId>`).
 * Permite servir `GET /api/me/registrations` sin lecturas adicionales por taller.
 */
export interface UserRegistrationMirrorItem {
  PK: string;
  SK: string;
  entityType: 'USER_REGISTRATION';
  workshopId: string;
  workshopName: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  registeredAt: string;
}

/** Metadatos básicos del usuario persistidos en la tabla única (`PK = USER#<userId>`, `SK = META`). */
export interface UserMetaItem {
  PK: string;
  SK: string;
  entityType: 'USER';
  userId: string;
  email: string;
  role: 'student' | 'admin';
  updatedAt: string;
}

/**
 * Constructores deterministas de claves primarias y de índices secundarios (GSI1/GSI2)
 * para mantener consistencia en el diseño single-table de DynamoDB.
 */
export const Keys = {
  /** Clave de partición de un taller y sus inscripciones asociadas. */
  workshopPk: (id: string) => `WORKSHOP#${id}`,
  /** Clave de ordenación para el registro de metadatos de un taller. */
  workshopMetaSk: () => 'META',
  /** Clave de ordenación para la inscripción de un usuario dentro de la partición del taller. */
  registrationSk: (userId: string) => `REG#USER#${userId}`,
  /** Clave de partición de un usuario y sus inscripciones espejo. */
  userPk: (userId: string) => `USER#${userId}`,
  /** Clave de ordenación para los metadatos del usuario. */
  userMetaSk: () => 'META',
  /** Clave de ordenación para el espejo de inscripción dentro de la partición del usuario. */
  userRegistrationSk: (workshopId: string) => `REG#WORKSHOP#${workshopId}`,
  /** Clave de partición constante en GSI1 para listar/consultar todos los talleres ordenados por `startAt`. */
  gsi1AllWorkshopsPk: () => 'WORKSHOP#ALL',
  /** Clave de partición normalizada en mayúsculas en GSI2 para consultar talleres por categoría y fecha. */
  gsi2CategoryPk: (category: string) => `CATEGORY#${category.trim().toUpperCase()}`,
};

/**
 * Proyecta un ítem interno de DynamoDB al contrato público {@link Workshop},
 * omitiendo atributos técnicos de almacenamiento (`PK`, `SK`, `GSI*`, `entityType`).
 *
 * @param item Ítem completo leído o persistido en DynamoDB.
 * @param brochureUrl Presigned URL temporal de descarga en S3, si fue generada.
 * @returns Objeto limpio listo para serializar en respuestas HTTP.
 */
export function toPublicWorkshop(item: WorkshopDynamoItem, brochureUrl?: string): Workshop {
  return {
    id: item.id,
    name: item.name,
    description: item.description,
    category: item.category,
    location: item.location,
    startAt: item.startAt,
    endAt: item.endAt,
    status: item.status,
    capacity: item.capacity,
    registeredCount: item.registeredCount ?? 0,
    brochureKey: item.brochureKey,
    brochureUrl,
    reminderSentAt: item.reminderSentAt,
    createdAt: item.createdAt,
    updatedAt: item.updatedAt,
    createdBy: item.createdBy,
  };
}
