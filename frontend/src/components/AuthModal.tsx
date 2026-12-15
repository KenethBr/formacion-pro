/**
 * @file Modal de autenticación con AWS Cognito (inicio de sesión, registro y confirmación por correo).
 * Incluye validación accesible con foco automático al primer campo inválido, medidor de seguridad
 * de contraseña en vivo y límite de reenvío de código con temporizador.
 */

import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  confirmSignUpUser,
  resendConfirmationCode,
  signInUser,
  signUpUser,
  type AuthSessionUser,
} from '../lib/auth';
import { translateAuthError, type AuthField } from '../lib/authErrors';
import { isCognitoConfigured } from '../lib/config';
import { evaluatePassword, passwordErrorMessage } from '../lib/passwordRules';
import { PasswordInput } from './PasswordInput';
import { PixelSprite } from './PixelSprite';

type AuthMode = 'login' | 'signup' | 'confirm';

/** Propiedades del modal de autenticación de usuarios. */
interface AuthModalProps {
  onClose: () => void;
  onAuthenticated: (user: AuthSessionUser) => void;
}

type FieldErrors = Partial<Record<AuthField, string>>;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const STRENGTH_LABELS = [
  'Sin contraseña',
  'Muy débil',
  'Débil',
  'Media',
  'Casi lista',
  'Segura',
] as const;

/**
 * Modal interactivo para iniciar sesión, crear cuenta o confirmar el código de 6 dígitos en Cognito.
 */
export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');

  const [busy, setBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [invalidFields, setInvalidFields] = useState<Set<AuthField>>(new Set());
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [touchedPassword, setTouchedPassword] = useState(false);

  const emailRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);
  const confirmPasswordRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  const pwdEval = useMemo(() => evaluatePassword(password), [password]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, busy]);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  function clearFieldError(field: AuthField) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
    setInvalidFields((prev) => {
      if (!prev.has(field)) return prev;
      const next = new Set(prev);
      next.delete(field);
      return next;
    });
  }

  function switchMode(nextMode: AuthMode) {
    setMode(nextMode);
    setFieldErrors({});
    setInvalidFields(new Set());
    setBannerError(null);
    setInfo(null);
    setTouchedPassword(false);
  }

  function focusFirstInvalid(fields: AuthField[]) {
    const first = fields[0];
    if (first === 'email') emailRef.current?.focus();
    else if (first === 'name') nameRef.current?.focus();
    else if (first === 'password') passwordRef.current?.focus();
    else if (first === 'confirmPassword') confirmPasswordRef.current?.focus();
    else if (first === 'code') codeRef.current?.focus();
  }

  function validateForm(): boolean {
    const errors: FieldErrors = {};
    const order: AuthField[] = [];
    const normalizedEmail = email.trim();

    if (!normalizedEmail) {
      errors.email = 'Escribe tu correo electrónico.';
      order.push('email');
    } else if (!EMAIL_RE.test(normalizedEmail)) {
      errors.email = 'El formato del correo no es válido (ejemplo: nombre@correo.com).';
      order.push('email');
    }

    if (mode === 'signup') {
      if (!fullName.trim() || fullName.trim().length < 2) {
        errors.name = 'Escribe tu nombre completo (mínimo 2 caracteres).';
        order.push('name');
      }

      const pwdErr = passwordErrorMessage(password);
      if (pwdErr) {
        errors.password = pwdErr;
        order.push('password');
      }

      if (!confirmPassword) {
        errors.confirmPassword = 'Repite tu contraseña para confirmarla.';
        order.push('confirmPassword');
      } else if (confirmPassword !== password) {
        errors.confirmPassword = 'Las contraseñas no coinciden.';
        order.push('confirmPassword');
      }
    }

    if (mode === 'login') {
      if (!password) {
        errors.password = 'Escribe tu contraseña.';
        order.push('password');
      }
    }

    if (mode === 'confirm') {
      const cleanCode = code.trim();
      if (!cleanCode) {
        errors.code = 'Escribe el código de 6 dígitos que enviamos a tu correo.';
        order.push('code');
      } else if (!/^\d{6}$/.test(cleanCode)) {
        errors.code = 'El código debe tener exactamente 6 números.';
        order.push('code');
      }
    }

    setFieldErrors(errors);
    setInvalidFields(new Set(order));

    if (order.length > 0) {
      setBannerError(
        order.length === 1
          ? errors[order[0]] || 'Revisa el campo marcado en rojo.'
          : 'Revisa los campos marcados en rojo antes de continuar.'
      );
      focusFirstInvalid(order);
      return false;
    }

    setBannerError(null);
    return true;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setInfo(null);
    if (mode === 'signup') setTouchedPassword(true);

    if (!validateForm()) return;

    setBusy(true);
    try {
      if (mode === 'login') {
        const user = await signInUser(email, password);
        onAuthenticated(user);
        onClose();
      } else if (mode === 'signup') {
        await signUpUser(email, password, fullName);
        setFieldErrors({});
        setInvalidFields(new Set());
        setBannerError(null);
        setInfo('Cuenta creada correctamente. Revisa tu correo e ingresa el código de 6 dígitos.');
        setMode('confirm');
      } else {
        await confirmSignUpUser(email, code);
        setFieldErrors({});
        setInvalidFields(new Set());
        setBannerError(null);
        setInfo('Cuenta verificada. Ya puedes iniciar sesión con tu correo y contraseña.');
        setMode('login');
      }
    } catch (err) {
      const translated = translateAuthError(err, mode);
      // Si Cognito indica cuenta sin verificar, redirige automáticamente a la pestaña de confirmación
      if (translated.needsConfirmation) {
        setMode('confirm');
        setFieldErrors({});
        setInvalidFields(new Set());
        setBannerError(null);
        setInfo(translated.message);
        return;
      }

      // Un error de campo único se muestra inline; errores múltiples o generales van en el banner superior
      if (translated.fields.length === 1) {
        const onlyField = translated.fields[0];
        setFieldErrors({ [onlyField]: translated.message });
        setInvalidFields(new Set([onlyField]));
        setBannerError(null);
        focusFirstInvalid([onlyField]);
      } else if (translated.fields.length > 1) {
        setFieldErrors({});
        setInvalidFields(new Set(translated.fields));
        setBannerError(translated.message);
        focusFirstInvalid(translated.fields);
      } else {
        setFieldErrors({});
        setInvalidFields(new Set());
        setBannerError(translated.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResendCode() {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || !EMAIL_RE.test(normalizedEmail)) {
      setFieldErrors({ email: 'Escribe un correo válido para reenviar el código.' });
      setInvalidFields(new Set(['email']));
      emailRef.current?.focus();
      return;
    }

    setResending(true);
    setBannerError(null);
    setInfo(null);
    try {
      await resendConfirmationCode(normalizedEmail);
      setInfo('Enviamos un nuevo código a tu correo. Revisa también la carpeta de spam.');
      setResendCooldown(30);
    } catch (err) {
      const translated = translateAuthError(err, 'resend');
      setBannerError(translated.message);
    } finally {
      setResending(false);
    }
  }

  const isEmailInvalid = invalidFields.has('email') || Boolean(fieldErrors.email);
  const isNameInvalid = invalidFields.has('name') || Boolean(fieldErrors.name);
  const isPasswordInvalid =
    invalidFields.has('password') ||
    Boolean(fieldErrors.password) ||
    (mode === 'signup' && touchedPassword && password.length > 0 && !pwdEval.valid);
  const isConfirmInvalid = invalidFields.has('confirmPassword') || Boolean(fieldErrors.confirmPassword);
  const isCodeInvalid = invalidFields.has('code') || Boolean(fieldErrors.code);

  const livePasswordError =
    fieldErrors.password ||
    (mode === 'signup' && touchedPassword && password.length > 0 ? passwordErrorMessage(password) : undefined);

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="modal-panel modal-auth">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-mascot" aria-hidden="true">
              <PixelSprite name={mode === 'signup' ? 'chispa' : mode === 'confirm' ? 'floppy' : 'sombra'} size={34} />
            </span>
            <div>
              <h2 id="auth-modal-title">
                {mode === 'login' ? 'INICIAR SESIÓN' : mode === 'signup' ? 'CREAR CUENTA' : 'CONFIRMAR CORREO'}
              </h2>
              <p className="modal-subtitle">
                {mode === 'login'
                  ? 'Accede con tu cuenta de FormaciónPro (AWS Cognito).'
                  : mode === 'signup'
                    ? 'Regístrate para inscribirte en los talleres disponibles.'
                    : 'Ingresa el código de 6 dígitos enviado a tu correo.'}
              </p>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} disabled={busy} aria-label="Cerrar">
            X
          </button>
        </div>

        {!isCognitoConfigured() && (
          <div className="alert alert-error" role="alert">
            <span>El servicio de autenticación no está configurado en este entorno.</span>
          </div>
        )}

        <div className="tab-strip" role="tablist" aria-label="Opciones de acceso">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`btn btn-sm ${mode === 'login' ? 'btn-active' : ''}`}
            onClick={() => switchMode('login')}
          >
            Entrar
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`btn btn-sm ${mode === 'signup' ? 'btn-active' : ''}`}
            onClick={() => switchMode('signup')}
          >
            Registro
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'confirm'}
            className={`btn btn-sm ${mode === 'confirm' ? 'btn-active' : ''}`}
            onClick={() => switchMode('confirm')}
          >
            Confirmar
          </button>
        </div>

        {bannerError && (
          <div className="alert alert-error" role="alert">
            <span>{bannerError}</span>
          </div>
        )}

        {info && (
          <div className="alert alert-success" role="status">
            <span>{info}</span>
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="auth-email">Correo electrónico</label>
            <input
              ref={emailRef}
              id="auth-email"
              type="email"
              autoComplete="email"
              className={isEmailInvalid ? 'is-invalid' : undefined}
              aria-invalid={isEmailInvalid ? 'true' : undefined}
              aria-describedby={fieldErrors.email ? 'auth-email-err' : undefined}
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                clearFieldError('email');
              }}
              placeholder="tu-correo@uip.pa"
            />
            {fieldErrors.email && (
              <span id="auth-email-err" className="field-error" role="alert">
                {fieldErrors.email}
              </span>
            )}
          </div>

          {mode === 'signup' && (
            <div className="field">
              <label htmlFor="auth-name">Nombre completo</label>
              <input
                ref={nameRef}
                id="auth-name"
                type="text"
                autoComplete="name"
                className={isNameInvalid ? 'is-invalid' : undefined}
                aria-invalid={isNameInvalid ? 'true' : undefined}
                aria-describedby={fieldErrors.name ? 'auth-name-err' : undefined}
                value={fullName}
                onChange={(e) => {
                  setFullName(e.target.value);
                  clearFieldError('name');
                }}
                placeholder="Ej. Keneth Bravo"
              />
              {fieldErrors.name && (
                <span id="auth-name-err" className="field-error" role="alert">
                  {fieldErrors.name}
                </span>
              )}
            </div>
          )}

          {(mode === 'login' || mode === 'signup') && (
            <div className="field">
              <label htmlFor="auth-password">Contraseña</label>
              <PasswordInput
                ref={passwordRef}
                id="auth-password"
                value={password}
                onChange={(val) => {
                  setPassword(val);
                  clearFieldError('password');
                }}
                onBlur={() => {
                  if (mode === 'signup' && password.length > 0) setTouchedPassword(true);
                }}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                placeholder={mode === 'login' ? 'Escribe tu contraseña' : 'Mín. 8 chars con Aa1!'}
                invalid={isPasswordInvalid}
                describedBy={
                  [
                    livePasswordError ? 'auth-password-err' : '',
                    mode === 'signup' ? 'auth-password-rules' : '',
                  ]
                    .filter(Boolean)
                    .join(' ') || undefined
                }
                disabled={busy}
              />

              {livePasswordError && (
                <span id="auth-password-err" className="field-error" role="alert">
                  {livePasswordError}
                </span>
              )}

              {mode === 'signup' && (
                <div id="auth-password-rules" className="pwd-checklist">
                  <div className="pwd-meter-header">
                    <span>Seguridad de contraseña</span>
                    <strong className={`pwd-strength-level level-${pwdEval.score}`}>
                      {STRENGTH_LABELS[pwdEval.score]} ({pwdEval.score}/5)
                    </strong>
                  </div>
                  <div className="pwd-meter" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((seg) => (
                      <span
                        key={seg}
                        className={`pwd-meter-seg ${pwdEval.score >= seg ? `filled level-${pwdEval.score}` : ''}`}
                      />
                    ))}
                  </div>
                  <ul className="pwd-rules-list">
                    {pwdEval.results.map((rule) => (
                      <li
                        key={rule.id}
                        className={`pwd-rule ${rule.ok ? 'ok' : touchedPassword || password.length > 0 ? 'missing' : ''}`}
                      >
                        <span className="pwd-rule-mark" aria-hidden="true">
                          {rule.ok ? '[OK]' : '[  ]'}
                        </span>
                        <span>{rule.label}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}

          {mode === 'signup' && (
            <div className="field">
              <label htmlFor="auth-confirm-password">Confirmar contraseña</label>
              <PasswordInput
                ref={confirmPasswordRef}
                id="auth-confirm-password"
                value={confirmPassword}
                onChange={(val) => {
                  setConfirmPassword(val);
                  clearFieldError('confirmPassword');
                }}
                autoComplete="new-password"
                placeholder="Vuelve a escribir tu contraseña"
                invalid={isConfirmInvalid}
                describedBy={fieldErrors.confirmPassword ? 'auth-confirm-err' : undefined}
                disabled={busy}
              />
              {fieldErrors.confirmPassword && (
                <span id="auth-confirm-err" className="field-error" role="alert">
                  {fieldErrors.confirmPassword}
                </span>
              )}
            </div>
          )}

          {mode === 'confirm' && (
            <div className="field">
              <label htmlFor="auth-code">Código de verificación</label>
              <input
                ref={codeRef}
                id="auth-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                className={isCodeInvalid ? 'is-invalid' : undefined}
                aria-invalid={isCodeInvalid ? 'true' : undefined}
                aria-describedby={fieldErrors.code ? 'auth-code-err' : undefined}
                value={code}
                onChange={(e) => {
                  setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                  clearFieldError('code');
                }}
                placeholder="123456"
              />
              {fieldErrors.code && (
                <span id="auth-code-err" className="field-error" role="alert">
                  {fieldErrors.code}
                </span>
              )}
              <div className="resend-row">
                <span className="field-hint">¿No recibiste el correo?</span>
                <button
                  type="button"
                  className="btn-link"
                  onClick={handleResendCode}
                  disabled={resending || resendCooldown > 0}
                >
                  {resending
                    ? 'Enviando...'
                    : resendCooldown > 0
                      ? `Reenviar en ${resendCooldown}s`
                      : 'Reenviar código'}
                </button>
              </div>
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose} disabled={busy}>
              Cancelar
            </button>
            <button
              type="submit"
              className="btn btn-primary btn-pixel"
              disabled={busy || !isCognitoConfigured()}
            >
              {busy
                ? 'ENVIANDO...'
                : mode === 'login'
                  ? 'INICIAR SESIÓN'
                  : mode === 'signup'
                    ? 'CREAR CUENTA'
                    : 'VERIFICAR'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
