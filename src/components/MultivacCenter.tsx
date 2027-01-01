import { MessageCircleQuestion } from 'lucide-react';
import { lazy, Suspense, useState, type FormEvent, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { bucketByDay } from '../events/activity';
import { dayRange, formatDay, relativeDay, shiftDay } from '../events/days';
import { interpret, type Reading } from '../multivac/ask';
import { MoonLinks } from './AppCard';
import { buttonClass } from './ui';
import { remaining, type DashboardData, type OpenMission, type World } from './useDashboard';

const ProjectionChart = lazy(() => import('./ProjectionChart'));
const QUESTIONS = ['¿Qué me falta?', '¿Cómo vengo?', '¿Qué hice?'];
const two = (n: number) => String(n).padStart(2, '0');
const worldState = ({ app, linked, drift, resting }: World) =>
  resting !== null ? 'Misión cumplida' : drift !== null ? `Sin actividad hace ${drift} días` : !linked ? 'Acceso directo' : app.manifest?.level !== undefined ? `Nivel ${app.manifest.level}` : 'Conectada';

const Line = ({ children }: { children: ReactNode }) => <p className="say">{children}</p>;

function Log({ events, data }: { events: DashboardData['past']; data: DashboardData }) {
  if (!events.length) return <Line>Sin registros en este navegador.</Line>;
  const name = (id: string) => data.activeApps.find((a) => a.appId === id)?.name ?? id;
  return (
    <ul className="space-y-1.5">
      {events.map((e) => <li key={e.key} className="grid gap-x-3 sm:grid-cols-[7.5rem_1fr]"><span className="say text-brass">{relativeDay(e.day, data.today)}</span><span className="say">{e.description} <span className="text-muted">({name(e.appId)})</span></span></li>)}
    </ul>
  );
}

function Answer({ reading, data }: { reading: Reading; data: DashboardData }) {
  const { open, worlds, due, past, curve, level, xp, activeApps, today } = data;
  switch (reading.topic) {
    case 'status': {
      const pending = [
        ...open.map((m) => `${m.mission.name} · [${m.status.current}/${m.status.target}] - ${remaining(m, today)}.`),
        ...worlds.filter((w) => w.drift !== null).map((w) => `${w.app.name} · sin actividad hace ${w.drift} días.`),
        ...(due.length ? [`Respaldar ${due.length === 1 ? due[0]!.name : `${due.length} aplicaciones`}.`] : []),
      ];
      const mean = curve.points.at(-1)?.mean;
      return (
        <>
          {pending.length ? <ol className="space-y-1.5">{pending.slice(0, 6).map((t, i) => <li key={t} className="say flex gap-3"><span>{i + 1}.</span><span>{t}</span></li>)}</ol> : <Line>Nada pendiente. Podés descansar.</Line>}
          {pending.length > 6 && <Line>Y {pending.length - 6} más.</Line>}
          <Line>{curve.projected && mean != null ? `Predicción de tendencia: cerca de ${Math.round(mean)} eventos por semana.` : 'Predicción de tendencia: hacen falta cuatro semanas de historial.'}</Line>
        </>
      );
    }
    case 'future': {
      const end = curve.points.at(-1)!;
      const now = curve.points.find((p) => p.day === today)!.value!;
      return (
        <>
          <Suspense fallback={<div className="h-[170px]" />}><ProjectionChart points={curve.points} today={today} /></Suspense>
          <Line>{curve.projected ? `Esta semana: ${now} eventos. En dos semanas, si seguís igual: cerca de ${Math.round(end.mean!)}, entre ${end.range![0]} y ${end.range![1]}.` : 'Datos insuficientes para una respuesta significativa. Hacen falta cuatro semanas de historial.'}</Line>
        </>
      );
    }
    case 'log':
      return <Log events={past.slice(0, 7)} data={data} />;
    case 'backups':
      return due.length ? <><Line>Falta respaldar:</Line><ol className="space-y-1.5">{due.map((a, i) => <li key={a.appId} className="say">{i + 1}. {a.name}</li>)}</ol></> : <Line>Todas las aplicaciones tienen su respaldo al día.</Line>;
    case 'level':
      return <Line>Nivel {level.level}. {xp} XP en total. Faltan {level.needed - level.into} XP para el nivel {level.level + 1}.</Line>;
    case 'app': {
      const world = worlds.find((w) => w.app.appId === reading.appId);
      if (!world) return <Line>Esa aplicación ya no está activa.</Line>;
      const goals = world.app.manifest?.goals ?? [];
      return (
        <>
          <Line>{worldState(world)} · {world.recent} {world.recent === 1 ? 'evento' : 'eventos'} en 7 días{due.some((a) => a.appId === reading.appId) ? ' · respaldo pendiente' : ''}.</Line>
          {goals.slice(0, 3).map((g) => <Line key={g.id}>{g.name} · [{g.current}/{g.target}{g.unit ? ` ${g.unit}` : ''}]</Line>)}
          <Log events={past.filter((e) => e.appId === reading.appId).slice(0, 4)} data={data} />
        </>
      );
    }
    default:
      return (
        <>
          <Line>Datos insuficientes para una respuesta significativa.</Line>
          <p className="say text-muted">Podés preguntar por misiones, tendencia, historial, respaldos, nivel{activeApps[0] ? ` o una aplicación, como ${activeApps[0].name}` : ''}.</p>
        </>
      );
  }
}

function Screen({ data }: { data: DashboardData }) {
  const [asked, setAsked] = useState(QUESTIONS[0]!);
  const [draft, setDraft] = useState('');
  const { apps, worlds, due, today, past } = data;
  const facts = Object.fromEntries(data.figures);
  const alerts = due.length + worlds.filter((w) => w.drift !== null).length;
  const figures: [string, string][] = [
    ['Apps conectadas', `${two(Number(facts['Conectadas']))} / ${two(apps.length)}`],
    ['Eventos en 7 días', two(Number(facts['Eventos en 7 días']))],
    ['Objetivos activos', two(Number(facts['Objetivos activos']))],
    ['Última actividad', past[0] ? relativeDay(past[0].day, today) : 'sin datos'],
    ['Completados', two(Number(facts['Objetivos completados']))],
    ['Estado', alerts ? `${alerts} ${alerts === 1 ? 'aviso' : 'avisos'}` : 'Multivac en línea'],
  ];
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    setAsked(draft.trim());
    setDraft('');
  };
  return (
    <section aria-label="Pantalla de Multivac" className="crt">
      <svg className="crt-glass" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
        <defs>
          <radialGradient id="crt-fosforo" cx=".5" cy=".55" r=".7"><stop offset="0" stopColor="#12291d" /><stop offset=".6" stopColor="#0a1812" /><stop offset="1" stopColor="#040a08" /></radialGradient>
          <linearGradient id="crt-brillo" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#dfffee" stopOpacity=".13" /><stop offset="1" stopColor="#dfffee" stopOpacity="0" /></linearGradient>
        </defs>
        <path d="M4 2.2Q50 .6 96 2.2Q98 2.4 98.3 6Q99.6 50 98.3 94Q98 97.600 96 97.800Q50 99.400 4 97.800Q2 97.600 1.700 94Q.4 50 1.700 6Q2 2.400 4 2.200Z" fill="url(#crt-fosforo)" stroke="#020504" strokeWidth="3" vectorEffect="non-scaling-stroke" />
        <path d="M4 3Q50 1.400 96 3Q97.500 3.200 97.700 7L97.900 15Q50 8 2.100 15L2.300 7Q2.500 3.200 4 3Z" fill="url(#crt-brillo)" />
      </svg>
      <div className="relative z-1 flex flex-1 flex-col">
        <h2 className="mb-2 font-sans text-base font-semibold uppercase">Terminal principal de Multivac</h2>
        <dl aria-label="Resumen general" className="say grid gap-x-7 gap-y-0.5 border-b border-line pb-4 text-[0.82rem] sm:grid-cols-2">
          {figures.map(([label, value]) => <div key={label} className="flex items-baseline"><dt className="text-muted">{label}</dt><span className="leader" aria-hidden /><dd className="text-verdigris">{value}</dd></div>)}
        </dl>
        <div className="mt-3 flex-1 space-y-2" aria-live="polite">
          <h3 className="say wrap-anywhere text-verdigris">&gt; {asked}</h3>
          <Answer reading={interpret(asked, data.activeApps)} data={data} />
          <p aria-hidden className="text-muted">&gt; <span className="cursor" /></p>
        </div>
        <div role="group" aria-label="Preguntas" className="mt-4 flex flex-wrap gap-2.5 border-t border-line pt-3.5">
          {QUESTIONS.map((q) => <button key={q} type="button" aria-pressed={q === asked} onClick={() => setAsked(q)} className="ask say">{q}</button>)}
        </div>
        <form onSubmit={submit} className="consult">
          <MessageCircleQuestion size={18} aria-hidden />
          <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={120} aria-label="Consultar a Multivac" placeholder="Consultar a Multivac..." autoComplete="off" enterKeyHint="send" />
        </form>
      </div>
    </section>
  );
}

function MissionTile({ open, today }: { open: OpenMission; today: string }) {
  const { mission, status, chance } = open;
  // Una columna de luces por cada parte cumplida, sobre 20.
  const filled = Math.round((status.current / status.target) * 20);
  return (
    <article className="framed flex-1 px-4 py-3">
      <div className="flex items-baseline justify-between gap-3"><h3 className="uppercase">{mission.name}</h3><span className="shrink-0 font-mono text-sm text-muted">{status.current} de {status.target}</span></div>
      <div className="my-2 flex items-center gap-3">
        <div role="progressbar" aria-label={`Progreso de ${mission.name}`} aria-valuemin={0} aria-valuemax={status.target} aria-valuenow={status.current} className="mr-auto grid max-w-64 flex-1 grid-cols-[repeat(20,1fr)] gap-y-1">
          {Array.from({ length: 60 }, (_, i) => <span key={i} className={`dot ${i % 20 < filled ? 'on' : ''}`} />)}
        </div>
        <span className="reward">+{mission.rewardXp} XP</span>
      </div>
      <p className="font-mono text-[0.82rem] leading-snug">{remaining(open, today)}. {chance === null ? 'Datos insuficientes para predecir.' : `Probabilidad: ${chance} %.`}</p>
    </article>
  );
}

const Reel = ({ x }: { x: number }) => (
  <g className="reel">
    <circle cx={x} cy="66" r="43" fill="#152b22" stroke="#6fae8c" strokeWidth="1.5" />
    <circle cx={x} cy="66" r="37" fill="none" stroke="#345c49" />
    {[0, 120, 240].map((t) => <path key={t} d={`M${x - 9} 30A37 37 0 0 1 ${x + 9} 30L${x + 6} 48A19 19 0 0 0 ${x - 6} 48Z`} fill="#07100d" stroke="#6fae8c" transform={`rotate(${t} ${x} 66)`} />)}
    <circle cx={x} cy="66" r="13" fill="#07100d" stroke="#6fae8c" strokeWidth="1.5" /><circle cx={x} cy="66" r="6" fill="#345c49" />
    {[0, 60, 120].map((t) => <path key={t} d={`M${x} 59V73`} stroke="#07100d" strokeWidth="1.5" transform={`rotate(${t} ${x} 66)`} />)}
  </g>
);

function TapeDeck() {
  return (
    <svg viewBox="0 0 280 136" className="w-full max-w-[19rem]" aria-hidden>
      <rect x="1" y="1" width="278" height="134" rx="5" fill="#0b1612" stroke="#345c49" />
      {[[9, 9], [271, 9], [9, 127], [271, 127]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="2.5" fill="none" stroke="#4f8269" />)}
      {[0, 1].map((side) => Array.from({ length: 9 }, (_, i) => <path key={`${side}-${i}`} d={`M${side ? 257 : 11} ${42 + i * 6}h12`} stroke="#345c49" strokeWidth="1.5" />))}
      <path d="M46 104 104 124H176L234 104" fill="none" stroke="#6fae8c" />
      <path d="M108 131 116 114H164L172 131Z" fill="#152b22" stroke="#4f8269" />
      <rect x="116" y="8" width="48" height="9" rx="2" fill="#07100d" stroke="#345c49" />
      <Reel x={82} /><Reel x={198} />
    </svg>
  );
}

/** Multivac: terminal que responde, unidades por app, constancia en lámparas, respaldos en cinta y misiones. */
export function MultivacCenter({ data }: { data: DashboardData }) {
  const { worlds, open, past, due, activeApps, level, today } = data;
  const lamps = bucketByDay(past, dayRange(shiftDay(today, -7 * 20 + 1), today));
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1fr)_20rem]">
      <Screen data={data} />
      <section aria-label="Unidades" className="grid content-start gap-2.5 sm:max-xl:grid-cols-2 xl:auto-rows-fr xl:content-stretch">
        {worlds.map((world) => {
          const { app, linked, recent, drift } = world;
          return (
            <div key={app.appId} className="framed flex min-h-15 items-center gap-3 px-3 py-2">
              <span className={`lamp ${drift !== null ? 'alarm' : !linked ? '' : recent ? 'on' : 'idle'}`} aria-hidden />
              <div className="min-w-0 flex-1"><h3 className="leading-tight wrap-anywhere">{app.name}</h3><p className="text-sm text-muted">{worldState(world)}</p><MoonLinks app={app} className="text-sm" /></div>
              {linked && <span className="digits" title="Eventos en los últimos 7 días"><span className="sr-only">Eventos en 7 días: </span>{two(Math.min(recent, 99))}</span>}
              <a href={app.url} target="_blank" rel="noopener" className={`${buttonClass()} px-2.5 text-sm uppercase`}>Abrir<span className="sr-only"> {app.name} en una pestaña nueva</span></a>
            </div>
          );
        })}
      </section>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="framed p-4">
          <div className="mb-3 flex flex-wrap justify-between gap-x-6"><h2 className="uppercase">Constancia · últimas 20 semanas</h2><span className="text-muted">Nivel {level.level} · {level.into} / {level.needed} XP</span></div>
          <div className="grid auto-cols-fr grid-flow-col grid-rows-7 justify-items-center gap-x-1 gap-y-1.5" role="img" aria-label={`${lamps.filter((l) => l.total).length} días activos de ${lamps.length}`}>
            {lamps.map((l) => <span key={l.day} title={`${formatDay(l.day, 'd MMM')}: ${l.total}`} className="bulb" data-level={Math.min(3, l.total)} />)}
          </div>
        </section>
        <Link to="/respaldos" className="framed flex flex-col p-4 hover:brightness-115">
          <h2 className="mb-3 uppercase">Sistema de respaldos</h2>
          <span className="grid flex-1 place-items-center"><TapeDeck /></span>
          <span className={`mt-3 text-center font-mono text-[0.82rem] uppercase ${due.length ? 'text-brass' : 'text-verdigris'}`}>{due.length ? `${activeApps.length - due.length} al día · ${due.length} pendiente${due.length === 1 ? '' : 's'}` : 'Respaldos al día'}</span>
        </Link>
      </div>
      <section aria-label="Misiones en curso" className="flex flex-col gap-2.5">
        {open.slice(0, 2).map((m) => <MissionTile key={m.mission.id} open={m} today={today} />)}
        {!open.length && <p className="framed flex-1 p-4 text-muted">No hay misiones en curso.</p>}
        <Link to="/misiones" className={buttonClass()}>{open.length > 2 ? `Ver las ${open.length} misiones` : 'Ver misiones'}</Link>
      </section>
    </div>
  );
}
