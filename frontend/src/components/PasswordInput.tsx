/**
 * @file Campo de contraseña reutilizable con botón accesible para alternar visibilidad.
 * Expone `forwardRef` para permitir foco programático ante errores de validación y enlaza atributos ARIA.
 */

import { forwardRef, useState } from 'react';
import { PixelSprite } from './PixelSprite';

/** Propiedades del control `PasswordInput`. */
interface PasswordInputProps {
  id: string;
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  autoComplete?: string;
  invalid?: boolean;
  describedBy?: string;
  disabled?: boolean;
}

/**
 * Input de contraseña con alternador "VER / OCULTAR", soporte de `aria-invalid`/`aria-describedby`
 * y referencia reenviada al `<input>` nativo.
 */
export const PasswordInput = forwardRef<HTMLInputElement, PasswordInputProps>(function PasswordInput(
  { id, value, onChange, onBlur, placeholder, autoComplete, invalid, describedBy, disabled },
  ref
) {
  const [visible, setVisible] = useState(false);

  return (
    <div className={`password-wrap ${invalid ? 'is-invalid' : ''}`}>
      <input
        ref={ref}
        id={id}
        type={visible ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        autoComplete={autoComplete}
        aria-invalid={invalid ? 'true' : undefined}
        aria-describedby={describedBy}
        disabled={disabled}
      />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible((prev) => !prev)}
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        disabled={disabled}
      >
        <PixelSprite name={visible ? 'eyeOff' : 'eye'} size={18} />
        <span className="password-toggle-text">{visible ? 'OCULTAR' : 'VER'}</span>
      </button>
    </div>
  );
});
