import type { APIGatewayProxyEvent } from 'aws-lambda';

export interface AuthUser {
  userId: string;
  email: string;
  name?: string;
  groups: string[];
  role: 'admin' | 'student';
}

function parseGroups(raw: unknown): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((g) => String(g).trim()).filter(Boolean);
  }
  const text = String(raw).trim();
  if (!text) return [];
  // API Gateway REST Cognito authorizer serializes groups either as comma-separated string or "[admin student]"
  const cleaned = text.replace(/^\[|\]$/g, '');
  return cleaned
    .split(/[,\s]+/)
    .map((g) => g.trim())
    .filter(Boolean);
}

export function getAuthUser(event: APIGatewayProxyEvent): AuthUser | null {
  const claims = event.requestContext?.authorizer?.claims as Record<string, unknown> | undefined;
  if (!claims || !claims.sub) {
    return null;
  }

  const groups = parseGroups(claims['cognito:groups']);
  const isAdmin = groups.includes('admin');

  return {
    userId: String(claims.sub),
    email: String(claims.email || claims['cognito:username'] || 'unknown@user'),
    name: claims.name ? String(claims.name) : undefined,
    groups,
    role: isAdmin ? 'admin' : 'student',
  };
}

export function isAdminUser(user: AuthUser | null): boolean {
  return Boolean(user && user.role === 'admin');
}
