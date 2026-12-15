/**
 * @file Componente raíz de la aplicación FormaciónPro.
 * Orquesta las vistas principales (catálogo público, inscripciones del estudiante y panel admin),
 * la sesión de AWS Cognito, la paginación por cursor, las preferencias de tema/efectos y los modales.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AdminWorkshopForm } from './components/AdminWorkshopForm';
import { AuthModal } from './components/AuthModal';
import { Footer } from './components/Footer';
import { HeroScene } from './components/HeroScene';
import { Navbar, type ActiveView } from './components/Navbar';
import { PixelFxLayer } from './components/PixelFxLayer';
import { PixelCalendarIcon, PixelPinIcon, PixelPlusIcon } from './components/PixelIcons';
import { PixelSprite } from './components/PixelSprite';
import { Ticker } from './components/Ticker';
import { formatDateRange, WorkshopCard } from './components/WorkshopCard';
import { WorkshopDetailModal } from './components/WorkshopDetailModal';
import { api, type UserRegistrationItem, type Workshop } from './lib/api';
import { friendlyApiError } from './lib/apiErrors';
import { getCurrentUserSession, getFreshIdToken, signOutUser, type AuthSessionUser } from './lib/auth';
import { useFinePointer, useKonami, useMouseParallax, usePrefersReducedMotion } from './lib/hooks';
import { categorySprite } from './lib/sprites';

const CATEGORIES = ['ALL', 'Cloud', 'DevOps', 'Backend', 'Frontend', 'Seguridad', 'Datos', 'IA'];

function getInitialTheme(): 'light' | 'dark' {
  const saved = window.localStorage.getItem('formacionpro-theme');
  if (saved === 'light' || saved === 'dark') return saved;
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

function getInitialFx(): boolean {
  const saved = window.localStorage.getItem('formacionpro-fx');
  if (saved === 'false') return false;
  return true;
}

/**
 * Componente raíz que administra el estado global de FormaciónPro:
 * navegación entre vistas, filtros, paginación por cursor, sesión Cognito y efectos 8-bit.
 */
export function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>(getInitialTheme);
  const [fxPref, setFxPref] = useState<boolean>(getInitialFx);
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

  const [burstTrigger, setBurstTrigger] = useState<{ x: number; y: number; id: number } | null>(null);
  const [konamiUnlocked, setKonamiUnlocked] = useState(false);

  const catalogRef = useRef<HTMLElement>(null);

  const reducedMotion = usePrefersReducedMotion();
  const finePointer = useFinePointer();
  // Los efectos interactivos solo se habilitan con mouse y sin preferencia de movimiento reducido
  const fxActive = fxPref && !reducedMotion && finePointer;

  useMouseParallax(fxActive);

  // Easter egg: al completar la secuencia Konami muestra el banner retro y dispara partículas
  useKonami(() => {
    setKonamiUnlocked(true);
    setBurstTrigger({ x: window.innerWidth / 2, y: 140, id: Date.now() });
    window.setTimeout(() => setKonamiUnlocked(false), 6000);
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    window.localStorage.setItem('formacionpro-theme', theme);
  }, [theme]);

  useEffect(() => {
    window.localStorage.setItem('formacionpro-fx', String(fxPref));
  }, [fxPref]);

  useEffect(() => {
    getCurrentUserSession().then((session) => setUser(session));
    api
      .checkHealth()
      .then(() => setApiHealth('online'))
      .catch(() => setApiHealth('offline'));
  }, []);

  // Soporta recarga inicial (reemplazo) y paginación por cursor de DynamoDB (append)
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
        setErrorMsg(friendlyApiError(err, 'No se pudieron cargar los talleres.'));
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
      // Renueva el ID token de Cognito antes de consultar rutas protegidas por JWT
      const freshToken = (await getFreshIdToken()) || user.idToken;
      const res = await api.myRegistrations(freshToken);
      setMyRegistrations(res.items);
    } catch {
      // Mantiene la interfaz receptiva si falla la consulta de inscripciones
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

  const heroStats = useMemo(() => {
    const activeList = workshops.filter((w) => w.status === 'scheduled');
    const availableSeats = activeList.reduce((acc, w) => acc + Math.max(0, w.capacity - w.registeredCount), 0);
    const categories = new Set(workshops.map((w) => w.category.toLowerCase())).size;
    return {
      workshopCount: activeList.length,
      availableSeats,
      categoryCount: Math.max(categories, 0),
    };
  }, [workshops]);

  const triggerBurst = useCallback((x: number, y: number) => {
    setBurstTrigger({ x, y, id: Date.now() + Math.random() });
  }, []);

  function handleSelectView(view: ActiveView) {
    // Limpia los filtros al entrar al panel admin para mostrar todos los talleres gestionables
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
      // Obtiene un ID token vigente en caso de que el guardado en estado haya expirado
      const freshToken = (await getFreshIdToken()) || user.idToken;
      await api.deleteWorkshop(confirmDelete.id, freshToken);
      setConfirmDelete(null);
      await loadWorkshops();
    } catch (err) {
      setErrorMsg(friendlyApiError(err, 'No se pudo eliminar el taller.'));
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="app-shell">
      <PixelFxLayer enabled={fxActive} burstTrigger={burstTrigger} />

      <Navbar
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        fxEnabled={fxPref}
        showFxToggle={finePointer && !reducedMotion}
        onToggleFx={() => setFxPref((prev) => !prev)}
        activeView={activeView}
        onSelectView={handleSelectView}
        user={user}
        onOpenAuth={() => setShowAuthModal(true)}
        onSignOut={handleSignOut}
      />

      {konamiUnlocked && (
        <div className="konami-banner" role="status">
          <PixelSprite name="chispa" size={24} />
          <span className="pixel-font">MODO RETRO +1UP DESBLOQUEADO</span>
          <PixelSprite name="sombra" size={24} />
        </div>
      )}

      <main className="main-content">
        <div className="container">
          {activeView === 'catalog' && (
            <>
              <HeroScene
                apiHealth={apiHealth}
                workshopCount={heroStats.workshopCount}
                availableSeats={heroStats.availableSeats}
                categoryCount={heroStats.categoryCount}
                isAuthenticated={Boolean(user)}
                onExplore={() => catalogRef.current?.scrollIntoView({ behavior: 'smooth' })}
                onOpenAuth={() => setShowAuthModal(true)}
                onBurst={triggerBurst}
              />

              <Ticker />
            </>
          )}

          {errorMsg && (
            <div className="alert alert-error" role="alert">
              <span>{errorMsg}</span>
              <button type="button" className="btn btn-sm" onClick={() => setErrorMsg(null)} aria-label="Cerrar error">
                X
              </button>
            </div>
          )}

          {activeView === 'catalog' && (
            <section ref={catalogRef} id="catalogo-talleres" aria-label="Catálogo de talleres">
              <div className="section-head">
                <div>
                  <h2 className="section-title">CATÁLOGO DE TALLERES</h2>
                  <p className="section-sub">Filtra por área tecnológica o busca por nombre y modalidad.</p>
                </div>
                <span className="badge">
                  <PixelSprite name="floppy" size={14} />
                  <span>{visibleWorkshops.length} RESULTADOS</span>
                </span>
              </div>

              <div className="toolbar" aria-label="Filtros de talleres">
                <div className="toolbar-row">
                  <input
                    type="search"
                    className="search-input"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Buscar por nombre, ubicación o temática..."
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

                <div className="category-strip" role="tablist" aria-label="Categorías">
                  {CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      role="tab"
                      aria-selected={category === cat}
                      className={`pill-btn ${category === cat ? 'active' : ''}`}
                      onClick={() => setCategory(cat)}
                    >
                      {cat !== 'ALL' && <PixelSprite name={categorySprite(cat)} size={13} />}
                      <span>{cat === 'ALL' ? 'TODOS' : cat.toUpperCase()}</span>
                    </button>
                  ))}
                </div>
              </div>

              {loadingWorkshops ? (
                <div className="empty-box">
                  <div className="empty-mascot">
                    <PixelSprite name="pc" size={44} />
                  </div>
                  <p style={{ margin: '0.75rem 0 0' }}>Cargando talleres desde AWS DynamoDB...</p>
                </div>
              ) : visibleWorkshops.length === 0 ? (
                <div className="empty-box">
                  <div className="empty-mascot">
                    <PixelSprite name="sombra" size={48} />
                  </div>
                  <p style={{ margin: '0.75rem 0 1rem' }}>No hay talleres disponibles con los filtros actuales.</p>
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
                    {visibleWorkshops.map((ws, idx) => (
                      <WorkshopCard
                        key={ws.id}
                        workshop={ws}
                        index={idx}
                        isRegistered={registeredIds.has(ws.id)}
                        tiltEnabled={fxActive}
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
                        {loadingMore ? 'CARGANDO...' : 'CARGAR MÁS'}
                      </button>
                    </div>
                  )}
                </>
              )}
            </section>
          )}

          {activeView === 'registrations' && (
            <section>
              <div className="admin-panel-header">
                <div className="section-title-with-sprite">
                  <PixelSprite name="chispa" size={32} />
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1rem' }}>MIS CUPOS INSCRITOS</h2>
                    <p className="section-sub">Tus talleres confirmados en FormaciónPro.</p>
                  </div>
                </div>
                <button type="button" className="btn btn-sm" onClick={loadMyRegistrations}>
                  Actualizar
                </button>
              </div>

              {loadingRegistrations ? (
                <div className="empty-box">Cargando tus inscripciones...</div>
              ) : myRegistrations.length === 0 ? (
                <div className="empty-box">
                  <div className="empty-mascot">
                    <PixelSprite name="chispa" size={48} />
                  </div>
                  <p style={{ margin: '0.75rem 0 1rem' }}>Todavía no estás inscrito en ningún taller.</p>
                  <button
                    type="button"
                    className="btn btn-primary btn-pixel"
                    onClick={() => setActiveView('catalog')}
                  >
                    EXPLORAR TALLERES
                  </button>
                </div>
              ) : (
                <div className="reg-list">
                  {myRegistrations.map((reg) => (
                    <article key={reg.workshopId} className="reg-item">
                      <div>
                        <span className="badge badge-category" style={{ marginBottom: '0.4rem' }}>
                          <PixelSprite name={categorySprite(reg.category)} size={13} />
                          <span>{reg.category}</span>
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
            </section>
          )}

          {activeView === 'admin' && user?.role === 'admin' && (
            <section>
              <div className="admin-panel-header">
                <div className="section-title-with-sprite">
                  <PixelSprite name="pc" size={34} />
                  <div>
                    <h2 style={{ margin: 0, fontSize: '1rem' }}>PANEL DE ADMINISTRACIÓN</h2>
                    <p className="section-sub">Crea, edita, sube brochures y gestiona cupos.</p>
                  </div>
                </div>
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
                <div className="empty-box">Aún no has creado talleres.</div>
              ) : (
                <div className="reg-list">
                  {workshops.map((ws) => (
                    <article key={ws.id} className="reg-item">
                      <div>
                        <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap', marginBottom: '0.4rem' }}>
                          <span className="badge badge-category">
                            <PixelSprite name={categorySprite(ws.category)} size={13} />
                            <span>{ws.category}</span>
                          </span>
                          <span
                            className={`badge ${ws.status === 'scheduled' ? 'badge-scheduled' : 'badge-cancelled'}`}
                          >
                            {ws.status === 'scheduled' ? 'ACTIVO' : 'CANCELADO'}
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
                    {loadingMore ? 'CARGANDO...' : 'CARGAR MÁS'}
                  </button>
                </div>
              )}
            </section>
          )}
        </div>
      </main>

      <Footer
        theme={theme}
        onToggleTheme={() => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'))}
        onSelectView={handleSelectView}
        onSelectCategory={setCategory}
        onOpenAuth={() => setShowAuthModal(true)}
        isAuthenticated={Boolean(user)}
      />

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
          onBurst={triggerBurst}
        />
      )}

      {showAuthModal && (
        <AuthModal
          onClose={() => setShowAuthModal(false)}
          onAuthenticated={(loggedUser) => {
            setUser(loggedUser);
            triggerBurst(window.innerWidth / 2, 180);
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
        <div
          className="modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setConfirmDelete(null);
          }}
        >
          <div className="modal-panel" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h2 id="delete-modal-title">ELIMINAR TALLER</h2>
              <button type="button" className="btn btn-sm" onClick={() => setConfirmDelete(null)} disabled={deleting}>
                X
              </button>
            </div>
            <p style={{ marginTop: 0 }}>
              ¿Confirmas que deseas eliminar permanentemente <strong>{confirmDelete.name}</strong> y sus registros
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
                {deleting ? 'ELIMINANDO...' : 'SÍ, ELIMINAR'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
