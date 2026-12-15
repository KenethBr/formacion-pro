/** Modal de detalle de taller: consulta datos frescos (incluyendo brochure S3) y gestiona la inscripción. */

import { useEffect, useState, type MouseEvent } from 'react';
import { api, type Workshop } from '../lib/api';
import { friendlyApiError } from '../lib/apiErrors';
import { getFreshIdToken, type AuthSessionUser } from '../lib/auth';
import { categorySprite } from '../lib/sprites';
import { PixelCalendarIcon, PixelCheckIcon, PixelDownloadIcon, PixelPinIcon } from './PixelIcons';
import { PixelSprite } from './PixelSprite';
import { formatDateRange } from './WorkshopCard';

/** Propiedades del modal `WorkshopDetailModal`. */
interface WorkshopDetailModalProps {
  workshop: Workshop;
  user: AuthSessionUser | null;
  isRegistered: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
  onRegistered: (workshopId: string) => void;
  onBurst?: (x: number, y: number) => void;
}

/** Muestra el detalle actualizado de un taller, enlace de brochure firmado en S3 y botón de inscripción. */
export function WorkshopDetailModal({
  workshop,
  user,
  isRegistered,
  onClose,
  onRequireAuth,
  onRegistered,
  onBurst,
}: WorkshopDetailModalProps) {
  const [detail, setDetail] = useState<Workshop>(workshop);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Reconsulta el taller por ID al abrir para obtener cupos actualizados y la Presigned URL del brochure
  useEffect(() => {
    let active = true;
    setLoadingDetail(true);
    api
      .getWorkshop(workshop.id)
      .then((fresh) => {
        if (active) setDetail(fresh);
      })
      .catch(() => {
        // Mantiene la vista previa si falla el refresco
      })
      .finally(() => {
        if (active) setLoadingDetail(false);
      });

    return () => {
      active = false;
    };
  }, [workshop.id]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !registering) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, registering]);

  const isFull = detail.registeredCount >= detail.capacity;
  const isCancelled = detail.status === 'cancelled';

  async function handleRegister(e: MouseEvent<HTMLButtonElement>) {
    if (!user) {
      onRequireAuth();
      return;
    }

    const clickX = e.clientX;
    const clickY = e.clientY;

    setRegistering(true);
    setFeedback(null);
    try {
      // Renueva el ID token de Cognito antes de confirmar el cupo
      const freshToken = (await getFreshIdToken()) || user.idToken;
      const res = await api.registerWorkshop(detail.id, freshToken);
      if (res.alreadyRegistered) {
        setFeedback({ type: 'success', text: 'Ya estabas inscrito en este taller.' });
      } else {
        setDetail((prev) => ({ ...prev, registeredCount: prev.registeredCount + 1 }));
        setFeedback({
          type: 'success',
          text: 'Inscripción confirmada. Recibirás confirmación y recordatorio 24 horas antes.',
        });
        onBurst?.(clickX, clickY);
      }
      onRegistered(detail.id);
    } catch (err) {
      setFeedback({ type: 'error', text: friendlyApiError(err, 'No se pudo completar la inscripción.') });
    } finally {
      setRegistering(false);
    }
  }

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="workshop-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !registering) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <div className="modal-title-group">
            <span className="modal-mascot" aria-hidden="true">
              <PixelSprite name={categorySprite(detail.category)} size={32} />
            </span>
            <div>
              <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.45rem' }}>
                <span className="badge">{detail.category}</span>
                <span className={`badge ${isCancelled ? 'badge-cancelled' : 'badge-scheduled'}`}>
                  {isCancelled ? 'CANCELADO' : 'ACTIVO'}
                </span>
              </div>
              <h2 id="workshop-modal-title">{detail.name}</h2>
            </div>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} disabled={registering} aria-label="Cerrar">
            X
          </button>
        </div>

        {feedback && (
          <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`} role="alert">
            <span>{feedback.text}</span>
          </div>
        )}

        <p style={{ marginTop: 0 }}>{detail.description}</p>

        <div className="card-meta" style={{ marginBottom: '1rem' }}>
          <div className="meta-row">
            <PixelCalendarIcon />
            <span>{formatDateRange(detail.startAt, detail.endAt)}</span>
          </div>
          <div className="meta-row">
            <PixelPinIcon />
            <span>{detail.location}</span>
          </div>
          <div className="meta-row">
            <strong>Cupos:</strong>
            <span>
              {detail.registeredCount} ocupados / {detail.capacity} totales
            </span>
          </div>
        </div>

        {!loadingDetail && detail.brochureUrl && (
          <div style={{ marginBottom: '1rem' }}>
            <a
              href={detail.brochureUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn-sm btn-ghost"
            >
              <PixelDownloadIcon />
              <span>Descargar brochure (S3 firmado)</span>
            </a>
          </div>
        )}

        <div className="modal-footer">
          <button type="button" className="btn" onClick={onClose} disabled={registering}>
            Cerrar
          </button>

          {isRegistered ? (
            <button type="button" className="btn btn-primary" disabled>
              <PixelCheckIcon />
              <span>Ya estás inscrito</span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-primary btn-pixel"
              onClick={handleRegister}
              disabled={registering || isFull || isCancelled}
            >
              {registering
                ? 'PROCESANDO...'
                : isCancelled
                  ? 'CANCELADO'
                  : isFull
                    ? 'SIN CUPOS'
                    : user
                      ? 'INSCRIBIRME'
                      : 'ENTRAR E INSCRIBIRME'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
