import { Compass, Plus, Radar, Scroll } from 'lucide-react';
import { lazy, Suspense } from 'react';
import { Link } from 'react-router-dom';
import { AppCard } from '../components/AppCard';
import { MultivacCenter } from '../components/MultivacCenter';
import { RadiantCenter } from '../components/RadiantCenter';
import { Timeline } from '../components/Timeline';
import { buttonClass, EmptyState, Panel } from '../components/ui';
import { useDashboard } from '../components/useDashboard';
import { bucketByDay } from '../events/activity';
import { dayRange, formatDay, shiftDay } from '../events/days';

const ActivityChart = lazy(() => import('../components/ActivityChart'));

export function DashboardPage() {
  const data = useDashboard();
  const { activeApps, past, week, detected, sharedError, theme, today } = data;
  if (!activeApps.length) {
    return (
      <Panel>
        <h1 className="sr-only">Centro de control</h1>
        <EmptyState icon={Compass} title="Todavía no hay aplicaciones a la vista" actions={<Link to="/aplicaciones" className={buttonClass('primary')}><Plus size={17} aria-hidden />Agregar aplicaciones</Link>}>
          Registrá tus aplicaciones para abrirlas desde acá. No hace falta que estén integradas.
        </EmptyState>
      </Panel>
    );
  }
  const rows = bucketByDay(week, dayRange(shiftDay(today, -6), today)).map((b) => ({ ...b, label: formatDay(b.day, 'EEE d') }));
  return (
    <div className="space-y-5">
      <h1 className="sr-only">Centro de control</h1>
      {sharedError && <p role="alert" className="rounded-sm border border-danger bg-surface px-4 py-3">No se pudo leer lo que publican tus apps: {sharedError} Podés seguir abriéndolas desde acá.</p>}
      {detected.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-sm border border-verdigris bg-surface px-4 py-3">
          <span className="flex items-center gap-2"><Radar size={19} className="text-verdigris" aria-hidden />{detected.map((d) => d.appName).join(', ')}: publica en este navegador y todavía no está en el hub.</span>
          <Link to="/aplicaciones" className={buttonClass()}>Revisar</Link>
        </div>
      )}
      {theme === 'light' ? <MultivacCenter data={data} /> : <RadiantCenter data={data} />}
      <section>
        <h2 className="mt-8 mb-3 text-xl">Aplicaciones</h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,16.5rem),1fr))] gap-4">{activeApps.map((a) => <AppCard key={a.appId} app={a} />)}</div>
      </section>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[1.25fr_1fr]">
        <Panel title="Actividad reciente" actions={past.length > 0 && <Link to="/actividad" className="text-brass hover:underline">Filtrar y ver todo</Link>}>
          {past.length ? <Timeline events={past.slice(0, 6)} /> : (
            <EmptyState icon={Scroll} title="Todavía no hay registros" actions={<Link to="/configuracion" className={buttonClass()}>Probar con datos de ejemplo</Link>}>
              Cuando una aplicación publique entrenamientos, lecturas o gastos, los vas a ver juntos en esta línea de tiempo.
            </EmptyState>
          )}
        </Panel>
        <Panel title="Últimos siete días">
          {week.length ? (
            <Suspense fallback={<p role="status" className="grid h-56 place-items-center text-muted">Cargando gráfico…</p>}><ActivityChart rows={rows} apps={activeApps} /></Suspense>
          ) : <p className="text-muted">Sin eventos esta semana. Aparecen acá cuando una app integrada los publica.</p>}
        </Panel>
      </div>
    </div>
  );
}
