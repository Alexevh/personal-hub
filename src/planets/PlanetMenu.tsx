import { ExternalLink, Scroll, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { buttonClass, Meter } from '../components/ui';
import type { World } from '../components/useDashboard';
import { relativeDay } from '../events/days';
import { CONNECTION } from '../integration/connection';
import { useHub } from '../state/HubProvider';
import { formatPopulation } from './colony';
import { WORLD_TYPES } from './render';

/** Ficha del planeta, junto a él. No bloquea el resto: se cierra con Escape, afuera o con la cruz. */
export function PlanetMenu({ world, partners, x, y, onClose }: { world: World; partners: { name: string; days: number }[]; x: number; y: number; onClose: (refocus: boolean) => void }) {
  const { activity, today } = useHub();
  const ref = useRef<HTMLDivElement>(null);
  const { app, colony, linked, recent, drift, resting } = world;
  // Va arriba solo si entra: en pantallas chicas taparía el encabezado y la cruz quedaría afuera.
  const [above, setAbove] = useState<boolean | null>(null);
  useLayoutEffect(() => {
    const menu = ref.current;
    const parent = menu?.offsetParent;
    if (menu && parent) setAbove(y >= 50 && (parent.clientHeight * y) / 100 - 42 >= menu.offsetHeight);
  }, [app.appId, y]);
  const last = activity.find((a) => a.appId === app.appId && a.day <= today);
  const goals = app.manifest?.goals ?? [];
  const facts: [string, string][] = [];
  if (app.manifest?.level !== undefined) facts.push(['Nivel en la app', String(app.manifest.level)]);
  if (app.manifest?.xp !== undefined) facts.push(['XP en la app', app.manifest.xp.toLocaleString('es')]);
  if (goals.length) facts.push(['Objetivos', `${goals.filter((g) => g.completed).length} de ${goals.length}`]);
  if (linked) facts.push(['Últimos 7 días', recent === 1 ? '1 evento' : `${recent} eventos`]);
  if (colony.year.weeks) facts.push(['Semanas activas del año', `${colony.year.active} de ${colony.year.weeks}`]);

  useEffect(() => {
    if (above === null) return; // Todavía sin ubicar: desplazar ahora apuntaría al lugar equivocado.
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    ref.current?.scrollIntoView({ block: 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  }, [app.appId, above]);

  useEffect(() => {
    ref.current?.focus({ preventScroll: true });
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose(true);
    const outside = (e: PointerEvent) => {
      const target = e.target as Element;
      if (!ref.current?.contains(target) && !target.closest('.world, .moon')) onClose(false);
    };
    document.addEventListener('keydown', key);
    document.addEventListener('pointerdown', outside);
    return () => {
      document.removeEventListener('keydown', key);
      document.removeEventListener('pointerdown', outside);
    };
  }, [app.appId, onClose]);

  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={app.name}
      tabIndex={-1}
      className="rise absolute z-10 max-h-[calc(100dvh-10.5rem)] w-72 scroll-mt-20 scroll-mb-24 overflow-y-auto sm:max-h-none rounded-sm border border-[#3a6078] bg-surface p-4 shadow-[0_12px_40px_#000c] outline-none"
      style={{ left: `clamp(0px, calc(${x}% - 9rem), calc(100% - 18rem))`, ...(!above ? { top: `calc(${y}% + 2.6rem)` } : { bottom: `calc(${100 - y}% + 2.6rem)` }) }}
    >
      <div className="flex items-start justify-between gap-2">
        <div><h3 className="text-lg leading-tight">{app.name}</h3><p className="font-math text-[0.95rem] text-muted italic">{WORLD_TYPES[app.color - 1]!.name}, {colony.name.toLowerCase()}</p></div>
        <button type="button" aria-label="Cerrar" onClick={() => onClose(true)} className="-mt-1 -mr-1 grid size-9 shrink-0 place-items-center text-muted hover:text-ink"><X size={17} aria-hidden /></button>
      </div>
      {linked ? (
        <>
          {drift !== null && <p className="mt-2 text-danger">Sin señales hace {drift} días. Registrá algo y vuelven las luces.</p>}
          {resting !== null && <p className="mt-2 text-brass">Misión cumplida. El planeta descansa hace {resting} días.</p>}
          <dl className="mt-2.5">
            {([['Población', formatPopulation(colony.population)], ...facts] as [string, string][]).map(([k, v]) => <div key={k} className="flex justify-between gap-3 border-t border-line py-1"><dt className="text-muted">{k}</dt><dd>{v}</dd></div>)}
          </dl>
          {last && <p className="border-t border-line py-1.5 text-sm text-muted">{relativeDay(last.day, today)}: {last.description}</p>}
          {colony.improvements.length > 0 && <p className="hidden border-t border-line py-1.5 text-sm sm:block">Construido: {colony.improvements.join(', ').toLowerCase()}.</p>}
          {colony.monuments.length > 0 && <p className="border-t border-line py-1.5 text-sm">Monumentos: {colony.monuments.slice(-4).map((m) => (m.kind === 'logro' ? `${m.title} (${m.year})` : `${m.kind} ${m.year}`)).join(', ')}.</p>}
          {partners.length > 0 && <p className="border-t border-line py-1.5 text-sm">Comercia con {partners.map((p) => `${p.name} (${p.days})`).join(' y ')}: días en común en cuatro semanas.</p>}
          {colony.next ? (
            <div className="border-t border-line pt-2"><p className="mb-1.5 flex justify-between gap-2 text-sm"><span>Próxima mejora: {colony.next.improvement.toLowerCase()}</span><span className="text-muted tabular-nums">{colony.next.into}/{colony.next.needed}</span></p><Meter value={colony.next.into} max={colony.next.needed} label={`Avance hacia ${colony.next.improvement.toLowerCase()}`} /></div>
          ) : <p className="border-t border-line pt-2 text-sm text-brass">Desarrollo completo.</p>}
        </>
      ) : <p className="mt-2 text-muted">{app.description} {CONNECTION[app.connection].hint} Cuando publique, el planeta empieza a poblarse.</p>}
      {app.moons?.map((m) => (
        <a key={m.url} href={m.url} target="_blank" rel="noopener" className="mt-1 flex items-center justify-between gap-2 border-t border-line pt-2 text-sm hover:text-brass"><span><span className="text-muted">Luna:</span> {m.name}</span><ExternalLink size={15} aria-hidden /><span className="sr-only">, se abre en una pestaña nueva</span></a>
      ))}
      <div className="mt-3.5 flex flex-wrap gap-2">
        <a href={app.url} target="_blank" rel="noopener" className={`${buttonClass('primary')} flex-1`}>Ir a la aplicación<ExternalLink size={16} aria-hidden /></a>
        {last && <Link to={`/actividad?app=${app.appId}`} className={buttonClass()} aria-label={`Ver la actividad de ${app.name}`} title="Ver su actividad"><Scroll size={17} aria-hidden /></Link>}
      </div>
    </div>
  );
}
