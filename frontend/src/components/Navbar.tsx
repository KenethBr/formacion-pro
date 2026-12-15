/**
 * @file Barra de navegación superior fija de FormaciónPro.
 * Permite cambiar entre vistas (catálogo, mis cupos y panel admin según rol),
 * alternar el tema claro/oscuro, controlar los efectos FX y gestionar la sesión.
 */

import type { AuthSessionUser } from '../lib/auth';
import { PixelLockIcon, PixelUsersIcon } from './PixelIcons';
import { PixelSprite } from './PixelSprite';

/** Vistas principales navegables desde la barra superior y el pie de página. */
export type ActiveView = 'catalog' | 'registrations' | 'admin';

/** Propiedades de la barra de navegación `Navbar`. */
interface NavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  fxEnabled: boolean;
  showFxToggle: boolean;
  onToggleFx: () => void;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  user: AuthSessionUser | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

/**
 * Barra de navegación superior con marca, pestañas condicionales por rol y controles de accesibilidad/tema.
 */
export function Navbar({
  theme,
  onToggleTheme,
  fxEnabled,
  showFxToggle,
  onToggleFx,
  activeView,
  onSelectView,
  user,
  onOpenAuth,
  onSignOut,
}: NavbarProps) {
  return (
    <header className="navbar">
      <div className="container navbar-inner">
        <button type="button" className="brand" onClick={() => onSelectView('catalog')}>
          <span className="brand-mark">
            <PixelSprite name="pc" size={24} />
          </span>
          <span>
            <span className="pixel-font brand-title">FORMACIÓNPRO</span>
            <span className="brand-sub">UIP · 8-BIT WORKSHOPS</span>
          </span>
        </button>

        <nav className="nav-links" aria-label="Navegación principal">
          <button
            type="button"
            className={`btn btn-sm ${activeView === 'catalog' ? 'btn-active' : ''}`}
            onClick={() => onSelectView('catalog')}
          >
            Talleres
          </button>

          {user && (
            <button
              type="button"
              className={`btn btn-sm ${activeView === 'registrations' ? 'btn-active' : ''}`}
              onClick={() => onSelectView('registrations')}
            >
              Mis cupos
            </button>
          )}

          {user?.role === 'admin' && (
            <button
              type="button"
              className={`btn btn-sm ${activeView === 'admin' ? 'btn-active' : ''}`}
              onClick={() => onSelectView('admin')}
            >
              Admin
            </button>
          )}
        </nav>

        <div className="nav-actions">
          {showFxToggle && (
            <button
              type="button"
              className={`btn btn-sm btn-ghost fx-toggle-btn ${fxEnabled ? 'fx-on' : ''}`}
              onClick={onToggleFx}
              aria-pressed={fxEnabled}
              title={fxEnabled ? 'Desactivar efectos 8-bit del cursor' : 'Activar efectos 8-bit del cursor'}
            >
              <PixelSprite name="star" size={14} />
              <span>FX: {fxEnabled ? 'ON' : 'OFF'}</span>
            </button>
          )}

          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          >
            <PixelSprite name={theme === 'dark' ? 'sun' : 'moon'} size={16} />
            <span>{theme === 'dark' ? 'CLARO' : 'OSCURO'}</span>
          </button>

          {user ? (
            <>
              <span className="badge" title={user.email}>
                <PixelUsersIcon size={12} />
                <span>{user.role.toUpperCase()}</span>
              </span>
              <button type="button" className="btn btn-sm" onClick={onSignOut}>
                Salir
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-sm btn-primary" onClick={onOpenAuth}>
              <PixelLockIcon size={13} />
              <span>Entrar</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
