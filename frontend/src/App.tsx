import { useCallback, useEffect, useMemo, useState } from 'react';
import { AdminWorkshopForm } from './components/AdminWorkshopForm';
import { AuthModal } from './components/AuthModal';
import { Navbar, type ActiveView } from './components/Navbar';
import { PixelCalendarIcon, PixelPinIcon, PixelPlusIcon } from './components/PixelIcons';
import { formatDateRange, WorkshopCard } from './components/WorkshopCard';
import { WorkshopDetailModal } from './components/WorkshopDetailModal';
import { api, ApiError, type UserRegistrationItem, type Workshop } from './lib/api';
import { getCurrentUserSession, getFreshIdToken, signOutUser, type AuthSessionUser } from './lib/auth';

const CATEGORIES = ['ALL', 'Cloud', 'DevOps', 'Backend', 'Frontend', 'Seguridad', 'Datos', 'IA'];

function getInitialTheme(): 'light' | 'dark' {
  const saved = window.localStorage.getItem('formacionpro-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [activeView, setActiveView] = useState<ActiveView>('catalog');
  const [user, setUser] = useState<AuthSessionUser | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const [apiHealth, setApiHealth] = useState<'checking' | 'online' | 'offline'>('checking');
  const [workshops, setWorkshops] = useState<Workshop[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingWorkshops, setLoadingWorkshops] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [category, setCategory] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [search, setSearch] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [selectedWorkshop, setSelectedWorkshop] = useState<Workshop | null>(null);
  const [editingWorkshop, setEditingWorkshop] = useState<Workshop | null>(null);
  const [showAdminForm, setShowAdminForm] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<Workshop | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [myRegistrations, setMyRegistrations] = useState<UserRegistrationItem[]>([]);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('formacionpro-theme', theme);
  }, [theme]);

  useEffect(() => {
    getCurrentUserSession().then((session) => setUser(session));
    api
      .checkHealth()
      .then(() => setApiHealth('online'))
      .catch(() => setApiHealth('offline'));
  }, []);

  const loadWorkshops = useCallback(
    async (opts?: { append?: boolean; cursor?: string | null }) => {
      const append = Boolean(opts?.append);
      if (append) {
        setLoadingMore(true);
      } else {
        setLoadingWorkshops(true);
      }
      setErrorMsg(null);

      try {
        const res = await api.listWorkshops({
          limit: 9,
          cursor: opts?.cursor ?? null,
          category,
          status: statusFilter,
        });
        setWorkshops((prev) => (append ? [...prev, ...res.items] : res.items));
        setNextCursor(res.nextCursor);
      } catch (err) {
        setErrorMsg(err instanceof ApiError ? err.message : 'No se pudieron cargar los talleres.');
      } finally {
        setLoadingWorkshops(false);
        setLoadingMore(false);
      }
    },
    [category, statusFilter]
  );

  useEffect(() => {
    loadWorkshops();
  }, [loadWorkshops]);

  const loadMyRegistrations = useCallback(async () => {
    if (!user) {
      setMyRegistrations([]);
      return;
    }
    setLoadingRegistrations(true);
    try {
      const freshToken = (await getFreshIdToken()) || user.idToken;
      const res = await api.myRegistrations(freshToken);
      setMyRegistrations(res.items);
    } catch {
      // Keep UI responsive even if registrations fetch fails temporarily
    } finally {
      setLoadingRegistrations(false);
    }
  }, [user]);

  useEffect(() => {
    loadMyRegistrations();
  }, [loadMyRegistrations]);

  const registeredIds = useMemo(
    () => new Set(myRegistrations.map((r) => r.workshopId)),
    [myRegistrations]
  );

  const visibleWorkshops = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return workshops;
    return workshops.filter(
      (w) =>
        w.name.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q) ||
        w.location.toLowerCase().includes(q) ||
        w.category.toLowerCase().includes(q)
    );
  }, [workshops, search]);

  function handleSelectView(view: ActiveView) {
    if (view === 'admin') {
      setCategory('ALL');
      setStatusFilter('ALL');
    }
    setActiveView(view);
  }

  function handleSignOut() {
    signOutUser();
    setUser(null);
    setMyRegistrations([]);
    setActiveView('catalog');
  }

  async function handleConfirmDelete() {
    if (!confirmDelete || !user) return;
    setDeleting(true);
    setErrorMsg(null);
    try {
      const freshToken = (await getFreshIdToken()) || user.idToken;
      await api.deleteWorkshop(confirmDelete.id, freshToken);
      setConfirmDelete(null);
      await loadWorkshops();
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : 'No se pudo eliminar el taller.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app-shell">
      <Navbar
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        activeView={activeView}
        onSelectView={handleSelectView}
        user={user}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={handleSignOut}
      />

      <main className="main-content">
        <div className="container">
          <section className="hero">
            <div className="hero-top">
              <div>
                <h1>FORMACIONPRO // TALLERES</h1>
                <p>
                  Plataforma serverless de talleres de formacion profesional sobre AWS (CloudFront + API Gateway +
                  Lambda + DynamoDB + Cognito + EventBridge).
                </p>
              </div>
              <span className="status-pill" aria-live="polite">
                <span className={`status-dot ${apiHealth}`} />
                <span>
                  API: {apiHealth === 'online' ? 'ONLINE' : apiHealth === 'offline' ? 'OFFLINE' : 'VERIFICANDO'}
                </span>
              </span>
            </div>
          </section>

          {errorMsg && (
            <div className="alert alert-error">
              <span>{errorMsg}</span>
              <button type="button" className="btn btn-sm" onClick={() => setErrorMsg(null)}>
                X
              </button>
            </div>
          )}

          {activeView === 'catalog' && (
            <>
              <section className="toolbar" aria-label="Filtros de talleres">
                <div className="toolbar-row">
                  <input
                    type="search"
                    className="search-input"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nombre, ubicacion o tematica..."
                    aria-label="Buscar talleres"
                  />
                  <select
                    className="btn btn-sm"
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    aria-label="Filtrar por estado"
                  >
                    <option value="ALL">Estado: Todos</option>
                    <option value="scheduled">Solo activos</option>
                    <option value="cancelled">Solo cancelados</option>
                  </select>
                </div>

                <div className="category-strip" role="tablist" aria-label="Categorias">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className={`pill-btn ${category === cat ? 'active' : ''}`}
                      onClick={() => setCategory(cat)}
                    >
                      {cat === 'ALL' ? 'TODOS' : cat.toUpperCase()}
                    </button>
                  ))}
                </div>
              </section>

              {loadingWorkshops ? (
                <div className="empty-box">Cargando talleres desde DynamoDB...</div>
              ) : visibleWorkshops.length === 0 ? (
                <div className="empty-box">
                  <p style={{ marginTop: 0 }}>No hay talleres disponibles con los filtros actuales.</p>
                  {user?.role === 'admin' && (
                    <button
                      type="button"
                      className="btn btn-primary btn-pixel"
                      onClick={() => {
                        setEditingWorkshop(null);
                        setShowAdminForm(true);
                      }}
                    >
                      <PixelPlusIcon />
                      <span>CREAR PRIMER TALLER</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <div className="workshop-grid">
                    {visibleWorkshops.map((ws) => (
                      <WorkshopCard
                        key={ws.id}
                        workshop={ws}
                        isRegistered={registeredIds.has(ws.id)}
                        onSelect={setSelectedWorkshop}
                      />
                    ))}
                  </div>

                  {nextCursor && (
                    <div className="load-more-wrap">
                      <button
                        type="button"
                        className="btn btn-pixel"
                        disabled={loadingMore}
                        onClick={() => loadWorkshops({ append: true, cursor: nextCursor })}
                      >
                        {loadingMore ? 'CARGANDO...' : 'CARGAR MAS'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}

          {activeView === 'registrations' && (
            <section>
              <div className="admin-panel-header">
                <h2 style={{ margin: 0, fontSize: '1rem' }}>MIS CUPOS INSCRITOS</h2>
                <button type="button" className="btn btn-sm" onClick={loadMyRegistrations}>
                  Actualizar
                </button>
              </div>

              {loadingRegistrations ? (
                <div className="empty-box">Cargando tus inscripciones...</div>
              ) : myRegistrations.length === 0 ? (
                <div className="empty-box">
                  <p style={{ marginTop: 0 }}>Todavia no estas inscrito en ningun taller.</p>
                  <button type="button" className="btn btn-primary btn-pixel" onClick={() => setActiveView('catalog')}>
                    EXPLORAR TALLERES
                  </button>
                </div>
              ) : (
                <div className="reg-list">
                  {myRegistrations.map((reg) => (
                    <article key={reg.workshopId} className="reg-item">
                      <div>
                        <span className="badge" style={{ marginBottom: '0.4rem' }}>
                          {reg.category}
                        </span>
                        <h3 style={{ margin: '0.35rem 0', fontSize: '0.85rem' }}>{reg.workshopName}</h3>
                        <div className="meta-row">
                          <PixelCalendarIcon />
                          <span>{formatDateRange(reg.startAt, reg.endAt)}</span>
                        </div>
                        <div className="meta-row" style={{ marginTop: '0.25rem' }}>
                          <PixelPinIcon />
                          <span>{reg.location}</span>
                        </div>
                      </div>
                      <span className="badge badge-scheduled">CONFIRMADO</span>
                    </article>
                  ))}
                </div>
              )}

              {nextCursor && (
                <div className="load-more-wrap">
                  <button
                    type="button"
                    className="btn btn-pixel"
                    disabled={loadingMore}
                    onClick={() => loadWorkshops({ append: true, cursor: nextCursor })}
                  >
                    {loadingMore ? 'CARGANDO...' : 'CARGAR MAS'}
                  </button>
                </div>
              )}
            </section>
          )}

          {activeView === 'admin' && user?.role === 'admin' && (
            <section>
              <div className="admin-panel-header">
                <h2 style={{ margin: 0, fontSize: '1rem' }}>PANEL DE ADMINISTRACION</h2>
                <button
                  type="button"
                  className="btn btn-primary btn-pixel"
                  onClick={() => {
                    setEditingWorkshop(null);
                    setShowAdminForm(true);
                  }}
                >
                  <PixelPlusIcon />
                  <span>NUEVO TALLER</span>
                </button>
              </div>

              {workshops.length === 0 ? (
                <div className="empty-box">Aun no has creado talleres.</div>
              ) : (
                <div className="reg-list">
                  {workshops.map((ws) => (
                    <article key={ws.id} className="reg-item">
                      <div>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                          <span className="badge">{ws.category}</span>
                          <span className={`badge ${ws.status === 'scheduled' ? 'badge-scheduled' : 'badge-cancelled'}`}>
                            {ws.status.toUpperCase()}
                          </span>
                          <span className="badge">
                            {ws.registeredCount}/{ws.capacity} CUPOS
                          </span>
                        </div>
                        <h3 style={{ margin: '0.35rem 0', fontSize: '0.82rem' }}>{ws.name}</h3>
                        <div className="meta-row">
                          <PixelCalendarIcon />
                          <span>{formatDateRange(ws.startAt, ws.endAt)}</span>
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() => {
                            setEditingWorkshop(ws);
                            setShowAdminForm(true);
                          }}
                        >
                          Editar
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-danger"
                          onClick={() => setConfirmDelete(ws)}
                        >
                          Eliminar
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              )}

              {nextCursor && (
                <div className="load-more-wrap">
                  <button
                    type="button"
                    className="btn btn-pixel"
                    disabled={loadingMore}
                    onClick={() => loadWorkshops({ append: true, cursor: nextCursor })}
                  >
                    {loadingMore ? 'CARGANDO...' : 'CARGAR MAS'}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      <footer className="footer">
        <div className="container footer-inner">
          <span>FORMACIONPRO // AWS SERVERLESS ARCHITECTURE</span>
          <span>MODO: {theme.toUpperCase()} | RESPONSIVE 8-BIT UI</span>
        </div>
      </footer>

      {selectedWorkshop && (
        <WorkshopDetailModal
          workshop={selectedWorkshop}
          user={user}
          isRegistered={registeredIds.has(selectedWorkshop.id)}
          onClose={() => setSelectedWorkshop(null)}
          onRequireAuth={() => {
            setSelectedWorkshop(null);
            setShowAuthModal(true);
          }}
          onRegistered={() => {
            loadWorkshops();
            loadMyRegistrations();
          }}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onAuthenticated={(loggedUser) => {
            setUser(loggedUser);
          }}
        />
      )}

      {showAdminForm && user?.role === 'admin' && (
        <AdminWorkshopForm
          initial={editingWorkshop}
          token={user.idToken}
          onClose={() => {
            setShowAdminForm(false);
            setEditingWorkshop(null);
          }}
          onSaved={() => {
            loadWorkshops();
          }}
        />
      )}

      {confirmDelete && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="delete-modal-title">
          <div className="modal-panel" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2 id="delete-modal-title">ELIMINAR TALLER</h2>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(null)}>
                X
              </button>
            </div>
            <p style={{ marginTop: 0 }}>
              Confirmas que deseas eliminar permanentemente <strong>{confirmDelete.name}</strong> y sus registros
              asociados?
            </p>
            <div className="modal-footer">
              <button type="button" className="btn" onClick={() => setConfirmDelete(null)} disabled={deleting}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-danger btn-pixel"
                onClick={handleConfirmDelete}
                disabled={deleting}
              >
                {deleting ? 'ELIMINANDO...' : 'SI, ELIMINAR'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
