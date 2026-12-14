export type PasswordRuleId = 'length' | 'lower' | 'upper' | 'number' | 'symbol';

export interface PasswordRule {
  id: PasswordRuleId;
  /** Texto del requisito en la lista de verificacion */
  label: string;
  /** Texto para el mensaje "Te falta: ..." */
  missing: string;
  test: (password: string) => boolean;
}

/** Politica del User Pool de Cognito (minimo 8, minuscula, mayuscula, numero y simbolo). */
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

export interface PasswordRuleResult extends PasswordRule {
  ok: boolean;
}

export interface PasswordEvaluation {
  results: PasswordRuleResult[];
  missing: PasswordRuleResult[];
  /** Cantidad de requisitos cumplidos (0 a 5) */
  score: number;
  valid: boolean;
}

export function evaluatePassword(password: string): PasswordEvaluation {
  const results = PASSWORD_RULES.map((rule) => ({ ...rule, ok: rule.test(password) }));
  const missing = results.filter((r) => !r.ok);
  return { results, missing, score: results.length - missing.length, valid: missing.length === 0 };
}

/** Une una lista en espanol: "a, b y c". */
export function joinSpanish(items: string[]): string {
  if (items.length === 0) return '';
  if (items.length === 1) return items[0];
  return `${items.slice(0, -1).join(', ')} y ${items[items.length - 1]}`;
}

/** Devuelve un mensaje claro de lo que le falta a la contrasena, o undefined si es valida. */
export function passwordErrorMessage(password: string): string | undefined {
  if (!password) return 'Crea una contraseña para tu cuenta.';
  if (/^\s|\s$/.test(password)) return 'La contraseña no puede empezar ni terminar con espacios.';
  const { missing } = evaluatePassword(password);
  if (missing.length === 0) return undefined;
  return `Te falta: ${joinSpanish(missing.map((m) => m.missing))}.`;
}
