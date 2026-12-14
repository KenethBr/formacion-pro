export type AuthField = 'email' | 'password' | 'confirmPassword' | 'name' | 'code';

export interface TranslatedAuthError {
  /** Mensaje claro en espanol para mostrar al usuario */
  message: string;
  /** Campos que deben marcarse en rojo. Si es uno solo, el mensaje va bajo ese campo */
  fields: AuthField[];
  /** La cuenta existe pero falta confirmar el correo */
  needsConfirmation?: boolean;
}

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

/** Crea un error con codigo propio (usado por lib/auth.ts). */
export function createAuthError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

/** Traduce los errores de Cognito a mensajes claros en espanol. */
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
