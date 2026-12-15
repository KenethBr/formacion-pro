/**
 * @file Configuración de entorno del cliente web.
 * Centraliza las variables públicas de Vite para conectar con la API HTTP y AWS Cognito.
 */

/** Parámetros de configuración leídos desde las variables de entorno `VITE_*`. */
export const appConfig = {
  // Elimina la barra diagonal final para evitar rutas duplicadas al concatenar endpoints
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, ''),
  region: import.meta.env.VITE_AWS_REGION || 'us-east-1',
  userPoolId: import.meta.env.VITE_COGNITO_USER_POOL_ID || '',
  clientId: import.meta.env.VITE_COGNITO_CLIENT_ID || '',
};

/**
 * Indica si el entorno cuenta con las credenciales públicas mínimas de AWS Cognito.
 * @returns `true` cuando `userPoolId` y `clientId` están definidos.
 */
export function isCognitoConfigured(): boolean {
  return Boolean(appConfig.userPoolId && appConfig.clientId);
}
