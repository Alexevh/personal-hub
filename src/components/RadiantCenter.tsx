import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import type { Occurrence } from '../cosmos/schedule';
import { formatDay } from '../events/days';
import { EventNote } from './EventNote';
import { Galaxy } from './Galaxy';
import { Meter } from './ui';
import { remaining, type DashboardData } from './useDashboard';

const ProjectionChart = lazy(() => import('./ProjectionChart'));

/** El Primer Radiante: la galaxia, las crisis en curso y la curva de lo que viene. */
export function RadiantCenter({ data }: { data: DashboardData }) {
  const { worlds, open, missions, level, curve, figures, due, today } = data;
  const [event, setEvent] = useState<Occurrence | null>(null);
  const lost = worlds.filter((w) => w.drift !== null);
  return (
    <>
      <p className="font-math text-lg text-muted italic">Proyección del {formatDay(today, "d 'de' MMMM 'de' yyyy")}</p>
      <div className="grid grid-cols-1 gap-x-10 gap-y-6 xl:grid-cols-[minmax(0,1fr)_19rem]">
        <Galaxy worlds={worlds} level={level} onEvent={setEvent} />
        <aside className="divide-y divide-line">
          <div className="flex items-baseline justify-between pb-2"><h2 className="text-xl">Crisis en curso</h2><Link to="/misiones" className="text-muted hover:text-brass">Ver misiones</Link></div>
          {open.slice(0, 3).map((m) => (
            <article key={m.mission.id} className="py-3.5">
              <h3 className="text-lg leading-tight">{m.mission.name}</h3>
              <p className="mb-2.5 text-muted">{remaining(m, today)}.</p>
              <Meter value={m.status.current} max={m.status.target} label={`Progreso de ${m.mission.name}`} />
              <p className="mt-1.5 font-math text-[0.95rem] text-muted italic">{m.chance === null ? 'historial insuficiente para predecir' : `probabilidad de cumplirla: ${m.chance} %`}</p>
            </article>
          ))}
          {!open.length && <p className="py-3.5 text-muted">{missions.length ? 'Ninguna: las misiones de este período están cumplidas o en pausa.' : 'Ninguna todavía. Creá una misión que combine tus aplicaciones.'}</p>}
          {lost.slice(0, 2).map((w) => (
            <article key={w.app.appId} className="py-3.5"><h3 className="text-lg text-danger">Desviación: {w.app.name}</h3><p className="text-muted">Sin actividad hace {w.drift} días.</p></article>
          ))}
          {due.length > 0 && <p className="py-3.5"><Link to="/respaldos" className="text-muted hover:text-brass">{due.length === 1 ? '1 aplicación sin' : `${due.length} aplicaciones sin`} respaldo al día</Link></p>}
          <EventNote occurrence={event} origin={worlds.find((w) => w.app.appId === event?.home)?.app.name} />
        </aside>
      </div>
      <section>
        <div className="flex flex-wrap items-baseline justify-between gap-x-6"><h2 className="text-xl">Tu actividad y hacia dónde va</h2><p className="font-math text-muted italic">{curve.projected ? 'eventos en 7 días; el área cubre 8 de cada 10 simulaciones' : 'eventos en 7 días; la proyección aparece con cuatro semanas de historial'}</p></div>
        <Suspense fallback={<div className="h-[170px]" />}><ProjectionChart points={curve.points} today={today} /></Suspense>
      </section>
      <dl aria-label="Resumen general" className="grid grid-cols-2 gap-x-8 sm:grid-cols-3 xl:grid-cols-6">
        {figures.map(([label, value]) => <div key={label} className="border-t border-line py-2.5"><dd className="font-display text-2xl leading-tight">{value}</dd><dt className="text-sm text-muted">{label}</dt></div>)}
      </dl>
    </>
  );
}
