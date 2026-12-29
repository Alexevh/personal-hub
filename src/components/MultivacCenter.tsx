import { lazy, Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { bucketByDay } from '../events/activity';
import { dayRange, formatDay, relativeDay, shiftDay } from '../events/days';
import { buttonClass } from './ui';
import { remaining, type DashboardData, type OpenMission } from './useDashboard';

const ProjectionChart = lazy(() => import('./ProjectionChart'));
const QUESTIONS = { status: '¿Qué me falta?', future: '¿Cómo vengo?', log: '¿Qué hice?' };
type Question = keyof typeof QUESTIONS;

function Screen({ data }: { data: DashboardData }) {
  const { figures, open, worlds, due, past, curve, activeApps, today } = data;
  const [question, setQuestion] = useState<Question>('status');
  const name = (id: string) => activeApps.find((a) => a.appId === id)?.name ?? id;
  const pending = [
    ...open.map((m) => `${m.mission.name}. ${remaining(m, today)}.`),
    ...worlds.filter((w) => w.drift !== null).map((w) => `${w.app.name}: sin actividad hace ${w.drift} días.`),
    ...(due.length ? [`Respaldar ${due.length === 1 ? due[0]!.name : `${due.length} aplicaciones`}.`] : []),
  ];
  const end = curve.points.at(-1)!;
  const now = curve.points.find((p) => p.day === today)!.value!;
  return (
    <section aria-label="Pantalla de Multivac" className="crt flex min-h-[27rem] flex-col p-5 sm:p-6">
      <dl aria-label="Resumen general" className="say grid gap-x-8 sm:grid-cols-2">
        {figures.map(([label, value]) => <div key={label} className="flex items-baseline"><dt>{label}</dt><span className="leader" aria-hidden /><dd className="text-brass">{value}</dd></div>)}
      </dl>
      <div className="mt-5 flex-1" aria-live="polite">
        <h2 className="say mb-3 text-lg text-brass">&gt; {QUESTIONS[question]}</h2>
        {question === 'status' && (
          <>
            {pending.length ? <ol className="say space-y-1">{pending.slice(0, 6).map((t, i) => <li key={t} className="flex gap-3"><span>{i + 1}.</span><span>{t}</span></li>)}</ol> : <p className="say">Nada pendiente. Podés descansar.</p>}
            {pending.length > 6 && <p className="say mt-1">Y {pending.length - 6} más.</p>}
          </>
        )}
        {question === 'future' && (
          <>
            <Suspense fallback={<div className="h-[170px]" />}><ProjectionChart points={curve.points} today={today} /></Suspense>
            <p className="say mt-3">{curve.projected ? `Esta semana: ${now} eventos. En dos semanas, si seguís igual: cerca de ${Math.round(end.mean!)}, entre ${end.range![0]} y ${end.range![1]}.` : 'Datos insuficientes para una respuesta significativa. Hacen falta cuatro semanas de historial.'}</p>
          </>
        )}
        {question === 'log' && (past.length ? (
          <ul className="space-y-1">{past.slice(0, 7).map((e) => <li key={e.key} className="grid gap-x-3 sm:grid-cols-[7.5rem_1fr]"><span className="say text-brass">{relativeDay(e.day, today)}</span><span className="say">{e.description} <span className="text-muted">({name(e.appId)})</span></span></li>)}</ul>
        ) : <p className="say">Sin registros. Ninguna aplicación publicó eventos en este navegador.</p>)}
        <p className="mt-3 text-brass" aria-hidden>&gt; <span className="cursor" /></p>
      </div>
      <div role="group" aria-label="Preguntas" className="relative z-1 mt-4 flex flex-wrap gap-2">
        {(Object.keys(QUESTIONS) as Question[]).map((q) => <button key={q} type="button" aria-pressed={q === question} onClick={() => setQuestion(q)} className={`say min-h-10 border px-3 ${q === question ? 'border-brass bg-raised text-brass' : 'border-line hover:border-brass'}`}>{QUESTIONS[q]}</button>)}
      </div>
    </section>
  );
}

function PunchCard({ open, today }: { open: OpenMission; today: string }) {
  const { mission, status, chance } = open;
  // Una columna perforada por cada parte cumplida, en una tarjeta de 24.
  const filled = Math.round((status.current / status.target) * 24);
  return (
    <article className="punch">
      <div className="flex items-baseline justify-between gap-3 pl-2"><h3 className="text-[0.95rem] uppercase">{mission.name}</h3><span className="shrink-0 text-sm">{status.current} de {status.target}</span></div>
      <div role="progressbar" aria-label={`Progreso de ${mission.name}`} aria-valuemin={0} aria-valuemax={status.target} aria-valuenow={status.current} className="my-2 grid grid-cols-[repeat(24,1fr)] gap-x-1.5 gap-y-1">
        {Array.from({ length: 72 }, (_, i) => <span key={i} className="h-2 rounded-[1px]" style={{ background: i % 24 < filled && (i * 7 + Math.floor(i / 24) * 5) % 4 !== 0 ? '#23272a' : '#d8c896' }} />)}
      </div>
      <p className="text-sm">{remaining(open, today)}. {chance === null ? 'Datos insuficientes para predecir.' : `Probabilidad: ${chance} %.`} Vale {mission.rewardXp} XP.</p>
    </article>
  );
}

const Reel = ({ x, tape }: { x: number; tape: number }) => (
  <g className="reel"><circle cx={x} cy="50" r="44" fill="#23272a" /><circle cx={x} cy="50" r={tape} fill="#5b3a22" /><circle cx={x} cy="50" r="19" fill="#c9c4b4" />{[0, 120, 240].map((t) => <circle key={t} cx={x} cy="38" r="4" fill="#23272a" transform={`rotate(${t} ${x} 50)`} />)}</g>
);

/** Multivac: pantalla que responde, unidades por app, constancia en lámparas, respaldos en cinta y misiones perforadas. */
export function MultivacCenter({ data }: { data: DashboardData }) {
  const { worlds, open, past, due, activeApps, level, today } = data;
  const lamps = bucketByDay(past, dayRange(shiftDay(today, -7 * 20 + 1), today));
  const LAMP = ['#3b4145', '#8a5a1c', '#d98a24', '#ffc45e'];
  return (
    <>
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <Screen data={data} />
        <section aria-label="Unidades" className="framed flex flex-col divide-y divide-line px-4 py-1">
          {worlds.map(({ app, linked, recent, drift, resting }) => (
            <div key={app.appId} className="flex min-h-16 flex-1 items-center gap-3 py-2">
              <span className={`lamp ${drift !== null ? 'alarm' : linked ? 'on' : ''}`} aria-hidden />
              <div className="min-w-0 flex-1"><h3 className="text-lg leading-tight">{app.name}</h3><p className="text-sm text-muted">{resting !== null ? 'Misión cumplida' : drift !== null ? `Sin actividad hace ${drift} días` : !linked ? 'Acceso directo' : app.manifest?.level !== undefined ? `Nivel ${app.manifest.level}` : 'Conectada'}</p></div>
              {linked && <span className="digits" title="Eventos en los últimos 7 días"><span className="sr-only">Eventos en 7 días: </span>{String(Math.min(recent, 99)).padStart(2, '0')}</span>}
              <a href={app.url} target="_blank" rel="noopener" className={buttonClass()}>Abrir<span className="sr-only"> {app.name} en una pestaña nueva</span></a>
            </div>
          ))}
        </section>
      </div>
      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[13rem_minmax(0,1fr)_23rem]">
        <Link to="/respaldos" className="framed grid place-content-center gap-3 p-4 text-center hover:brightness-105">
          <svg viewBox="0 0 200 100" className="mx-auto w-40" aria-hidden><Reel x={48} tape={39} /><Reel x={152} tape={29} /><path d="M48 94Q100 102 152 94" stroke="#5b3a22" strokeWidth="2" fill="none" /></svg>
          <span className="font-medium">{due.length ? `Respaldos: ${activeApps.length - due.length} al día, ${due.length} pendiente${due.length === 1 ? '' : 's'}` : 'Respaldos al día'}</span>
        </Link>
        <section className="rounded-md bg-[#23272a] p-5 text-[#efe9d8]">
          <div className="mb-4 flex flex-wrap justify-between gap-x-6"><h2 className="text-lg text-inherit">Constancia, últimas 20 semanas</h2><span>Nivel {level.level}, {level.into} de {level.needed} XP</span></div>
          <div className="grid auto-cols-fr grid-flow-col grid-rows-7 gap-1 sm:gap-1.5" role="img" aria-label={`${lamps.filter((l) => l.total).length} días activos de ${lamps.length}`}>
            {lamps.map((l) => <span key={l.day} title={`${formatDay(l.day, 'd MMM')}: ${l.total}`} className="aspect-square w-full max-w-5 rounded-full" style={{ background: LAMP[Math.min(3, l.total)], boxShadow: l.total > 2 ? '0 0 10px #ffa820' : undefined }} />)}
          </div>
        </section>
        <div className="flex flex-col gap-3 lg:col-span-2 xl:col-span-1">
          {open.slice(0, 3).map((m) => <PunchCard key={m.mission.id} open={m} today={today} />)}
          {!open.length && <div className="punch flex-1"><p className="p-2">Bandeja de misiones vacía.</p></div>}
          <Link to="/misiones" className={buttonClass()}>Ver misiones</Link>
        </div>
      </div>
    </>
  );
}
