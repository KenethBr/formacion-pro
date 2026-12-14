import type { AuthSessionUser } from '../lib/auth';
import { PixelBrandIcon, PixelLockIcon, PixelMoonIcon, PixelSunIcon, PixelUsersIcon } from './PixelIcons';

export type ActiveView = 'catalog' | 'registrations' | 'admin';

interface NavbarProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  activeView: ActiveView;
  onSelectView: (view: ActiveView) => void;
  user: AuthSessionUser | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export function Navbar({
  theme,
  onToggleTheme,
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
            <PixelBrandIcon size={20} />
          </span>
          <span>
            <span className="pixel-font brand-title">FORMACIONPRO</span>
            <span className="brand-sub">8-BIT CLOUD WORKSHOPS</span>
          </span>
        </button>

        <nav className="nav-links" aria-label="Navegacion principal">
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
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            title={theme === 'dark' ? 'Modo claro' : 'Modo oscuro'}
          >
            {theme === 'dark' ? <PixelSunIcon /> : <PixelMoonIcon />}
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
