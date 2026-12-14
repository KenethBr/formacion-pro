import {
  AuthenticationDetails,
  CognitoUser,
  CognitoUserAttribute,
  CognitoUserPool,
  type CognitoUserSession,
  type ICognitoStorage,
} from 'amazon-cognito-identity-js';
import { createAuthError } from './authErrors';
import { appConfig, isCognitoConfigured } from './config';

export interface AuthSessionUser {
  userId: string;
  email: string;
  name?: string;
  groups: string[];
  role: 'admin' | 'student';
  idToken: string;
}

// Se usa sessionStorage en lugar de localStorage para reducir la exposicion persistente de tokens
const sessionStorageAdapter: ICognitoStorage = {
  setItem(key: string, value: string): string {
    window.sessionStorage.setItem(key, value);
    return value;
  },
  getItem(key: string): string {
    return window.sessionStorage.getItem(key) || '';
  },
  removeItem(key: string): void {
    window.sessionStorage.removeItem(key);
  },
  clear(): void {
    window.sessionStorage.clear();
  },
};

function getPool(): CognitoUserPool {
  if (!isCognitoConfigured()) {
    throw createAuthError('AuthNotConfigured', 'Cognito no está configurado en las variables de entorno.');
  }
  return new CognitoUserPool({
    UserPoolId: appConfig.userPoolId,
    ClientId: appConfig.clientId,
    Storage: sessionStorageAdapter,
  });
}

function getCognitoUser(email: string): CognitoUser {
  return new CognitoUser({
    Username: email.trim().toLowerCase(),
    Pool: getPool(),
    Storage: sessionStorageAdapter,
  });
}

function sessionToUser(session: CognitoUserSession): AuthSessionUser {
  const idToken = session.getIdToken();
  const payload = idToken.decodePayload() as Record<string, unknown>;
  const rawGroups = payload['cognito:groups'];
  const groups = Array.isArray(rawGroups)
    ? rawGroups.map((g) => String(g))
    : typeof rawGroups === 'string'
      ? rawGroups.split(',').map((g) => g.trim()).filter(Boolean)
      : [];

  return {
    userId: String(payload.sub || ''),
    email: String(payload.email || payload['cognito:username'] || ''),
    name: payload.name ? String(payload.name) : undefined,
    groups,
    role: groups.includes('admin') ? 'admin' : 'student',
    idToken: idToken.getJwtToken(),
  };
}

export async function getCurrentUserSession(): Promise<AuthSessionUser | null> {
  if (!isCognitoConfigured()) return null;
  const pool = getPool();
  const currentUser = pool.getCurrentUser();
  if (!currentUser) return null;

  return new Promise((resolve) => {
    currentUser.getSession((err: Error | null, session: CognitoUserSession | null) => {
      if (err || !session || !session.isValid()) {
        resolve(null);
        return;
      }
      resolve(sessionToUser(session));
    });
  });
}

export async function signInUser(email: string, password: string): Promise<AuthSessionUser> {
  const user = getCognitoUser(email);
  const authDetails = new AuthenticationDetails({
    Username: email.trim().toLowerCase(),
    Password: password,
  });

  return new Promise((resolve, reject) => {
    user.authenticateUser(authDetails, {
      onSuccess: (session) => resolve(sessionToUser(session)),
      onFailure: (err) => reject(err),
      newPasswordRequired: () =>
        reject(createAuthError('NewPasswordRequired', 'La cuenta requiere cambiar la contraseña temporal.')),
    });
  });
}

export async function signUpUser(email: string, password: string, fullName: string): Promise<void> {
  const pool = getPool();
  const normalizedEmail = email.trim().toLowerCase();
  const attributes = [
    new CognitoUserAttribute({ Name: 'email', Value: normalizedEmail }),
    ...(fullName.trim() ? [new CognitoUserAttribute({ Name: 'name', Value: fullName.trim() })] : []),
  ];

  return new Promise((resolve, reject) => {
    pool.signUp(normalizedEmail, password, attributes, [], (err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

export async function confirmSignUpUser(email: string, code: string): Promise<void> {
  const user = getCognitoUser(email);

  return new Promise((resolve, reject) => {
    user.confirmRegistration(code.trim(), true, (err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

export async function resendConfirmationCode(email: string): Promise<void> {
  const user = getCognitoUser(email);

  return new Promise((resolve, reject) => {
    user.resendConfirmationCode((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

export async function getFreshIdToken(): Promise<string | null> {
  const session = await getCurrentUserSession();
  return session?.idToken ?? null;
}

export function signOutUser(): void {
  if (!isCognitoConfigured()) return;
  const pool = getPool();
  const currentUser = pool.getCurrentUser();
  if (currentUser) {
    currentUser.signOut();
  }
  window.sessionStorage.clear();
}
