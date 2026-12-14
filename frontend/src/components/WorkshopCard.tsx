import type { Workshop } from '../lib/api';
import { PixelCalendarIcon, PixelCheckIcon, PixelPinIcon } from './PixelIcons';

interface WorkshopCardProps {
  workshop: Workshop;
  isRegistered: boolean;
  onSelect: (workshop: Workshop) => void;
}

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

export function WorkshopCard({ workshop, isRegistered, onSelect }: WorkshopCardProps) {
  const ratio = workshop.capacity > 0 ? Math.min(100, Math.round((workshop.registeredCount / workshop.capacity) * 100)) : 100;
  const isFull = workshop.registeredCount >= workshop.capacity;

  return (
    <article className="card">
      <div className="card-badges">
        <span className="badge">{workshop.category}</span>
        <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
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
        <div className="pixel-bar" aria-label={`Cupos ocupados ${workshop.registeredCount} de ${workshop.capacity}`}>
          <div className={`pixel-bar-fill ${isFull ? 'full' : ''}`} style={{ width: `${ratio}%` }} />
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
