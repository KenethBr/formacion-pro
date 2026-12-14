import { useEffect, useState, type FormEvent } from 'react';
import {
  confirmSignUpUser,
  signInUser,
  signUpUser,
  type AuthSessionUser,
} from '../lib/auth';
import { isCognitoConfigured } from '../lib/config';

type AuthMode = 'login' | 'signup' | 'confirm';

interface AuthModalProps {
  onClose: () => void;
  onAuthenticated: (user: AuthSessionUser) => void;
}

function mapAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('UserNotConfirmedException')) {
    return 'Tu cuenta aun no esta confirmada. Ingresa el codigo enviado a tu correo en la pestana Confirmar.';
  }
  if (msg.includes('NotAuthorizedException')) {
    return 'Correo o contrasena incorrectos.';
  }
  if (msg.includes('UsernameExistsException')) {
    return 'Ya existe una cuenta registrada con ese correo.';
  }
  if (msg.includes('InvalidPasswordException')) {
    return 'La contrasena debe tener minimo 8 caracteres, mayuscula, minuscula, numero y simbolo.';
  }
  if (msg.includes('CodeMismatchException')) {
    return 'El codigo de verificacion no coincide.';
  }
  return msg || 'No se pudo completar la autenticacion.';
}

export function AuthModal({ onClose, onAuthenticated }: AuthModalProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, busy]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);

    try {
      if (mode === 'login') {
        const user = await signInUser(email, password);
        onAuthenticated(user);
        onClose();
      } else if (mode === 'signup') {
        await signUpUser(email, password, fullName);
        setInfo('Cuenta creada. Revisa tu correo e ingresa el codigo de verificacion.');
        setMode('confirm');
      } else {
        await confirmSignUpUser(email, code);
        setInfo('Cuenta verificada correctamente. Ahora puedes iniciar sesion.');
        setMode('login');
      }
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="auth-modal-title">ACCESO COGNITO</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Cerrar">
            X
          </button>
        </div>

        {!isCognitoConfigured() && (
          <div className="alert alert-error">
            <span>Faltan variables VITE_COGNITO_USER_POOL_ID y VITE_COGNITO_CLIENT_ID en el entorno.</span>
          </div>
        )}

        <div className="tab-strip">
          <button
            type="button"
            className={`btn btn-sm ${mode === 'login' ? 'btn-active' : ''}`}
            onClick={() => {
              setMode('login');
              setError(null);
            }}
          >
            Entrar
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'signup' ? 'btn-active' : ''}`}
            onClick={() => {
              setMode('signup');
              setError(null);
            }}
          >
            Registro
          </button>
          <button
            type="button"
            className={`btn btn-sm ${mode === 'confirm' ? 'btn-active' : ''}`}
            onClick={() => {
              setMode('confirm');
              setError(null);
            }}
          >
            Confirmar
          </button>
        </div>

        {error && (
          <div className="alert alert-error">
            <span>{error}</span>
          </div>
        )}

        {info && (
          <div className="alert alert-success">
            <span>{info}</span>
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="auth-email">Correo electronico</label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="usuario@correo.com"
            />
          </div>

          {mode === 'signup' && (
            <div className="field">
              <label htmlFor="auth-name">Nombre completo</label>
              <input
                id="auth-name"
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Tu nombre"
              />
            </div>
          )}

          {(mode === 'login' || mode === 'signup') && (
            <div className="field">
              <label htmlFor="auth-password">Contrasena</label>
              <input
                id="auth-password"
                type="password"
                required
                minLength={8}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Min. 8 chars (Aa1!)"
              />
              {mode === 'signup' && (
                <span className="field-hint">Debe incluir mayuscula, minuscula, numero y simbolo.</span>
              )}
            </div>
          )}

          {mode === 'confirm' && (
            <div className="field">
              <label htmlFor="auth-code">Codigo de verificacion</label>
              <input
                id="auth-code"
                type="text"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="123456"
              />
            </div>
          )}

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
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
                  ? 'INICIAR SESION'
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
