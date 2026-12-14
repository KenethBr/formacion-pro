import { ApiError } from './api';

/** Mensaje claro en espanol para cualquier error al hablar con la API. */
export function friendlyApiError(err: unknown, fallback = 'Ocurrió un problema. Inténtalo de nuevo.'): string {
  if (!(err instanceof ApiError)) return fallback;

  switch (err.status) {
    case 0:
      return 'No pudimos conectarnos con el servidor. Revisa tu conexión e inténtalo de nuevo.';
    case 401:
      return 'Tu sesión expiró o no has iniciado sesión. Entra de nuevo para continuar.';
    case 403:
      return 'No tienes permisos para realizar esta acción.';
    case 404:
      return 'No encontramos el taller solicitado. Puede haber sido eliminado.';
    case 409:
      switch (err.title) {
        case 'Workshop Full':
          return 'Este taller ya no tiene cupos disponibles.';
        case 'Workshop Cancelled':
          return 'Este taller fue cancelado y ya no admite inscripciones.';
        case 'Registration Conflict':
          return 'El taller se llenó o fue cancelado mientras te inscribías.';
        case 'Capacity Conflict':
          return 'La capacidad no puede ser menor que la cantidad de estudiantes ya inscritos.';
        default:
          return 'Hubo un conflicto con el estado actual del taller. Actualiza la página e inténtalo otra vez.';
      }
    case 400:
    case 422:
      return 'Hay datos inválidos. Revisa el formulario e inténtalo de nuevo.';
    case 429:
      return 'Demasiadas solicitudes seguidas. Espera un momento e inténtalo otra vez.';
    default:
      if (err.status >= 500) {
        return 'El servidor tuvo un problema. Inténtalo de nuevo en unos segundos.';
      }
      return fallback;
  }
}

const FIELD_MESSAGES: Record<string, string> = {
  name: 'El nombre debe tener entre 3 y 120 caracteres.',
  description: 'La descripción debe tener entre 10 y 2000 caracteres.',
  category: 'La categoría debe tener entre 2 y 50 caracteres.',
  location: 'La ubicación debe tener entre 2 y 200 caracteres.',
  startAt: 'La fecha de inicio no es válida.',
  endAt: 'La fecha de fin debe ser posterior a la fecha de inicio.',
  capacity: 'La capacidad debe ser un número entero entre 1 y 1000.',
  status: 'El estado debe ser "programado" o "cancelado".',
};

/** Convierte los errores por campo del backend (en ingles) en mensajes en espanol. */
export function translateFieldErrors(
  errors?: Array<{ field: string; message: string }>
): Record<string, string> {
  const result: Record<string, string> = {};
  for (const e of errors ?? []) {
    result[e.field] = FIELD_MESSAGES[e.field] ?? 'Este campo no es válido.';
  }
  return result;
}
