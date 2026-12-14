import { appConfig } from './config';

export type WorkshopStatus = 'scheduled' | 'cancelled';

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

export interface ListWorkshopsResponse {
  items: Workshop[];
  count: number;
  nextCursor: string | null;
}

export interface RegistrationResponse {
  status: string;
  alreadyRegistered: boolean;
  workshopId: string;
  userId: string;
  registeredAt?: string;
}

export interface UserRegistrationItem {
  workshopId: string;
  workshopName: string;
  category: string;
  location: string;
  startAt: string;
  endAt: string;
  registeredAt: string;
}

export interface MyRegistrationsResponse {
  userId: string;
  email: string;
  role: 'admin' | 'student';
  items: UserRegistrationItem[];
  count: number;
}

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

export interface BrochureUrlResponse {
  workshopId: string;
  brochureKey: string;
  uploadUrl: string;
  downloadUrl: string;
  expiresInSeconds: number;
}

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

export const api = {
  checkHealth(): Promise<{ status: string; service: string; stage: string; timestamp: string }> {
    return request('/healthz');
  },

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

  getWorkshop(id: string): Promise<Workshop> {
    return request(`/workshops/${encodeURIComponent(id)}`);
  },

  createWorkshop(input: WorkshopInput, token: string): Promise<Workshop> {
    return request('/workshops', { method: 'POST', body: input, token });
  },

  updateWorkshop(id: string, input: Partial<WorkshopInput>, token: string): Promise<Workshop> {
    return request(`/workshops/${encodeURIComponent(id)}`, { method: 'PUT', body: input, token });
  },

  deleteWorkshop(id: string, token: string): Promise<void> {
    return request(`/workshops/${encodeURIComponent(id)}`, { method: 'DELETE', token });
  },

  registerWorkshop(id: string, token: string): Promise<RegistrationResponse> {
    return request(`/workshops/${encodeURIComponent(id)}/register`, { method: 'POST', token });
  },

  myRegistrations(token: string): Promise<MyRegistrationsResponse> {
    return request('/me/registrations', { token });
  },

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
