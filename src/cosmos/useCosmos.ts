import { useEffect, useRef, useState, type RefObject } from 'react';
import { animate, stillness } from '../planets/clock';
import type { Draw, Planet, Point, Scene } from './motion';
import { Paint } from './paint';
import { clamp, hash, random } from './random';
import { advance, emptyAgenda, endOf, lookOf, planOf, type Agenda, type Occurrence } from './schedule';
import { takeFeat, type Feat } from './milestones';
import { perform, typeOf } from './catalog';

/** Igual que en los planetas: cada píxel del dibujo ocupa dos de pantalla. */
export const PIXEL = 2;
const FPS = 20;
/** Tamaño de los acontecimientos: naves bastante más chicas que un planeta. */
const SCALE = { large: 0.6, small: 0.5 };
const KEY = 'personal-hub:cosmos';

export interface Stage {
  /** Tamaño del mapa en píxeles de pantalla. */
  w: number;
  h: number;
  planets: Planet[];
  /** Otro lugar que conviene dejar libre, de 0 a 1: el nivel global. */
  keep?: Point;
}
/** Lo que muestra el laboratorio en lugar del programa normal. */
export interface Rehearsal {
  occurrence: Occurrence;
  /** Segundos transcurridos. */
  at: () => number;
}

const dice = () => Math.floor(Math.random() * 2 ** 31);

/** Sobrevive a cambiar de página y a recargar: un acontecimiento en curso no vuelve a empezar. */
let agenda: Agenda | undefined;
function load(): Agenda {
  if (agenda) return agenda;
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Agenda | null;
    if (saved && Array.isArray(saved.active) && Array.isArray(saved.recent) && saved.active.every((o) => typeOf(o.type) && Number.isFinite(endOf(o))) && Number.isFinite(saved.nextAt) && Number.isFinite(saved.seenAt)) return (agenda = saved);
  } catch {
    /* Sin almacenamiento: vale mientras la página siga abierta. */
  }
  return (agenda = emptyAgenda(Date.now(), dice()));
}
function save(next: Agenda) {
  const changed = !agenda || next.active.length !== agenda.active.length || next.nextAt !== agenda.nextAt || next.active.some((o, i) => o !== agenda!.active[i]) || Math.floor(next.seenAt / 4000) !== Math.floor(agenda.seenAt / 4000);
  agenda = next;
  if (!changed) return;
  try {
    sessionStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    /* Ídem. */
  }
}

/** Corre la zona a un claro cercano, para que un planeta no tape lo que pasa. */
export function clearing(seed: number, spot: Point, planets: Point[], ratio: number): Point {
  let best = spot;
  let room = -1;
  for (let i = 0; i < 14; i++) {
    const [a, d] = [hash(seed, i, 5) * 6.28, i ? 0.05 + 0.13 * hash(seed, i, 6) : 0];
    const at = { x: clamp(spot.x + Math.cos(a) * d, 0.16, 0.84), y: clamp(spot.y + Math.sin(a) * d, 0.18, 0.82) };
    // Alcanza con cierto lugar: más allá gana la zona original.
    const free = Math.min(0.2, ...planets.map((p) => Math.hypot((p.x - at.x) * Math.min(1, ratio), (p.y - at.y) * Math.min(1, 1 / ratio)))) - d * 0.05;
    if (free > room) [best, room] = [at, free];
  }
  return best;
}

export function sceneOf(o: Occurrence, { w, h, planets, keep }: Stage): Scene {
  const [lw, lh] = [Math.ceil(w / PIXEL), Math.ceil(h / PIXEL)];
  const spot = clearing(o.seed, planOf(o.seed, o.type).spot, [...planets.map((p) => ({ x: p.x / lw, y: p.y / lh })), ...(keep ? [keep] : [])], lw / lh);
  return { r: random(lookOf(o.seed)), w: lw, h: lh, D: o.duration, s: lw < 280 ? SCALE.small : SCALE.large, spot: { x: spot.x * lw, y: spot.y * lh }, planets, home: planets.find((p) => p.id === o.home) ?? null };
}

/** Acontecimientos del mapa, en dos capas: detrás y delante de los planetas. Devuelve el que está en curso. */
export function useCosmos(back: RefObject<HTMLCanvasElement | null>, front: RefObject<HTMLCanvasElement | null>, stage: Stage, enabled: boolean, feats: Feat[] | null, rehearsal: Rehearsal | null): Occurrence | null {
  const [current, setCurrent] = useState<Occurrence | null>(null);
  const pending = useRef<{ appId: string; until: number } | null>(null);
  const layout = JSON.stringify(stage);
  const active = current !== null || rehearsal !== null;

  useEffect(() => {
    if (!enabled || !feats || stillness()) return;
    const feat = takeFeat(feats);
    if (feat) pending.current = { appId: feat.appId, until: Date.now() + 120_000 };
  }, [enabled, feats]);

  useEffect(() => {
    const where: Stage = JSON.parse(layout);
    const [a, b] = [back.current?.getContext('2d'), front.current?.getContext('2d')];
    if (!a || !b || !where.w || stillness() || (!enabled && !rehearsal)) {
      setCurrent(null);
      return;
    }
    const [lw, lh] = [a.canvas.width, a.canvas.height];
    const layers = [a, b].map((ctx) => new Paint(lw, lh, ctx.createImageData(lw, lh))) as [Paint, Paint];
    const scenes = new Map<string, Draw>();
    const draw = (list: Occurrence[], time: (o: Occurrence) => number) => {
      for (const p of layers) p.clear();
      for (const o of list) {
        const key = `${o.type}/${o.seed}/${o.start}`;
        let scene = scenes.get(key);
        if (!scene) scenes.set(key, (scene = perform(typeOf(o.type)!, sceneOf(o, where))));
        scene(time(o), layers[0], layers[1]);
      }
      a.putImageData(layers[0].image, 0, 0);
      b.putImageData(layers[1].image, 0, 0);
    };
    let painted = false;
    const stop = animate(() => {
      if (rehearsal) return draw([rehearsal.occurrence], rehearsal.at);
      const now = Date.now();
      const feat = pending.current;
      const home = feat && now < feat.until && where.planets.some((p) => p.id === feat.appId) ? feat.appId : undefined;
      const next = advance(load(), now, dice(), home);
      // Si hay algo en curso, el hito espera su lugar hasta vencer.
      if (feat && (now >= feat.until || next.active.some((o) => o.home && o.start === now))) pending.current = null;
      save(next);
      setCurrent(next.active[0] ?? null);
      if (next.active.length || painted) draw(next.active, (o) => (now - o.start) / 1000);
      painted = next.active.length > 0;
    }, active ? FPS : 1);
    return () => {
      stop();
      a.clearRect(0, 0, lw, lh);
      b.clearRect(0, 0, lw, lh);
    };
  }, [back, front, layout, enabled, active, rehearsal]);
  return rehearsal?.occurrence ?? current;
}
