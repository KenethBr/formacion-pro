/**
 * Esquemas de validación de entrada (Zod), parseo seguro de JSON y codificación de cursores de paginación.
 *
 * Responsabilidad arquitectónica:
 * - Valida cuerpos de solicitud HTTP como segunda línea de defensa tras el Request Validator de API Gateway.
 * - Adapta errores de validación al formato de campo/mensaje usado en respuestas RFC 7807.
 * - Codifica y decodifica `LastEvaluatedKey` de DynamoDB como cursores opacos en `base64url`.
 *
 * Servicios AWS relacionados: Amazon API Gateway y Amazon DynamoDB (paginación con `ExclusiveStartKey`).
 */
import { z } from 'zod';

const isoDatetime = z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
  message: 'Must be a valid ISO-8601 date-time string',
});

/** Esquema Zod para validar el payload de creación de talleres (`POST /api/workshops`). */
export const createWorkshopSchema = z
  .object({
    name: z.string().trim().min(3, 'Name must be at least 3 characters').max(120),
    description: z.string().trim().min(10, 'Description must be at least 10 characters').max(2000),
    category: z.string().trim().min(2, 'Category must be at least 2 characters').max(50),
    location: z.string().trim().min(2, 'Location must be at least 2 characters').max(200),
    startAt: isoDatetime,
    endAt: isoDatetime,
    status: z.enum(['scheduled', 'cancelled']).optional().default('scheduled'),
    capacity: z.number().int().min(1, 'Capacity must be at least 1').max(1000),
  })
  // Verifica coherencia temporal cuando ambas fechas están presentes en el alta
  .refine((data) => Date.parse(data.endAt) > Date.parse(data.startAt), {
    message: 'endAt must be strictly after startAt',
    path: ['endAt'],
  });

/** Esquema Zod para actualizaciones parciales de un taller (`PUT /api/workshops/{id}`). */
export const updateWorkshopSchema = z
  .object({
    name: z.string().trim().min(3).max(120).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    category: z.string().trim().min(2).max(50).optional(),
    location: z.string().trim().min(2).max(200).optional(),
    startAt: isoDatetime.optional(),
    endAt: isoDatetime.optional(),
    status: z.enum(['scheduled', 'cancelled']).optional(),
    capacity: z.number().int().min(1).max(1000).optional(),
    brochureKey: z.string().trim().min(1).max(512).optional(),
  })
  .refine((obj) => Object.keys(obj).length > 0, {
    message: 'At least one field must be provided for update',
  });

/**
 * Esquema Zod para solicitar URLs firmadas de subida de folletos (`POST /api/workshops/{id}/brochure-url`).
 * Restringe caracteres del nombre de archivo para evitar path traversal en claves S3 y limita tipos MIME permitidos.
 */
export const brochureUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-zA-Z0-9._-]+$/, 'File name contains invalid characters'),
  contentType: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
});

/**
 * Convierte un `ZodError` en un listado plano `{ field, message }` compatible con el campo `errors` de RFC 7807.
 *
 * @param err Error de validación generado por Zod.
 * @returns Lista de errores detallados por ruta de campo.
 */
export function formatZodErrors(err: z.ZodError): Array<{ field: string; message: string }> {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

/**
 * Parsea de forma segura el cuerpo JSON de una petición de API Gateway sin lanzar excepciones.
 *
 * @param rawBody Cadena cruda `event.body` (puede ser `null`).
 * @returns Resultado discriminado con los datos parseados o un mensaje de error de sintaxis/ausencia.
 */
export function parseJsonBody(rawBody: string | null): { ok: true; data: unknown } | { ok: false; error: string } {
  if (!rawBody) {
    return { ok: false, error: 'Request body is required' };
  }
  try {
    return { ok: true, data: JSON.parse(rawBody) };
  } catch {
    return { ok: false, error: 'Request body must be valid JSON' };
  }
}

/**
 * Serializa una `LastEvaluatedKey` de DynamoDB en un token de cursor opaco seguro para URL (`base64url`).
 *
 * @param key Clave de continuación devuelta por DynamoDB.
 * @returns Token `base64url`, o `null` si no existen más páginas.
 */
export function encodeCursor(key?: Record<string, unknown>): string | null {
  if (!key || Object.keys(key).length === 0) return null;
  return Buffer.from(JSON.stringify(key), 'utf-8').toString('base64url');
}

/**
 * Decodifica un token de cursor `base64url` para reconstruir el `ExclusiveStartKey` de DynamoDB.
 *
 * @param cursor Token de paginación recibido en query string.
 * @returns Objeto `{ ok: true, key }` (con `key: undefined` si no se envió cursor) o `{ ok: false }` si está corrupto.
 */
export function decodeCursor(cursor?: string): { ok: true; key?: Record<string, unknown> } | { ok: false } {
  if (!cursor) return { ok: true, key: undefined };
  try {
    // Reconstruye el objeto JSON original desde base64url y verifica que sea un diccionario plano válido
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, key: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}
