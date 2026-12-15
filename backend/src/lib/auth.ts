/**
 * Autenticación y resolución de roles a partir de claims JWT de Amazon Cognito.
 *
 * Responsabilidad arquitectónica:
 * - Extrae la identidad del usuario autenticado inyectada por el Cognito Authorizer de API Gateway REST.
 * - Normaliza los grupos de Cognito (`cognito:groups`) para determinar el rol efectivo (`admin` o `student`).
 *
 * Servicios AWS relacionados: Amazon API Gateway (REST Authorizer) y Amazon Cognito User Pools.
 */
import type { APIGatewayProxyEvent } from 'aws-lambda';

/** Representa al usuario autenticado resuelto desde los claims del JWT de Cognito. */
export interface AuthUser {
  userId: string;
  email: string;
  name?: string;
  groups: string[];
  role: 'admin' | 'student';
}

/**
 * Normaliza el claim `cognito:groups`, que API Gateway REST puede serializar
 * como arreglo, lista separada por comas o cadena entre corchetes (`"[admin student]"`).
 */
function parseGroups(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((g) => String(g).trim()).filter(Boolean);
  }
  const text = String(raw).trim();
  if (!text) return [];
  // API Gateway REST Cognito authorizer serializa los grupos como CSV o como "[admin student]"
  const cleaned = text.replace(/^\[|\]$/g, '');
  return cleaned
    .split(/[,\s]+/)
    .map((g) => g.trim())
    .filter(Boolean);
}

/**
 * Obtiene el usuario autenticado desde el contexto del authorizer de API Gateway.
 *
 * @param event Evento HTTP de API Gateway Proxy.
 * @returns Datos del usuario autenticado con su rol efectivo, o `null` si no hay claims válidos (`sub`).
 */
export function getAuthUser(event: APIGatewayProxyEvent): AuthUser | null {
  const claims = event.requestContext?.authorizer?.claims as Record<string, unknown> | undefined;
  if (!claims || !claims.sub) {
    return null;
  }

  const groups = parseGroups(claims['cognito:groups']);
  // La pertenencia al grupo `admin` de Cognito eleva privilegios; cualquier otro usuario autenticado es `student`
  const isAdmin = groups.includes('admin');

  return {
    userId: String(claims.sub),
    email: String(claims.email || claims['cognito:username'] || 'unknown@user'),
    name: claims.name ? String(claims.name) : undefined,
    groups,
    role: isAdmin ? 'admin' : 'student',
  };
}

/**
 * Verifica si el usuario autenticado posee privilegios de administrador.
 *
 * @param user Usuario resuelto por {@link getAuthUser} o `null`.
 * @returns `true` únicamente si el usuario existe y su rol es `'admin'`.
 */
export function isAdminUser(user: AuthUser | null): boolean {
  return Boolean(user && user.role === 'admin');
}
