/**
 * @file Reglas de validación de contraseña alineadas con la política del User Pool de AWS Cognito.
 * Permite evaluar fortaleza en tiempo real y construir mensajes claros con los requisitos faltantes.
 */

/** Identificadores de cada criterio de complejidad de contraseña. */
export type PasswordRuleId = 'length' | 'lower' | 'upper' | 'number' | 'symbol';

/** Definición de una regla individual de validación de contraseña. */
export interface PasswordRule {
  id: PasswordRuleId;
  /** Texto del requisito mostrado en la lista de verificación. */
  label: string;
  /** Fragmento empleado para componer el mensaje `"Te falta: ..."`. */
  missing: string;
  test: (password: string) => boolean;
}

/** Política del User Pool de Cognito (mínimo 8 caracteres, minúscula, mayúscula, número y símbolo). */
export const PASSWORD_RULES: PasswordRule[] = [
  { id: 'length', label: 'Mínimo 8 caracteres', missing: 'al menos 8 caracteres', test: (p) => p.length >= 8 },
  { id: 'lower', label: 'Una letra minúscula', missing: 'una letra minúscula', test: (p) => /[a-z]/.test(p) },
  { id: 'upper', label: 'Una letra mayúscula', missing: 'una letra mayúscula', test: (p) => /[A-Z]/.test(p) },
  { id: 'number', label: 'Un número', missing: 'un número', test: (p) => /\d/.test(p) },
  {
    id: 'symbol',
    label: 'Un símbolo (por ejemplo ! @ # $ * _ -)',
    missing: 'un símbolo (por ejemplo ! @ # $ * _ -)',
    test: (p) => /[^A-Za-z0-9\s]/.test(p),
  },
];

/** Regla de contraseña enriquecida con el resultado booleano de evaluación. */
export interface PasswordRuleResult extends PasswordRule {
  ok: boolean;
}

/** Resultado agregado de evaluar una contraseña contra todas las reglas vigentes. */
export interface PasswordEvaluation {
  results: PasswordRuleResult[];
  missing: PasswordRuleResult[];
  /** Cantidad de requisitos cumplidos (0 a 5). */
  score: number;
  valid: boolean;
}

/**
 * Evalúa una contraseña contra todas las reglas de `PASSWORD_RULES`.
 *
 * @param password - Contraseña ingresada por el usuario.
 * @returns Detalle de reglas cumplidas, faltantes, puntuación y validez global.
 */
export function evaluatePassword(password: string): PasswordEvaluation {
  const results = PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(password) }));
  const missing = results.filter((r) => !r.ok);
  return { results, missing, score: results.length - missing.length, valid: missing.length === 0 };
}

/**
 * Formatea una lista de textos en español separando con comas y conjunción final (`"a, b y c"`).
 *
 * @param items - Elementos a enumerar.
 * @returns Cadena enumerada en español.
 */
export function joinSpanish(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/**
 * Devuelve un mensaje en español describiendo exactamente qué le falta a la contraseña,
 * o `undefined` si cumple todos los criterios y no tiene espacios en los extremos.
 *
 * @param password - Contraseña a validar.
 * @returns Mensaje de error localizado o `undefined` cuando es válida.
 */
export function passwordErrorMessage(password: string): string | undefined {
  if (!password) return 'Crea una contraseña para tu cuenta.';
  if (/^\s|\s$/.test(password)) return 'La contraseña no puede empezar ni terminar con espacios.';
  const { missing } = evaluatePassword(password);
  if (missing.length === 0) return undefined;
  return `Te falta: ${joinSpanish(missing.map((m) => m.missing))}.`;
}
