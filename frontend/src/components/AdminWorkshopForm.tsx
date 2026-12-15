/**
 * @file Modal de creación y edición de talleres para usuarios con rol `admin`.
 * Valida los campos localmente y contra RFC 7807 del backend, y sube el brochure opcional
 * directamente a Amazon S3 mediante una Presigned URL temporal.
 */

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type Workshop, type WorkshopInput, type WorkshopStatus } from '../lib/api';
import { friendlyApiError, translateFieldErrors } from '../lib/apiErrors';
import { getFreshIdToken } from '../lib/auth';

/** Propiedades del formulario modal de administración de talleres. */
interface AdminWorkshopFormProps {
  initial?: Workshop | null;
  token: string;
  onClose: () => void;
  onSaved: () => void;
}

const CATEGORIES = ['Cloud', 'DevOps', 'Backend', 'Frontend', 'Seguridad', 'Datos', 'IA'];

// Convierte una fecha ISO a formato `YYYY-MM-DDTHH:mm` en hora local para `<input type="datetime-local">`
function toLocalDateTimeInput(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 48 * 60 * 60 * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Formulario modal para crear o actualizar un taller y adjuntar su brochure en S3.
 */
export function AdminWorkshopForm({ initial, token, onClose, onSaved }: AdminWorkshopFormProps) {
  const [name, setName] = useState(initial?.name || '');
  const [description, setDescription] = useState(initial?.description || '');
  const [category, setCategory] = useState(initial?.category || 'Cloud');
  const [location, setLocation] = useState(initial?.location || 'Online (Sala Virtual)');
  const [startLocal, setStartLocal] = useState(toLocalDateTimeInput(initial?.startAt));
  const [endLocal, setEndLocal] = useState(
    toLocalDateTimeInput(initial?.endAt || new Date(Date.now() + 50 * 60 * 60 * 1000).toISOString())
  );
  const [capacity, setCapacity] = useState(String(initial?.capacity || 25));
  const [status, setStatus] = useState<WorkshopStatus>(initial?.status || 'scheduled');
  const [brochureFile, setBrochureFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, submitting]);

  function clearField(field: string) {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const localErrors: Record<string, string> = {};

    if (name.trim().length < 3) localErrors.name = 'El nombre debe tener al menos 3 caracteres.';
    if (description.trim().length < 10) localErrors.description = 'La descripción debe tener al menos 10 caracteres.';
    if (location.trim().length < 2) localErrors.location = 'Indica la ubicación del taller.';

    const startDate = new Date(startLocal);
    const endDate = new Date(endLocal);
    if (Number.isNaN(startDate.getTime())) localErrors.startAt = 'Ingresa una fecha de inicio válida.';
    if (Number.isNaN(endDate.getTime())) {
      localErrors.endAt = 'Ingresa una fecha de fin válida.';
    } else if (!Number.isNaN(startDate.getTime()) && endDate <= startDate) {
      localErrors.endAt = 'La fecha de fin debe ser posterior a la fecha de inicio.';
    }

    const parsedCapacity = Number(capacity);
    if (!Number.isInteger(parsedCapacity) || parsedCapacity < 1 || parsedCapacity > 1000) {
      localErrors.capacity = 'La capacidad debe ser un número entero entre 1 y 1000.';
    }

    if (Object.keys(localErrors).length > 0) {
      setFieldErrors(localErrors);
      setError('Revisa los campos marcados en rojo.');
      return;
    }

    setFieldErrors({});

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
      // Refresca el ID token de Cognito antes de ejecutar operaciones administrativas
      const freshToken = (await getFreshIdToken()) || token;
      const saved = initial
        ? await api.updateWorkshop(initial.id, payload, freshToken)
        : await api.createWorkshop(payload, freshToken);

      // Si se adjuntó archivo, solicita Presigned URL y realiza PUT binario directo al bucket privado S3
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
          // El taller ya quedó persistido en DynamoDB; refresca la lista antes de informar el fallo en S3
          onSaved();
          throw new Error('El taller se guardó, pero falló la subida del brochure a S3.');
        }
      }

      onSaved();
      onClose();
    } catch (err) {
      if (err instanceof ApiError) {
        const mapped = translateFieldErrors(err.errors);
        if (Object.keys(mapped).length > 0) setFieldErrors(mapped);
        setError(friendlyApiError(err, 'No se pudo guardar el taller.'));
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
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-form-title"
      onClick={(e) => {
        if (e.target === e.currentTarget && !submitting) onClose();
      }}
    >
      <div className="modal-panel">
        <div className="modal-header">
          <h2 id="admin-form-title">{initial ? 'EDITAR TALLER' : 'NUEVO TALLER'}</h2>
          <button type="button" className="btn btn-sm" onClick={onClose} disabled={submitting} aria-label="Cerrar">
            X
          </button>
        </div>

        {error && (
          <div className="alert alert-error" role="alert">
            <span>{error}</span>
          </div>
        )}

        <form className="form-grid" onSubmit={handleSubmit} noValidate>
          <div className="field">
            <label htmlFor="ws-name">Nombre del taller</label>
            <input
              id="ws-name"
              type="text"
              maxLength={120}
              className={fieldErrors.name ? 'is-invalid' : undefined}
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                clearField('name');
              }}
              placeholder="Ej. Arquitectura Serverless con AWS CDK"
            />
            {fieldErrors.name && <span className="field-error">{fieldErrors.name}</span>}
          </div>

          <div className="field">
            <label htmlFor="ws-desc">Descripción</label>
            <textarea
              id="ws-desc"
              rows={3}
              maxLength={2000}
              className={fieldErrors.description ? 'is-invalid' : undefined}
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                clearField('description');
              }}
              placeholder="Objetivos, temario y nivel del taller..."
            />
            {fieldErrors.description && <span className="field-error">{fieldErrors.description}</span>}
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="ws-category">Categoría</label>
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
                className={fieldErrors.capacity ? 'is-invalid' : undefined}
                value={capacity}
                onChange={(e) => {
                  setCapacity(e.target.value);
                  clearField('capacity');
                }}
              />
              {fieldErrors.capacity && <span className="field-error">{fieldErrors.capacity}</span>}
            </div>
          </div>

          <div className="form-row-2">
            <div className="field">
              <label htmlFor="ws-location">Ubicación</label>
              <input
                id="ws-location"
                type="text"
                className={fieldErrors.location ? 'is-invalid' : undefined}
                value={location}
                onChange={(e) => {
                  setLocation(e.target.value);
                  clearField('location');
                }}
              />
              {fieldErrors.location && <span className="field-error">{fieldErrors.location}</span>}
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
                className={fieldErrors.startAt ? 'is-invalid' : undefined}
                value={startLocal}
                onChange={(e) => {
                  setStartLocal(e.target.value);
                  clearField('startAt');
                }}
              />
              {fieldErrors.startAt && <span className="field-error">{fieldErrors.startAt}</span>}
            </div>

            <div className="field">
              <label htmlFor="ws-end">Fin</label>
              <input
                id="ws-end"
                type="datetime-local"
                className={fieldErrors.endAt ? 'is-invalid' : undefined}
                value={endLocal}
                onChange={(e) => {
                  setEndLocal(e.target.value);
                  clearField('endAt');
                }}
              />
              {fieldErrors.endAt && <span className="field-error">{fieldErrors.endAt}</span>}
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
            <button type="button" className="btn" onClick={onClose} disabled={submitting}>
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
