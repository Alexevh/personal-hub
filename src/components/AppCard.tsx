import { format, parseISO } from 'date-fns';
import { ExternalLink, Moon } from 'lucide-react';
import { relativeDay, toDay } from '../events/days';
import { CONNECTION, isLinked } from '../integration/connection';
import type { HubApp } from '../models/types';
import { useHub, type AppView } from '../state/HubProvider';
import { AppBadge } from './icons';
import { buttonClass, Meter } from './ui';

export function ConnectionTag({ state }: { state: AppView['connection'] }) {
  const { label, hint } = CONNECTION[state];
  const bad = state === 'invalid' || state === 'incompatible';
  return (
    <span tabIndex={0} data-tip={hint} className="tip inline-flex items-center gap-1.5 text-sm text-muted">
      <span className={`size-2 rounded-full ${bad ? 'bg-danger' : isLinked(state) ? 'bg-verdigris' : 'border border-muted'}`} aria-hidden />
      {label}
    </span>
  );
}

export const DemoTag = () => <span className="rounded-sm border border-line px-1.5 font-sans text-xs font-normal text-muted">Demostración</span>;

/** Páginas asociadas a la app, como enlaces. */
export function MoonLinks({ app, className = '' }: { app: HubApp; className?: string }) {
  if (!app.moons?.length) return null;
  return (
    <p className={`flex flex-wrap gap-x-4 ${className}`}>
      {app.moons.map((m) => <a key={m.url} href={m.url} target="_blank" rel="noopener" className="inline-flex items-center gap-1.5 text-brass hover:underline"><Moon size={14} aria-hidden />{m.name}<span className="sr-only"> de {app.name}, en una pestaña nueva</span></a>)}
    </p>
  );
}

export function AppCard({ app }: { app: AppView }) {
  const { today } = useHub();
  const m = app.manifest;
  const goals = m?.goals ?? [];
  const done = goals.filter((g) => g.completed).length;
  // Si la app no publica un porcentaje, se usa la proporción de objetivos completos.
  const progress = m?.progress ?? (goals.length ? (done / goals.length) * 100 : null);
  const facts = [
    m?.level !== undefined && `Nivel ${m.level}`,
    m?.xp !== undefined && `${m.xp.toLocaleString('es')} XP`,
    goals.length > 0 && `${done} de ${goals.length} objetivos`,
  ].filter(Boolean);
  return (
    <article className="framed flex flex-col p-4">
      <div className="flex items-start gap-3">
        <AppBadge icon={app.icon} color={app.color} size={46} />
        <div className="min-w-0">
          <h3 className="text-lg leading-tight wrap-anywhere">{app.name} {app.isDemo && <DemoTag />}</h3>
          <ConnectionTag state={app.connection} />
        </div>
      </div>
      <p className="mt-3 text-muted">{app.description}</p>
      <MoonLinks app={app} className="mt-2" />
      {facts.length > 0 && <p className="mt-3 font-medium">{facts.join(' · ')}</p>}
      {progress !== null && (
        <div className="mt-2 flex items-center gap-3">
          <div className="flex-1"><Meter value={progress} max={100} label={`Progreso de ${app.name}`} color={`var(--c${app.color})`} /></div>
          <span className="text-sm tabular-nums">{Math.round(progress)} %</span>
        </div>
      )}
      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        <span className="text-sm text-muted">
          {m && <time dateTime={m.lastUpdated} title={format(parseISO(m.lastUpdated), 'dd/MM/yyyy HH:mm')}>Actualizada {relativeDay(toDay(parseISO(m.lastUpdated)), today)}</time>}
        </span>
        <a href={app.url} target="_blank" rel="noopener" className={buttonClass()}>Abrir<ExternalLink size={16} aria-hidden /><span className="sr-only">{app.name} en una pestaña nueva</span></a>
      </div>
    </article>
  );
}
