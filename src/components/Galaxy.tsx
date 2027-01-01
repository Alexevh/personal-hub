import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { recentFeats } from '../cosmos/milestones';
import type { Occurrence } from '../cosmos/schedule';
import { PIXEL, useCosmos, type Rehearsal } from '../cosmos/useCosmos';
import type { GlobalLevel } from '../missions/level';
import { Moon } from '../planets/Moon';
import { Planet } from '../planets/Planet';
import { PlanetMenu } from '../planets/PlanetMenu';
import { Ships } from '../planets/Ships';
import { tradeRoutes } from '../planets/trade';
import { useHub } from '../state/HubProvider';
import type { World } from './useDashboard';

const EQUATIONS = ['∂ψ/∂t', '∑ pᵢ log pᵢ', '∇²φ = ρ', 'dN/dt', '∫ f(x) dx', 'λ₁ > 0', 'P(A|B)', 'Δx ≈ 0,3', 'lim n→∞', 'σ² = 1,7', '∂²u/∂x²', 'Ω(t)', 'x̄ ± 2σ'];
const MAX_WORLDS = 12;
const CosmosLab = lazy(() => import('../cosmos/CosmosLab'));
const LAB = new URLSearchParams(location.search).has('cosmos');
const CENTER = { x: 50, y: 47 };

/** Siempre la misma galaxia: el azar tiene semilla fija. */
function draw(canvas: HTMLCanvasElement, w: number, h: number, nodes: { x: number; y: number }[]) {
  const ratio = Math.min(2, devicePixelRatio || 1);
  canvas.width = w * ratio;
  canvas.height = h * ratio;
  const g = canvas.getContext('2d');
  if (!g) return;
  g.scale(ratio, ratio);
  let s = 7;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const cx = (w * CENTER.x) / 100;
  const cy = (h * CENTER.y) / 100;
  const stars = Math.min(4200, Math.round((w * h) / 90));
  for (let i = 0; i < stars; i++) {
    const t = rnd() ** 0.75;
    const angle = t * 6.8 + (i % 2) * Math.PI + 0.4;
    const spread = 0.05 + t * 0.07;
    const x = cx + Math.cos(angle) * t * w * 0.5 + (rnd() + rnd() + rnd() - 1.5) * w * spread;
    const y = cy + Math.sin(angle) * t * h * 0.48 + (rnd() + rnd() - 1) * h * spread;
    const alpha = Math.max(0.06, 0.95 - t * 0.85);
    g.fillStyle = rnd() < 0.08 ? `rgba(255,196,120,${alpha})` : `rgba(196,222,240,${alpha * 0.8})`;
    g.beginPath();
    g.arc(x, y, rnd() < 0.04 ? 1.7 : 0.8, 0, 7);
    g.fill();
  }
  const core = Math.min(w, h) * 0.32;
  const glow = g.createRadialGradient(cx, cy, 0, cx, cy, core);
  glow.addColorStop(0, 'rgba(255,214,150,.6)');
  glow.addColorStop(0.3, 'rgba(255,200,130,.2)');
  glow.addColorStop(1, 'transparent');
  g.fillStyle = glow;
  g.fillRect(cx - core, cy - core, core * 2, core * 2);
  // Ecuaciones en los huecos: nunca sobre un mundo, su nombre u otra ecuación.
  const used: [number, number][] = [];
  for (let i = 0; i < 500 && used.length < (w * h) / 6500; i++) {
    const x = rnd() * (w - 80);
    const y = 16 + rnd() * (h - 30);
    if (Math.hypot(x + 25 - cx, y - cy) < 85) continue;
    if (nodes.some((n) => Math.abs(x + 25 - n.x) < 110 && y > n.y - 62 && y < n.y + 95)) continue;
    if (used.some(([a, b]) => Math.abs(x - a) < 82 && Math.abs(y - b) < 22)) continue;
    used.push([x, y]);
    g.font = `italic ${11 + rnd() * 7}px "STIX Two Text", serif`;
    g.fillStyle = `rgba(170,205,228,${0.12 + rnd() * 0.24})`;
    g.fillText(EQUATIONS[Math.floor(rnd() * EQUATIONS.length)]!, x, y);
  }
}

/** Cada app es un planeta que se desarrolla con su actividad. Al elegirlo se abre su ficha. */
export function Galaxy({ worlds, level, onEvent }: { worlds: World[]; level: GlobalLevel; onEvent: (current: Occurrence | null) => void }) {
  const { activity, rewards, settings, today } = useHub();
  const routes = useMemo(
    () => tradeRoutes(worlds.slice(0, MAX_WORLDS).map((w) => ({ appId: w.app.appId, stage: w.colony.stage, active: w.linked && w.drift === null && w.resting === null })), activity, today),
    [worlds, activity, today],
  );
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [openId, setOpenId] = useState('');
  const shown = worlds.slice(0, MAX_WORLDS);
  const nodes = shown.map((world, i) => {
    const angle = (i / shown.length) * Math.PI * 2 - Math.PI * 0.78;
    const pull = i % 2 && shown.length < 8 && size.w > 640 ? 0.86 : 1;
    return { world, x: CENTER.x + Math.cos(angle) * 37 * pull, y: CENTER.y + Math.sin(angle) * 36 * pull - 2 };
  });

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => entry && setSize({ w: Math.round(entry.contentRect.width), h: Math.round(entry.contentRect.height) }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const layout = JSON.stringify(nodes.map((n) => [n.x, n.y]));
  useEffect(() => {
    if (!size.w || !canvas.current) return;
    const target = canvas.current;
    const points = (JSON.parse(layout) as [number, number][]).map(([x, y]) => ({ x: (x * size.w) / 100, y: (y * size.h) / 100 }));
    let live = true;
    void document.fonts.load('italic 14px "STIX Two Text"').finally(() => live && draw(target, size.w, size.h, points));
    return () => {
      live = false;
    };
  }, [size, layout]);

  const toPixels = ({ x, y }: { x: number; y: number }) => ({ x: (x * size.w) / 100, y: (y * size.h) / 100 });
  const back = useRef<HTMLCanvasElement>(null);
  const front = useRef<HTMLCanvasElement>(null);
  const [rehearsal, setRehearsal] = useState<Rehearsal | null>(null);
  const choice = settings.spaceEvents ?? 'all';
  const feats = useMemo(() => (choice === 'all' ? recentFeats(rewards, activity, today) : null), [choice, rewards, activity, today]);
  // Los planetas miden 144 píxeles de pantalla, o 108 en el celular, para 72 lógicos.
  const zoom = size.w > 640 ? 1 : 0.75;
  const planets = nodes.map((n) => {
    const p = toPixels(n);
    return { id: n.world.app.appId, x: p.x / PIXEL, y: p.y / PIXEL, r: (15 + Math.min(n.world.colony.stage, 4)) * zoom };
  });
  const current = useCosmos(back, front, { ...size, planets, keep: { x: CENTER.x / 100, y: CENTER.y / 100 } }, choice !== 'off' && !LAB, feats, rehearsal);
  useEffect(() => onEvent(current), [current, onEvent]);
  const layer = { width: Math.ceil(size.w / PIXEL), height: Math.ceil(size.h / PIXEL), 'aria-hidden': true, className: 'pointer-events-none absolute top-0 left-0 [image-rendering:pixelated]', style: { width: Math.ceil(size.w / PIXEL) * PIXEL, height: Math.ceil(size.h / PIXEL) * PIXEL } };
  const partners = (routes.get(openId) ?? []).slice(0, 2).map((p) => ({ ...p, name: worlds.find((w) => w.app.appId === p.appId)!.app.name }));
  const selected = nodes.find((n) => n.world.app.appId === openId);
  const close = useCallback((refocus: boolean) => {
    if (refocus) box.current?.querySelector<HTMLElement>('.world[aria-expanded=true]')?.focus();
    setOpenId('');
  }, []);
  const describe = ({ linked, drift, resting, colony }: World) => (resting !== null ? 'misión cumplida' : drift !== null ? `sin señales hace ${drift} días` : linked ? colony.name.toLowerCase() : 'sin integrar');
  return (
    <div>
    <section aria-label="Galaxia de aplicaciones" ref={box} className="relative h-[33rem] sm:h-[35rem]">
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
      <svg className="absolute inset-0 size-full" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" aria-hidden>
        {nodes.map(({ world, x, y }) => {
          const path = `M${CENTER.x} ${CENTER.y}Q${(CENTER.x + x) / 2 + (y - CENTER.y) * 0.22} ${(CENTER.y + y) / 2 - (x - CENTER.x) * 0.22} ${x} ${y}`;
          const lit = world.linked && world.drift === null;
          return <path key={world.app.appId} d={path} className={lit ? 'route' : undefined} stroke={lit ? '#ffce8c' : world.drift !== null ? '#ff6f5e' : '#7fa3b8'} strokeOpacity={lit ? 0.7 : 0.5} strokeDasharray={lit ? undefined : '2 7'} vectorEffect="non-scaling-stroke" />;
        })}
      </svg>
      <canvas ref={back} {...layer} data-cosmos="back" />
      <Ships routes={routes} places={new Map(nodes.map((n) => [n.world.app.appId, toPixels(n)]))} center={toPixels(CENTER)} size={size} />
      <div className="pointer-events-none absolute z-1 -translate-1/2 text-center" style={{ left: `${CENTER.x}%`, top: `${CENTER.y}%`, textShadow: '0 0 14px #7a3d10, 0 0 4px #7a3d10' }}>
        <span className="block font-display text-5xl leading-none text-white">{level.level}</span>
        <span className="font-math text-sm text-[#ffe9c8] italic">nivel global</span>
      </div>
      {nodes.map(({ world, x, y }) => (
        <button key={world.app.appId} type="button" className="world" aria-haspopup="dialog" aria-expanded={openId === world.app.appId} aria-label={`${world.app.name}: ${describe(world)}`} onClick={() => setOpenId(openId === world.app.appId ? '' : world.app.appId)} style={{ left: `${x}%`, top: `${y}%` }}>
          <Planet appId={world.app.appId} color={world.app.color} stage={world.colony.stage} linked={world.linked} quiet={world.drift !== null} monuments={world.colony.monuments} routes={routes} className="planet" />
          <span className="block leading-tight font-medium">{world.app.name}</span>
          <span className={`block font-math text-sm leading-tight italic ${world.drift !== null ? 'text-danger' : 'text-[#b3cfe0]'}`}>{describe(world)}</span>
        </button>
      ))}
      {nodes.flatMap(({ world, x, y }) =>
        // Del lado de adentro del mapa, para que el nombre no se salga del borde.
        (world.app.moons ?? []).map((moon, i) => (
          <a key={`${world.app.appId}-${i}`} href={moon.url} target="_blank" rel="noopener" aria-label={`${moon.name}, luna de ${world.app.name}: abrir en una pestaña nueva`} className={`moon ${x > CENTER.x ? 'moon-left' : ''}`} style={{ left: `${x}%`, top: `${y}%`, '--i': i } as CSSProperties}>
            <Moon name={moon.name} />
            <span>{moon.name}</span>
          </a>
        )),
      )}
      <canvas ref={front} {...layer} data-cosmos="front" />
      {selected && <PlanetMenu world={selected.world} partners={partners} x={selected.x} y={selected.y} onClose={close} />}
      {worlds.length > MAX_WORLDS && <p className="absolute right-0 bottom-0 text-sm text-muted">Y {worlds.length - MAX_WORLDS} más en las fichas.</p>}
    </section>
    {LAB && <Suspense><CosmosLab planets={nodes.map((n) => ({ id: n.world.app.appId, name: n.world.app.name }))} onChange={setRehearsal} /></Suspense>}
    </div>
  );
}
