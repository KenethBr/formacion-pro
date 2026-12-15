/**
 * @file Escena hero principal con estética 8-bit interactiva.
 * Muestra el estado en vivo de la API, subtítulo tipo máquina de escribir, métricas animadas
 * del catálogo y personajes pixel-art clicables con mensajes rotativos.
 */

import { useState, type MouseEvent } from 'react';
import { useCountUp, usePrefersReducedMotion, useTypewriter } from '../lib/hooks';
import { PixelSprite } from './PixelSprite';

/** Propiedades de la sección hero `HeroScene`. */
interface HeroSceneProps {
  apiHealth: 'checking' | 'online' | 'offline';
  workshopCount: number;
  availableSeats: number;
  categoryCount: number;
  isAuthenticated: boolean;
  onExplore: () => void;
  onOpenAuth: () => void;
  onBurst?: (x: number, y: number) => void;
}

const PHRASES = [
  'Talleres prácticos de Cloud, DevOps, Seguridad y Desarrollo.',
  'Inscripción en un clic con cupos actualizados al instante.',
  'Arquitectura 100% Serverless sobre AWS en Capa Gratuita.',
] as const;

const MASCOT_TIPS = {
  chispa: [
    '¡Chispa lista! Haz clic en cualquier taller para reservar tu cupo.',
    'Tip: puedes cambiar entre modo claro y oscuro arriba.',
    '¡Energía al 100%! Todos los talleres incluyen cupos en tiempo real.',
  ],
  sombra: [
    '¡Buuu! No olvides confirmar tu correo de 6 dígitos al registrarte.',
    'Sombra vigila tus inscripciones en la pestaña "Mis cupos".',
    'Secreto 8-bit: prueba el código Konami con el teclado.',
  ],
  pc: [
    '> AWS Lambda + DynamoDB + Cognito operando al 100%.',
    '> API Gateway + CloudFront con HTTPS y cabeceras seguras.',
    '> Sistema FormaciónPro listo para tus talleres.',
  ],
} as const;

type MascotKey = keyof typeof MASCOT_TIPS;

/**
 * Cabecera principal del catálogo con estado de salud de la API, estadísticas con `useCountUp`
 * y escenario arcade interactivo respetuoso de `prefers-reduced-motion`.
 */
export function HeroScene({
  apiHealth,
  workshopCount,
  availableSeats,
  categoryCount,
  isAuthenticated,
  onExplore,
  onOpenAuth,
  onBurst,
}: HeroSceneProps) {
  const reducedMotion = usePrefersReducedMotion();
  // Desactiva la animación de máquina de escribir cuando el usuario prefiere movimiento reducido
  const typedSubtitle = useTypewriter(PHRASES, !reducedMotion);

  const animWorkshops = useCountUp(workshopCount);
  const animSeats = useCountUp(availableSeats);
  const animCategories = useCountUp(categoryCount);

  const [activeTip, setActiveTip] = useState<{ who: MascotKey; text: string } | null>(null);
  const [bouncing, setBouncing] = useState<MascotKey | null>(null);
  const [tipIndex, setTipIndex] = useState<Record<MascotKey, number>>({ chispa: 0, sombra: 0, pc: 0 });

  function handleMascotClick(who: MascotKey, e: MouseEvent<HTMLButtonElement>) {
    const idx = tipIndex[who];
    const list = MASCOT_TIPS[who];
    setActiveTip({ who, text: list[idx % list.length] });
    setTipIndex((prev) => ({ ...prev, [who]: prev[who] + 1 }));
    setBouncing(who);
    window.setTimeout(() => setBouncing((cur) => (cur === who ? null : cur)), 460);
    onBurst?.(e.clientX, e.clientY);
  }

  return (
    <section className="hero-stage" aria-label="Bienvenida a FormacionPro">
      <div className="hero-grid">
        <div className="hero-copy">
          <div className="hero-eyebrow-row">
            <span className="hero-eyebrow">
              <PixelSprite name="coin" size={14} />
              <span>UIP PANAMÁ // TALLERES CLOUD</span>
            </span>
            <span className="status-pill" aria-live="polite">
              <span className={`status-dot ${apiHealth}`} />
              <span>
                API: {apiHealth === 'online' ? 'ONLINE' : apiHealth === 'offline' ? 'OFFLINE' : 'VERIFICANDO'}
              </span>
            </span>
          </div>

          <h1 className="hero-title">
            FORMACIÓNPRO
            <span className="hero-title-accent"> // WORKSHOPS</span>
          </h1>

          <p className="hero-typed" aria-live="polite">
            <span>{typedSubtitle}</span>
            {!reducedMotion && <span className="typed-cursor" aria-hidden="true">_</span>}
          </p>

          <div className="hero-cta-row">
            <button type="button" className="btn btn-primary btn-pixel" onClick={onExplore}>
              EXPLORAR TALLERES
            </button>
            {!isAuthenticated && (
              <button type="button" className="btn btn-pixel" onClick={onOpenAuth}>
                CREAR CUENTA
              </button>
            )}
          </div>

          <div className="hero-stats" aria-label="Resumen de la plataforma">
            <div className="stat-box">
              <span className="stat-value pixel-font">{animWorkshops}</span>
              <span className="stat-label">Talleres activos</span>
            </div>
            <div className="stat-box">
              <span className="stat-value pixel-font">{animSeats}</span>
              <span className="stat-label">Cupos libres</span>
            </div>
            <div className="stat-box">
              <span className="stat-value pixel-font">{animCategories}</span>
              <span className="stat-label">Áreas tech</span>
            </div>
          </div>
        </div>

        <div className="hero-arcade" aria-label="Escena interactiva 8-bit">
          <div className="arcade-backdrop" aria-hidden="true">
            <span className="arcade-cloud cloud-a">
              <PixelSprite name="cloud" size={56} />
            </span>
            <span className="arcade-cloud cloud-b">
              <PixelSprite name="cloud" size={44} />
            </span>
            <span className="arcade-star star-a">
              <PixelSprite name="star" size={18} />
            </span>
            <span className="arcade-star star-b">
              <PixelSprite name="bolt" size={18} />
            </span>
            <span className="arcade-star star-c">
              <PixelSprite name="star" size={14} />
            </span>
          </div>

          <div className="arcade-bubble" role="status" aria-live="polite">
            {activeTip
              ? activeTip.text
              : 'Haz clic en Chispa, el PC o Sombra para interactuar.'}
          </div>

          <div className="arcade-characters">
            <button
              type="button"
              className={`sprite-actor actor-chispa ${bouncing === 'chispa' ? 'is-bouncing' : ''}`}
              onClick={(e) => handleMascotClick('chispa', e)}
              title="Interactuar con Chispa"
              aria-label="Interactuar con mascota Chispa"
            >
              <PixelSprite name="chispa" size={76} />
              <span className="actor-tag">CHISPA</span>
            </button>

            <button
              type="button"
              className={`sprite-actor actor-pc ${bouncing === 'pc' ? 'is-bouncing' : ''}`}
              onClick={(e) => handleMascotClick('pc', e)}
              title="Inspeccionar terminal retro"
              aria-label="Interactuar con computador retro"
            >
              <PixelSprite name="pc" size={92} />
              <span className="actor-tag">SERVERLESS PC</span>
            </button>

            <button
              type="button"
              className={`sprite-actor actor-sombra ${bouncing === 'sombra' ? 'is-bouncing' : ''}`}
              onClick={(e) => handleMascotClick('sombra', e)}
              title="Interactuar con Sombra"
              aria-label="Interactuar con mascota Sombra"
            >
              <PixelSprite name="sombra" size={76} />
              <span className="actor-tag">SOMBRA</span>
            </button>
          </div>

          <div className="arcade-floor" aria-hidden="true" />
        </div>
      </div>
    </section>
  );
}
