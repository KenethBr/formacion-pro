import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type Workshop, type WorkshopInput, type WorkshopStatus } from '../lib/api';
import { getFreshIdToken } from '../lib/auth';

interface AdminWorkshopFormProps {
  initial?: Workshop | null;
  token: string;
  onClose: () => void;
  onSaved: () => void;
}

const CATEGORIES = ['Cloud', 'DevOps', 'Backend', 'Frontend', 'Seguridad', 'Datos', 'IA'];

function toLocalDateTimeInput(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 48 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AdminWorkshopForm({ initial, token, onClose, onSaved }: AdminWorkshopFormProps) {
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [category, setCategory] = useState(initial?.category || 'Cloud');
  const [location, setLocation] = useState(initial?.location || 'Online (Sala Virtual)');
  const [startLocal, setStartLocal] = useState(toLocalDateTimeInput(initial?.startAt));
  const [endLocal, setEndLocal] = useState(
    toLocalDateTimeInput(
      initial?.endAt || new Date(Date.now() + 50 * 60 * 60 * 1000).toISOString()
    )
  );
  const [capacity, setCapacity] = useState(String(initial?.capacity || 25));
  const [status, setStatus] = useState<WorkshopStatus>(initial?.status || 'scheduled');
  const [brochureFile, setBrochureFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    const startDate = new Date(startLocal);
    const endDate = new Date(endLocal);
    if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
      setError('Ingresa fechas de inicio y fin validas.');
      return;
    }
    if (endDate <= startDate) {
      setError('La fecha de fin debe ser posterior a la fecha de inicio.');
      return;
    }

    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1) {
      setError('La capacidad debe ser un entero mayor o igual a 1.');
      return;
    }

    const payload: WorkshopInput = {
      name: name.trim(),
      description: description.trim(),
      category: category.trim(),
      location: location.trim(),
      startAt: startDate.toISOString(),
      endAt: endDate.toISOString(),
      status,
      capacity: parsedCapacity,
    };

    setSubmitting(true);
    try {
      const freshToken = (await getFreshIdToken()) || token;
      const saved = initial
        ? await api.updateWorkshop(initial.id, payload, freshToken)
        : await api.createWorkshop(payload, freshToken);

      if (brochureFile) {
        const safeName = brochureFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
        const allowedTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp'];
        const contentType = allowedTypes.includes(brochureFile.type) ? brochureFile.type : 'application/pdf';
        const presign = await api.requestBrochureUploadUrl(saved.id, safeName, contentType, freshToken);
        const uploadRes = await fetch(presign.uploadUrl, {
          method: 'PUT',
          headers: { 'Content-Type': contentType },
          body: brochureFile,
        });
        if (!uploadRes.ok) {
          onSaved();
          throw new Error('El taller se guardo, pero fallo la subida del brochure a S3.');
        }
      }

      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else if (err instanceof Error) {
        setError(err.message);
      } else {
        setError('Error inesperado al guardar el taller.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="admin-form-title">
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="admin-form-title">{initial ? 'EDITAR TALLER' : 'NUEVO TALLER'}</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} aria-label="Cerrar">
            X
          </button>
        </div>

        {error && (
          <div className="alert alert-error">
            <span>{error}</span>
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit}>
          <div className="field">
            <label htmlFor="ws-name">Nombre del taller</label>
            <input
              id="ws-name"
              type="text"
              required
              minLength={3}
              maxLength={120}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Arquitectura Serverless con AWS CDK"
            />
          </div>

          <div className="field">
            <label htmlFor="ws-desc">Descripcion</label>
            <textarea
              id="ws-desc"
              rows={3}
              required
              minLength={10}
              maxLength={2000}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Objetivos, temario y nivel del taller..."
            />
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="ws-category">Categoria</label>
              <select id="ws-category" value={category} onChange={(e) => setCategory(e.target.value)}>
                {CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="field">
              <label htmlFor="ws-capacity">Capacidad (cupos)</label>
              <input
                id="ws-capacity"
                type="number"
                min={1}
                max={1000}
                required
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
              />
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="ws-location">Ubicacion</label>
              <input
                id="ws-location"
                type="text"
                required
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="ws-status">Estado</label>
              <select id="ws-status" value={status} onChange={(e) => setStatus(e.target.value as WorkshopStatus)}>
                <option value="scheduled">Programado (scheduled)</option>
                <option value="cancelled">Cancelado (cancelled)</option>
              </select>
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="ws-start">Inicio</label>
              <input
                id="ws-start"
                type="datetime-local"
                required
                value={startLocal}
                onChange={(e) => setStartLocal(e.target.value)}
              />
            </div>

            <div className="field">
              <label htmlFor="ws-end">Fin</label>
              <input
                id="ws-end"
                type="datetime-local"
                required
                value={endLocal}
                onChange={(e) => setEndLocal(e.target.value)}
              />
            </div>
          </div>

          <div className="field">
            <label htmlFor="ws-brochure">Brochure / evidencia (PDF o imagen opcional)</label>
            <input
              id="ws-brochure"
              type="file"
              accept="application/pdf,image/png,image/jpeg,image/webp"
              onChange={(e) => setBrochureFile(e.target.files?.[0] || null)}
            />
            <span className="field-hint">Se sube directo a S3 privado mediante URL firmada temporal.</span>
          </div>

          <div className="modal-footer">
            <button type="button" className="btn" onClick={onClose}>
              Cancelar
            </button>
            <button type="submit" className="btn btn-primary btn-pixel" disabled={submitting}>
              {submitting ? 'GUARDANDO...' : initial ? 'ACTUALIZAR' : 'CREAR TALLER'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
