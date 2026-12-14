import { z } from 'zod';

const isoDatetime = z.string().refine((val) => !Number.isNaN(Date.parse(val)), {
  message: 'Must be a valid ISO-8601 date-time string',
});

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
  .refine((data) => Date.parse(data.endAt) > Date.parse(data.startAt), {
    message: 'endAt must be strictly after startAt',
    path: ['endAt'],
  });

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

export const brochureUploadSchema = z.object({
  fileName: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .regex(/^[a-zA-Z0-9._-]+$/, 'File name contains invalid characters'),
  contentType: z.enum(['application/pdf', 'image/png', 'image/jpeg', 'image/webp']),
});

export function formatZodErrors(err: z.ZodError): Array<{ field: string; message: string }> {
  return err.issues.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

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

export function encodeCursor(key?: Record<string, unknown>): string | null {
  if (!key || Object.keys(key).length === 0) return null;
  return Buffer.from(JSON.stringify(key), 'utf-8').toString('base64url');
}

export function decodeCursor(cursor?: string): { ok: true; key?: Record<string, unknown> } | { ok: false } {
  if (!cursor) return { ok: true, key: undefined };
  try {
    const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf-8'));
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { ok: false };
    }
    return { ok: true, key: parsed as Record<string, unknown> };
  } catch {
    return { ok: false };
  }
}
