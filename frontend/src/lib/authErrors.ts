/**
 * @file Mapeo de excepciones de AWS Cognito a mensajes de error en español y campos afectados.
 */

/** Identificadores de los campos del formulario de autenticación. */
export type AuthField = 'email' | 'password' | 'confirmPassword' | 'name' | 'code';

/** Resultado normalizado tras traducir un error de autenticación. */
export interface TranslatedAuthError {
  /** Mensaje claro en español para mostrar al usuario. */
  message: string;
  /** Campos que deben marcarse como inválidos; si es uno solo, el mensaje se muestra bajo ese campo. */
  fields: AuthField[];
  /** Indica que la cuenta existe pero requiere confirmar el código enviado por correo. */
  needsConfirmation?: boolean;
}

/** Flujo de autenticación desde el que se originó el error. */
export type AuthContext = 'login' | 'signup' | 'confirm' | 'resend';

const GENERIC = 'Ocurrió un error inesperado. Inténtalo de nuevo en unos segundos.';

function errorCode(err: unknown): string {
  if (typeof err === 'object' && err !== null) {
    const e = err as { code?: unknown; name?: unknown };
    if (typeof e.code === 'string' && e.code) return e.code;
    if (typeof e.name === 'string' && e.name) return e.name;
  }
  return '';
}

function errorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) return String((err as { message: unknown }).message);
  return '';
}

/**
 * Crea una instancia de `Error` enriquecida con la propiedad `code` para emular códigos de Cognito.
 *
 * @param code - Código identificador del error (por ejemplo, `AuthNotConfigured`).
 * @param message - Descripción técnica del error.
 * @returns Instancia de `Error` con el código adjunto.
 */
export function createAuthError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

/**
 * Traduce los códigos de error de AWS Cognito (y fallos de red) a mensajes en español
 * junto con los campos que la interfaz debe resaltar.
 *
 * @param err - Excepción devuelta por `amazon-cognito-identity-js` o por `lib/auth.ts`.
 * @param context - Flujo actual (`login`, `signup`, `confirm` o `resend`) para ajustar el mensaje.
 * @returns Objeto con el mensaje localizado, los campos afectados y señales de flujo.
 */
export function translateAuthError(err: unknown, context: AuthContext): TranslatedAuthError {
  const code = errorCode(err);
  const raw = errorMessage(err).toLowerCase();

  if (code === 'NetworkError' || raw.includes('network error') || raw.includes('failed to fetch')) {
    return {
      message: 'No pudimos conectarnos. Revisa tu conexión a internet e inténtalo de nuevo.',
      fields: [],
    };
  }

  switch (code) {
    case 'UserNotConfirmedException':
      return {
        message: 'Tu cuenta todavía no está confirmada. Escribe el código de 6 dígitos que enviamos a tu correo.',
        fields: [],
        needsConfirmation: true,
      };
    case 'NotAuthorizedException':
    case 'UserNotFoundException':
      // Cognito agrupa bloqueos y cuentas deshabilitadas bajo NotAuthorizedException; se distinguen por el texto
      if (raw.includes('attempts exceeded')) {
        return {
          message: 'Superaste el número de intentos permitidos. Espera unos minutos antes de volver a intentarlo.',
          fields: [],
        };
      }
      if (raw.includes('disabled')) {
        return { message: 'Esta cuenta está deshabilitada. Contacta al administrador.', fields: [] };
      }
      if (context === 'confirm') {
        return { message: 'No pudimos confirmar esta cuenta. Revisa el correo y el código.', fields: ['email', 'code'] };
      }
      return {
        message: 'El correo o la contraseña no son correctos. Revisa tus datos e inténtalo otra vez.',
        fields: ['email', 'password'],
      };
    case 'UsernameExistsException':
    case 'AliasExistsException':
      return {
        message: 'Ya existe una cuenta con este correo. Inicia sesión o usa otro correo.',
        fields: ['email'],
      };
    case 'InvalidPasswordException':
      return {
        message:
          'La contraseña no cumple los requisitos de seguridad: mínimo 8 caracteres con mayúscula, minúscula, número y símbolo.',
        fields: ['password'],
      };
    case 'InvalidParameterException':
      if (raw.includes('email')) {
        return { message: 'El correo electrónico no es válido.', fields: ['email'] };
      }
      if (raw.includes('password')) {
        return {
          message:
            'La contraseña no cumple los requisitos de seguridad: mínimo 8 caracteres con mayúscula, minúscula, número y símbolo.',
          fields: ['password'],
        };
      }
      return { message: 'Algún dato no es válido. Revisa el formulario.', fields: [] };
    case 'CodeMismatchException':
      return {
        message: 'El código no es correcto. Revisa tu correo y vuelve a escribirlo.',
        fields: ['code'],
      };
    case 'ExpiredCodeException':
      return {
        message: 'El código expiró. Pulsa "Reenviar código" para recibir uno nuevo.',
        fields: ['code'],
      };
    case 'LimitExceededException':
    case 'TooManyRequestsException':
    case 'TooManyFailedAttemptsException':
      return {
        message: 'Hiciste demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.',
        fields: [],
      };
    case 'PasswordResetRequiredException':
      return { message: 'Debes restablecer tu contraseña antes de poder entrar.', fields: ['password'] };
    case 'NewPasswordRequired':
      return {
        message: 'Tu cuenta tiene una contraseña temporal. Pide al administrador que la restablezca.',
        fields: ['password'],
      };
    case 'AuthNotConfigured':
      return {
        message: 'El inicio de sesión no está configurado en este entorno. Avisa al administrador del sitio.',
        fields: [],
      };
    default:
      return { message: GENERIC, fields: [] };
  }
}
