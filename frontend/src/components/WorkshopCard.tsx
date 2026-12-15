/** Tarjeta de taller del catálogo con indicador de cupos en bloques 8-bit e inclinación 3D opcional. */

import type { Workshop } from '../lib/api';
import { useTilt } from '../lib/hooks';
import { categorySprite } from '../lib/sprites';
import { PixelCalendarIcon, PixelCheckIcon, PixelPinIcon } from './PixelIcons';
import { PixelSprite } from './PixelSprite';

/** Propiedades de la tarjeta `WorkshopCard`. */
interface WorkshopCardProps {
  workshop: Workshop;
  index: number;
  isRegistered: boolean;
  tiltEnabled: boolean;
  onSelect: (workshop: Workshop) => void;
}

/** Formatea un rango de fechas ISO a texto legible en español (`DD mes AAAA | HH:mm - HH:mm`). */
export function formatDateRange(startIso: string, endIso: string): string {
  try {
    const start = new Date(startIso);
    const end = new Date(endIso);
    const datePart = start.toLocaleDateString('es-ES', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
    const startTime = start.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const endTime = end.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    return `${datePart} | ${startTime} - ${endTime}`;
  } catch {
    return startIso;
  }
}

/** Tarjeta interactiva que resume categoría, estado, fechas, ocupación y acceso al detalle del taller. */
export function WorkshopCard({ workshop, index, isRegistered, tiltEnabled, onSelect }: WorkshopCardProps) {
  const tilt = useTilt(tiltEnabled);

  // Calcula la ocupación en porcentaje y la mapea a 10 bloques discretos para la barra retro
  const ratio =
    workshop.capacity > 0 ? Math.min(100, Math.round((workshop.registeredCount / workshop.capacity) * 100)) : 100;
  const filledBlocks = Math.round((ratio / 100) * 10);
  const isFull = workshop.registeredCount >= workshop.capacity;
  const sprite = categorySprite(workshop.category);

  return (
    <article
      className="card card-interactive"
      style={{ animationDelay: `${Math.min(index, 5) * 55}ms` }}
      onPointerMove={tilt.onPointerMove}
      onPointerLeave={tilt.onPointerLeave}
    >
      <div className="card-glow" aria-hidden="true" />

      <div className="card-badges">
        <span className="badge badge-category">
          <PixelSprite name={sprite} size={14} />
          <span>{workshop.category}</span>
        </span>
        <div className="card-status-group">
          {isRegistered && (
            <span className="badge badge-registered">
              <PixelCheckIcon size={11} />
              <span>INSCRITO</span>
            </span>
          )}
          <span className={`badge ${workshop.status === 'scheduled' ? 'badge-scheduled' : 'badge-cancelled'}`}>
            {workshop.status === 'scheduled' ? 'ACTIVO' : 'CANCELADO'}
          </span>
        </div>
      </div>

      <h3 className="card-title">{workshop.name}</h3>
      <p className="card-desc">{workshop.description}</p>

      <div className="card-meta">
        <div className="meta-row">
          <PixelCalendarIcon />
          <span>{formatDateRange(workshop.startAt, workshop.endAt)}</span>
        </div>
        <div className="meta-row">
          <PixelPinIcon />
          <span>{workshop.location}</span>
        </div>
      </div>

      <div className="capacity-wrap">
        <div className="capacity-label">
          <span>CUPOS</span>
          <span>
            {workshop.registeredCount} / {workshop.capacity}
          </span>
        </div>
        <div
          className="pixel-blocks-bar"
          role="progressbar"
          aria-valuenow={workshop.registeredCount}
          aria-valuemin={0}
          aria-valuemax={workshop.capacity}
          aria-label={`Cupos ocupados ${workshop.registeredCount} de ${workshop.capacity}`}
        >
          {Array.from({ length: 10 }, (_, idx) => (
            <span
              key={idx}
              className={`pixel-block ${idx < filledBlocks ? (isFull ? 'full' : 'filled') : ''}`}
            />
          ))}
        </div>
      </div>

      <div className="card-actions">
        <button type="button" className="btn btn-primary btn-pixel" onClick={() => onSelect(workshop)}>
          VER DETALLE
        </button>
      </div>
    </article>
  );
}
