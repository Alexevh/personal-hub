import { useEffect, useMemo, useState } from 'react';
import { CATALOG } from './catalog';
import { planOf } from './schedule';
import type { Rehearsal } from './useCosmos';

const FAMILIES = [...new Set(CATALOG.map((t) => t.family))];
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Laboratorio: reproduce cualquier acontecimiento por tipo y semilla. Se abre con `?cosmos` en la dirección. */
export default function CosmosLab({ planets, onChange }: { planets: { id: string; name: string }[]; onChange: (r: Rehearsal | null) => void }) {
  const query = useMemo(() => new URLSearchParams(location.search), []);
  const [type, setType] = useState(() => CATALOG.find((t) => t.id === query.get('cosmos'))?.id ?? CATALOG[0]!.id);
  const [seed, setSeed] = useState(() => Number(query.get('semilla')) || 1);
  const [home, setHome] = useState('');
  const [speed, setSpeed] = useState(() => (query.has('pausa') ? 0 : 1));
  const [now, setNow] = useState(0);
  const { duration } = planOf(seed, type);
  // Un reloj propio que se puede pausar, acelerar y mover.
  const time = useMemo(() => ({ base: Math.min(Number(query.get('t')) || 0, planOf(seed, type).duration), from: performance.now(), speed: 0 }), [query, type, seed, home]);
  const at = useMemo(() => () => {
    const t = time.base + ((performance.now() - time.from) / 1000) * time.speed;
    return t > duration ? t % duration : t;
  }, [time, duration]);
  const jump = (t: number) => Object.assign(time, { base: t, from: performance.now() });

  useEffect(() => {
    jump(at());
    time.speed = speed;
  });
  useEffect(() => {
    onChange({ occurrence: { type, seed, start: 0, duration, ...(home ? { home } : {}) }, at });
    const timer = setInterval(() => setNow(at()), 250);
    return () => {
      clearInterval(timer);
      onChange(null);
    };
  }, [type, seed, home, duration, at, onChange]);

  const step = (d: number) => {
    const i = CATALOG.findIndex((t) => t.id === type);
    setType(CATALOG[(i + d + CATALOG.length) % CATALOG.length]!.id);
  };
  const button = 'min-h-9 border border-line px-2.5 hover:border-brass';
  return (
    <form aria-label="Laboratorio de acontecimientos" className="mt-3 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm" onSubmit={(e) => e.preventDefault()}>
      <button type="button" className={button} onClick={() => step(-1)} aria-label="Tipo anterior">‹</button>
      <select aria-label="Acontecimiento" className="min-h-9 border border-line bg-surface px-2" value={type} onChange={(e) => setType(e.target.value)}>
        {FAMILIES.map((f) => <optgroup key={f} label={f}>{CATALOG.filter((t) => t.family === f).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</optgroup>)}
      </select>
      <button type="button" className={button} onClick={() => step(1)} aria-label="Tipo siguiente">›</button>
      <label className="flex items-center gap-1.5">Semilla<input type="number" min={1} className="min-h-9 w-28 border border-line bg-surface px-2" value={seed} onChange={(e) => setSeed(Math.max(1, Math.floor(Number(e.target.value)) || 1))} /></label>
      <button type="button" className={button} onClick={() => setSeed(1 + Math.floor(Math.random() * 1e6))}>Otra variante</button>
      <label className="flex items-center gap-1.5">Origen<select className="min-h-9 border border-line bg-surface px-2" value={home} onChange={(e) => setHome(e.target.value)}><option value="">al azar</option>{planets.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <span className="flex gap-1" role="group" aria-label="Velocidad">{[0, 1, 4, 16].map((v) => <button key={v} type="button" aria-pressed={speed === v} className={`${button} ${speed === v ? 'border-brass text-brass' : ''}`} onClick={() => setSpeed(v)}>{v ? `×${v}` : 'Pausa'}</button>)}</span>
      <label className="flex min-w-60 flex-1 items-center gap-2"><span className="sr-only">Momento</span><input type="range" className="flex-1 accent-(--brass)" min={0} max={duration} step={0.5} value={now} onChange={(e) => { jump(Number(e.target.value)); setNow(Number(e.target.value)); }} /><span className="tabular-nums">{clock(now)} de {clock(duration)}</span></label>
    </form>
  );
}
