import { useEffect, useState } from 'react';
import { api, ApiError, type Workshop } from '../lib/api';
import { getFreshIdToken, type AuthSessionUser } from '../lib/auth';
import { PixelCalendarIcon, PixelCheckIcon, PixelDownloadIcon, PixelPinIcon } from './PixelIcons';
import { formatDateRange } from './WorkshopCard';

interface WorkshopDetailModalProps {
  workshop: Workshop;
  user: AuthSessionUser | null;
  isRegistered: boolean;
  onClose: () => void;
  onRequireAuth: () => void;
  onRegistered: (workshopId: string) => void;
}

export function WorkshopDetailModal({
  workshop,
  user,
  isRegistered,
  onClose,
  onRequireAuth,
  onRegistered,
}: WorkshopDetailModalProps) {
  const [detail, setDetail] = useState<Workshop>(workshop);
  const [loadingDetail, setLoadingDetail] = useState(true);
  const [registering, setRegistering] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingDetail(true);
    api
      .getWorkshop(workshop.id)
      .then((fresh) => {
        if (active) setDetail(fresh);
      })
      .catch(() => {
        // Fallback to card snapshot if detail refresh fails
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
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const isFull = detail.registeredCount >= detail.capacity;
  const isCancelled = detail.status === 'cancelled';

  async function handleRegister() {
    if (!user) {
      onRequireAuth();
      return;
    }

    setRegistering(true);
    setFeedback(null);
    try {
      const freshToken = (await getFreshIdToken()) || user.idToken;
      const res = await api.registerWorkshop(detail.id, freshToken);
      if (res.alreadyRegistered) {
        setFeedback({ type: 'success', text: 'Ya estabas inscrito en este taller (registro idempotente confirmado).' });
      } else {
        setDetail((prev) => ({ ...prev, registeredCount: prev.registeredCount + 1 }));
        setFeedback({ type: 'success', text: 'Inscripcion confirmada. Recibiras notificacion y recordatorio 24h antes.' });
      }
      onRegistered(detail.id);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'No se pudo completar la inscripcion.';
      setFeedback({ type: 'error', text: msg });
    } finally {
      setRegistering(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="workshop-modal-title">
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.5rem' }}>
              <span className="badge">{detail.category}</span>
              <span className={`badge ${isCancelled ? 'badge-cancelled' : 'badge-scheduled'}`}>
                {isCancelled ? 'CANCELADO' : 'ACTIVO'}
              </span>
            </div>
            <h2 id="workshop-modal-title">{detail.name}</h2>
          </div>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Cerrar">
            X
          </button>
        </div>

        {feedback && (
          <div className={`alert ${feedback.type === 'success' ? 'alert-success' : 'alert-error'}`}>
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
          <button type="button" className="btn" onClick={onClose}>
            Cerrar
          </button>

          {isRegistered ? (
            <button type="button" className="btn btn-primary" disabled>
              <PixelCheckIcon />
              <span>Ya estas inscrito</span>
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
