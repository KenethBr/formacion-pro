/**
 * @file Pie de página global de FormaciónPro.
 * Agrupa accesos rápidos por categoría, enlaces de documentación del proyecto,
 * cambio de tema claro/oscuro, datos de contacto y pista del código Konami.
 */

import type { ActiveView } from './Navbar';
import { PixelSprite } from './PixelSprite';

/** Propiedades del componente `Footer`. */
interface FooterProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSelectView: (view: ActiveView) => void;
  onSelectCategory: (category: string) => void;
  onOpenAuth: () => void;
  isAuthenticated: boolean;
}

const GITHUB_URL = 'https://github.com/KenethBr/formacion-pro';
const CONTACT_EMAIL = 'kenethstyles528@gmail.com';

/**
 * Pie de página informativo y de navegación rápida de la plataforma.
 */
export function Footer({
  theme,
  onToggleTheme,
  onSelectView,
  onSelectCategory,
  onOpenAuth,
  isAuthenticated,
}: FooterProps) {
  function jumpToCategory(cat: string) {
    onSelectView('catalog');
    onSelectCategory(cat);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-col footer-brand-col">
            <div className="footer-brand-row">
              <span className="footer-sprite-badge">
                <PixelSprite name="pc" size={28} />
              </span>
              <div>
                <strong className="pixel-font footer-brand-name">FORMACIÓNPRO</strong>
                <span className="footer-brand-sub">Talleres de Formación Profesional</span>
              </div>
            </div>
            <p className="footer-desc">
              Plataforma web serverless para la gestión e inscripción a talleres técnicos, desarrollada por{' '}
              <strong>Keneth</strong> para la <strong>Universidad Interamericana de Panamá</strong>.
            </p>
            <div className="footer-mascots" aria-hidden="true">
              <PixelSprite name="chispa" size={28} />
              <PixelSprite name="floppy" size={24} />
              <PixelSprite name="sombra" size={28} />
            </div>
          </div>

          <div className="footer-col">
            <h3 className="footer-heading">NAVEGACIÓN</h3>
            <ul className="footer-list">
              <li>
                <button type="button" className="footer-link" onClick={() => jumpToCategory('ALL')}>
                  Catálogo de talleres
                </button>
              </li>
              <li>
                <button type="button" className="footer-link" onClick={() => jumpToCategory('Cloud')}>
                  Talleres de Cloud
                </button>
              </li>
              <li>
                <button type="button" className="footer-link" onClick={() => jumpToCategory('DevOps')}>
                  Talleres de DevOps
                </button>
              </li>
              <li>
                <button type="button" className="footer-link" onClick={() => jumpToCategory('Seguridad')}>
                  Talleres de Seguridad
                </button>
              </li>
              <li>
                <button
                  type="button"
                  className="footer-link"
                  onClick={() => (isAuthenticated ? onSelectView('registrations') : onOpenAuth())}
                >
                  {isAuthenticated ? 'Mis cupos inscritos' : 'Iniciar sesión / Registro'}
                </button>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3 className="footer-heading">PROYECTO</h3>
            <ul className="footer-list">
              <li>
                <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className="footer-link">
                  Repositorio en GitHub
                </a>
              </li>
              <li>
                <a
                  href={`${GITHUB_URL}/blob/main/docs/arquitectura.md`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  Arquitectura AWS Serverless
                </a>
              </li>
              <li>
                <a
                  href={`${GITHUB_URL}/blob/main/docs/openapi.yaml`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="footer-link"
                >
                  Especificación OpenAPI 3.0
                </a>
              </li>
              <li>
                <button type="button" className="footer-link" onClick={onToggleTheme}>
                  Cambiar a modo {theme === 'dark' ? 'claro' : 'oscuro'}
                </button>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3 className="footer-heading">CONTACTO</h3>
            <div className="footer-contact-card">
              <div className="footer-contact-row">
                <span className="footer-contact-label">Autor</span>
                <strong>Keneth</strong>
              </div>
              <div className="footer-contact-row">
                <span className="footer-contact-label">Universidad</span>
                <span>Universidad Interamericana de Panamá</span>
              </div>
              <div className="footer-contact-row">
                <span className="footer-contact-label">Correo</span>
                <a href={`mailto:${CONTACT_EMAIL}`} className="footer-email">
                  {CONTACT_EMAIL}
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span className="footer-copy">
            <PixelSprite name="heart" size={14} />
            <span>2026 FormaciónPro · Keneth · Universidad Interamericana de Panamá</span>
          </span>
          <span className="footer-hint" title="Prueba la secuencia con el teclado">
            <PixelSprite name="pad" size={16} />
            <span>TIP RETRO: ↑↑↓↓←→←→BA</span>
          </span>
        </div>
      </div>
    </footer>
  );
}
