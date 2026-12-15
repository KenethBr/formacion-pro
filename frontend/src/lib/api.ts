/**
 * @file Cliente HTTP tipado para la API REST de FormaciónPro.
 * Encapsula llamadas `fetch`, autenticación Bearer JWT, parseo de errores RFC 7807
 * y los contratos de datos de talleres, inscripciones y Presigned URLs de S3.
 */

import { appConfig } from './config';

/** Estado operativo posible de un taller. */
export type WorkshopStatus = 'scheduled' | 'cancelled';

/** Representación completa de un taller devuelto por la API. */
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
  createdAt: string;
  updatedAt: string;
}

/** Respuesta paginada por cursor del listado de talleres. */
export interface ListWorkshopsResponse {
  items: Workshop[];
  count: number;
  nextCursor: string | null;
}

/** Resultado de la operación idempotente de inscripción a un taller. */
export interface RegistrationResponse {
  status: string;
  alreadyRegistered: boolean;
  workshopId: string;
  userId: string;
  registeredAt?: string;
}

/** Resumen de un taller en el que el usuario autenticado está inscrito. */
export interface UserRegistrationItem {
  workshopId: string;
  workshopName: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  registeredAt: string;
}

/** Respuesta del endpoint de inscripciones del usuario autenticado. */
export interface MyRegistrationsResponse {
  userId: string;
  email: string;
  role: 'admin' | 'student';
  items: UserRegistrationItem[];
  count: number;
}

/** Carga útil requerida para crear o actualizar un taller desde administración. */
export interface WorkshopInput {
  name: string;
  description: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  status?: WorkshopStatus;
  capacity: number;
}

/** Respuesta con las Presigned URLs temporales de S3 para subir y descargar el brochure. */
export interface BrochureUrlResponse {
  workshopId: string;
  brochureKey: string;
  uploadUrl: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

/**
 * Error estructurado para respuestas fallidas de la API.
 * Preserva el código HTTP, el título RFC 7807 y los errores de validación por campo.
 */
export class ApiError extends Error {
  status: number;
  title: string;
  errors?: Array<{ field: string; message: string }>;

  constructor(status: number, title: string, detail: string, errors?: Array<{ field: string; message: string }>) {
    super(detail);
    this.status = status;
    this.title = title;
    this.errors = errors;
  }
}

async function request<T>(
  path: string,
  options: {
    method?: string;
    body?: unknown;
    token?: string;
  } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${appConfig.apiBaseUrl}${path}`, {
      method: options.method || 'GET',
      headers,
      // Evita lecturas cacheadas por el navegador para reflejar cupos y estados en tiempo real
      cache: 'no-store',
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Network Error', 'No se pudo conectar con el servidor');
  }

  if (res.status === 204) {
    return undefined as T;
  }

  const text = await res.text();
  let data: Record<string, unknown> | null = null;
  if (text) {
    try {
      data = JSON.parse(text) as Record<string, unknown>;
    } catch {
      if (!res.ok) {
        throw new ApiError(res.status, 'Error HTTP', `El servidor respondio con estado ${res.status}`);
      }
      throw new ApiError(500, 'Respuesta invalida', 'No se pudo interpretar la respuesta del servidor');
    }
  }

  // Normaliza respuestas de error en formato RFC 7807 (title, detail, errors) o formato genérico (message)
  if (!res.ok) {
    const title = typeof data?.title === 'string' ? data.title : 'Error';
    const detail =
      typeof data?.detail === 'string'
        ? data.detail
        : typeof data?.message === 'string'
          ? data.message
          : `Error HTTP ${res.status}`;
    const errors = Array.isArray(data?.errors)
      ? (data.errors as Array<{ field: string; message: string }>)
      : undefined;
    throw new ApiError(res.status, title, detail, errors);
  }

  return data as T;
}

/** Fachada de métodos disponibles contra la API REST de FormaciónPro. */
export const api = {
  /** Verifica el estado de salud del servicio backend (`/healthz`). */
  checkHealth(): Promise<{ status: string; service: string; stage: string; timestamp: string }> {
    return request('/healthz');
  },

  /** Lista talleres aplicando paginación por cursor y filtros opcionales de categoría y estado. */
  listWorkshops(params?: {
    limit?: number;
    cursor?: string | null;
    category?: string;
    status?: string;
  }): Promise<ListWorkshopsResponse> {
    const search = new URLSearchParams();
    if (params?.limit) search.set('limit', String(params.limit));
    if (params?.cursor) search.set('cursor', params.cursor);
    if (params?.category && params.category !== 'ALL') search.set('category', params.category);
    if (params?.status && params.status !== 'ALL') search.set('status', params.status);
    const qs = search.toString();
    return request(`/workshops${qs ? `?${qs}` : ''}`);
  },

  /** Obtiene el detalle actualizado de un taller por ID, incluyendo URL firmada de brochure si existe. */
  getWorkshop(id: string): Promise<Workshop> {
    return request(`/workshops/${encodeURIComponent(id)}`);
  },

  /** Crea un nuevo taller (requiere JWT de usuario en el grupo `admin`). */
  createWorkshop(input: WorkshopInput, token: string): Promise<Workshop> {
    return request('/workshops', { method: 'POST', body: input, token });
  },

  /** Actualiza los datos de un taller existente (requiere JWT de usuario `admin`). */
  updateWorkshop(id: string, input: Partial<WorkshopInput>, token: string): Promise<Workshop> {
    return request(`/workshops/${encodeURIComponent(id)}`, { method: 'PUT', body: input, token });
  },

  /** Elimina permanentemente un taller y sus registros asociados (requiere JWT de `admin`). */
  deleteWorkshop(id: string, token: string): Promise<void> {
    return request(`/workshops/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  /** Inscribe al usuario autenticado en el taller indicado. */
  registerWorkshop(id: string, token: string): Promise<RegistrationResponse> {
    return request(`/workshops/${encodeURIComponent(id)}/register`, { method: 'POST', token });
  },

  /** Consulta la lista de talleres confirmados del usuario autenticado. */
  myRegistrations(token: string): Promise<MyRegistrationsResponse> {
    return request('/me/registrations', { token });
  },

  /** Solicita una Presigned URL de S3 para subir el brochure o evidencia de un taller. */
  requestBrochureUploadUrl(
    id: string,
    fileName: string,
    contentType: string,
    token: string
  ): Promise<BrochureUrlResponse> {
    return request(`/workshops/${encodeURIComponent(id)}/brochure-url`, {
      method: 'POST',
      body: { fileName, contentType },
      token,
    });
  },
};
