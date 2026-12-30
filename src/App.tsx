import {
  Activity, Atom, CalendarDays, ChartColumn, Compass, Database, Ellipsis, LayoutGrid, Repeat, Rocket, Settings as SettingsIcon, type LucideIcon,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Link, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Button, Modal } from './components/ui';
import { ActivityPage } from './pages/ActivityPage';
import { AppsPage } from './pages/AppsPage';
import { BackupsPage } from './pages/BackupsPage';
import { CalendarPage } from './pages/CalendarPage';
import { DashboardPage } from './pages/DashboardPage';
import { MissionsPage } from './pages/MissionsPage';
import { SettingsPage } from './pages/SettingsPage';
import { patchSettings } from './db/core';
import { useFeedback } from './state/Feedback';
import { useHub } from './state/HubProvider';

const StatsPage = lazy(() => import('./pages/StatsPage'));

const NAV: { to: string; label: string; icon: LucideIcon }[] = [
  { to: '/', label: 'Centro', icon: Compass },
  { to: '/misiones', label: 'Misiones', icon: Rocket },
  { to: '/calendario', label: 'Calendario', icon: CalendarDays },
  { to: '/actividad', label: 'Actividad', icon: Activity },
  { to: '/estadisticas', label: 'Estadísticas', icon: ChartColumn },
  { to: '/respaldos', label: 'Respaldos', icon: Database },
  { to: '/aplicaciones', label: 'Aplicaciones', icon: LayoutGrid },
  { to: '/configuracion', label: 'Configuración', icon: SettingsIcon },
];

function ConsoleSwitch() {
  const { theme } = useHub();
  const { run } = useFeedback();
  const light = theme === 'light';
  return (
    <button type="button" className="switch" onClick={() => void run(() => patchSettings({ theme: light ? 'dark' : 'light' }))}>
      <Repeat size={16} aria-hidden />
      <span>{light ? 'Primer Radiante' : 'Multivac'}</span>
      <span className="sr-only">: cambiar de consola</span>
    </button>
  );
}

function Navigation() {
  const { pathname } = useLocation();
  const [more, setMore] = useState(false);
  useEffect(() => setMore(false), [pathname]);
  const inMore = NAV.slice(4).some((n) => n.to === pathname);
  const sideLink = ({ isActive }: { isActive: boolean }) =>
    `flex min-h-10 items-center gap-3 rounded-sm border px-3 ${isActive ? 'border-line bg-raised font-bold text-brass' : 'border-transparent text-ink/85 hover:text-brass'}`;
  const tab = (active: boolean) => `flex min-h-14 flex-col items-center justify-center gap-0.5 text-[0.8rem] ${active ? 'font-bold text-brass' : 'text-muted'}`;
  return (
    <>
      <aside className="side">
        <Link to="/" className="brand"><img src="./icon.svg" alt="" /><Atom size={24} strokeWidth={1.5} aria-hidden />Personal Hub</Link>
        <nav aria-label="Secciones">
          {NAV.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}><Icon size={18} aria-hidden />{label}</NavLink>
          ))}
        </nav>
        <ConsoleSwitch />
      </aside>
      <nav aria-label="Secciones" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] lg:hidden">
        {NAV.slice(0, 4).map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => tab(isActive)}><Icon size={20} aria-hidden />{label}</NavLink>
        ))}
        <button type="button" className={tab(inMore)} aria-haspopup="dialog" onClick={() => setMore(true)}><Ellipsis size={20} aria-hidden />Más</button>
      </nav>
      {more && (
        <Modal title="Más secciones" onClose={() => setMore(false)}>
          <nav aria-label="Más secciones" className="flex flex-col gap-1">
            {NAV.slice(4).map(({ to, label, icon: Icon }) => (
              <NavLink key={to} to={to} className={sideLink}><Icon size={19} aria-hidden />{label}</NavLink>
            ))}
          </nav>
          <div className="mt-4 border-t border-line pt-4 [&_.switch]:flex [&_.switch]:min-h-11 [&_.switch]:items-center [&_.switch]:gap-3 [&_.switch]:px-3"><ConsoleSwitch /></div>
        </Modal>
      )}
    </>
  );
}

function UpdateNotice() {
  const { needRefresh: [ready, setReady], updateServiceWorker } = useRegisterSW();
  if (!ready) return null;
  return (
    <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-sm border border-brass bg-surface px-4 py-2.5">
      <span>Hay una versión nueva del hub.</span>
      <span className="flex gap-2">
        <Button variant="ghost" onClick={() => setReady(false)}>Después</Button>
        <Button variant="primary" onClick={() => void updateServiceWorker(true)}>Actualizar</Button>
      </span>
    </div>
  );
}

export function App() {
  const { pathname } = useLocation();
  useEffect(() => {
    // Con llaves: en navegadores nuevos scrollTo devuelve una promesa, y React la tomaría como función de limpieza.
    window.scrollTo(0, 0);
  }, [pathname]);
  return (
    <div className="shell">
      <Navigation />
      <main className="mx-auto w-full max-w-[88rem] min-w-0 flex-1 px-4 pt-6 pb-28 sm:px-7 lg:pb-12">
        <UpdateNotice />
        <ErrorBoundary resetKey={pathname}>
        <Suspense fallback={<p role="status" className="py-20 text-center text-muted">Cargando…</p>}>
          <Routes>
            <Route path="/" element={<DashboardPage />} />
            <Route path="/misiones" element={<MissionsPage />} />
            <Route path="/calendario" element={<CalendarPage />} />
            <Route path="/actividad" element={<ActivityPage />} />
            <Route path="/estadisticas" element={<StatsPage />} />
            <Route path="/respaldos" element={<BackupsPage />} />
            <Route path="/aplicaciones" element={<AppsPage />} />
            <Route path="/configuracion" element={<SettingsPage />} />
            <Route path="*" element={<DashboardPage />} />
          </Routes>
        </Suspense>
        </ErrorBoundary>
      </main>
    </div>
  );
}
