/**
 * @file Servicio de autenticación sobre AWS Cognito SRP (`amazon-cognito-identity-js`).
 * Gestiona inicio de sesión, registro, confirmación por código, refresco de ID token JWT
 * y almacenamiento acotado a `sessionStorage`.
 */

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

/** Datos de identidad y autorización extraídos del ID token JWT de Cognito. */
export interface AuthSessionUser {
  userId: string;
  email: string;
  name?: string;
  groups: string[];
  role: 'admin' | 'student';
  idToken: string;
}

// Se usa sessionStorage en lugar de localStorage para reducir la exposición persistente de tokens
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
  // El claim `cognito:groups` puede llegar como arreglo o cadena separada por comas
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

/**
 * Recupera la sesión vigente en `sessionStorage` y refresca automáticamente los tokens
 * con el refresh token de Cognito si el ID token expiró.
 *
 * @returns Usuario autenticado o `null` si no existe una sesión válida.
 */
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

/**
 * Autentica un usuario mediante Cognito SRP con correo y contraseña.
 *
 * @param email - Correo electrónico de la cuenta.
 * @param password - Contraseña del usuario.
 * @returns Sesión activa con el ID token JWT y los grupos asignados.
 */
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

/**
 * Registra una nueva cuenta en el User Pool de Cognito y dispara el envío del código de verificación.
 *
 * @param email - Correo electrónico usado como nombre de usuario.
 * @param password - Contraseña que cumple la política del User Pool.
 * @param fullName - Nombre completo del estudiante (opcional si queda vacío tras limpiar espacios).
 */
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

/**
 * Confirma el registro de una cuenta utilizando el código numérico de 6 dígitos enviado por correo.
 *
 * @param email - Correo asociado a la cuenta pendiente de confirmación.
 * @param code - Código de verificación ingresado por el usuario.
 */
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

/**
 * Solicita a Cognito reenviar el código de confirmación al correo registrado.
 *
 * @param email - Correo de la cuenta sin confirmar.
 */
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

/**
 * Obtiene un ID token JWT vigente para autenticar llamadas protegidas a la API.
 * Delega en `getCurrentUserSession` para renovar el token si está próximo a vencer o expirado.
 *
 * @returns Token JWT fresco o `null` si no hay sesión activa.
 */
export async function getFreshIdToken(): Promise<string | null> {
  const session = await getCurrentUserSession();
  return session?.idToken ?? null;
}

/**
 * Cierra la sesión actual en Cognito y limpia completamente `sessionStorage`.
 */
export function signOutUser(): void {
  if (!isCognitoConfigured()) return;
  const pool = getPool();
  const currentUser = pool.getCurrentUser();
  if (currentUser) {
    currentUser.signOut();
  }
  window.sessionStorage.clear();
}
