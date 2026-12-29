import type { RGB } from '../planets/render';
import { spriteOf, TILT, project, type Model } from './models';
import type { Paint } from './paint';
import { clamp, mix, smooth, type Random } from './random';

export interface Point {
  x: number;
  y: number;
}
export interface Planet extends Point {
  id: string;
  r: number;
}
export interface Pose extends Point {
  /** Rumbo en pantalla, en radianes. */
  a: number;
}
export type Motion = (t: number) => Pose;

/** Todo lo que un acontecimiento necesita para existir. Medidas en píxeles del mapa. */
export interface Scene {
  r: Random;
  w: number;
  h: number;
  /** Duración en segundos. */
  D: number;
  /** Escala de los modelos: 1 en escritorio, menos en el celular. */
  s: number;
  /** Zona propia: dónde ocurre. */
  spot: Point;
  planets: Planet[];
  /** Planeta de origen, si lo provocó un hito. */
  home: Planet | null;
}
/** Dibuja el instante `t` en la capa de atrás o la de adelante de los planetas. No guarda estado. */
export type Draw = (t: number, back: Paint, front: Paint) => void;

/** Aparición y desaparición progresivas. */
export const fade = (t: number, D: number, enter = 4, leave = 6) => smooth(t / enter) * smooth((D - t) / leave);

export interface Phase<K extends string> {
  kind: K;
  index: number;
  /** Segundos desde que empezó, y avance de 0 a 1. */
  t: number;
  u: number;
  /** Intensidad: sube al empezar y baja al terminar, para enlazar con la siguiente. */
  k: number;
}
/** Reparte la duración en tramos con comportamientos distintos, sin repetir dos seguidos. */
export function phases<K extends string>(r: Random, D: number, kinds: readonly K[], min = 16, max = 42): (t: number) => Phase<K> {
  const list: { kind: K; from: number; to: number }[] = [];
  const top = Math.min(max, D / 3);
  for (let at = 0; at < D; ) {
    const kind = r.pick(kinds.length > 1 ? kinds.filter((k) => k !== list.at(-1)?.kind) : kinds);
    const to = at + r.range(Math.min(min, top * 0.7), top);
    list.push({ kind, from: at, to });
    at = to;
  }
  return (t) => {
    const index = Math.max(0, list.findLastIndex((p) => t >= p.from));
    const { kind, from, to } = list[index]!;
    return { kind, index, t: t - from, u: clamp((t - from) / (to - from)), k: smooth((t - from) / 3) * smooth((to - t) / 3) };
  };
}

export function edge({ r, w, h }: Scene, side = r.int(0, 3), margin = 26): Point {
  const v = r.range(0.12, 0.88);
  return [{ x: -margin, y: v * h }, { x: w + margin, y: v * h }, { x: v * w, y: -margin }, { x: v * w, y: h + margin }][side]!;
}
const oppositeSide = (p: Point, { w, h }: Scene) => (p.x < 0 ? 1 : p.x > w ? 0 : p.y < 0 ? 3 : h ? 2 : 2);

export interface Route {
  at: Motion;
  /** 1 mientras está detenida. */
  resting(t: number): number;
}
interface RouteOptions {
  from?: Point;
  to?: Point;
  /** Píxeles por segundo. */
  speed?: number;
  /** Probabilidad de detenerse en cada escala. */
  stops?: number;
  /** Escalas fijas, en lugar de elegidas al azar. */
  via?: Point[];
  /** Largo de lo que viene detrás: la guía sale antes, para que salga también la cola. */
  tail?: number;
}

/** Recorrido suave que ocupa toda la duración: entra, pasa por varias escalas y sale. */
export function route(c: Scene, { from, to, speed = c.r.range(5, 9), stops = 0, via, tail = 0 }: RouteOptions = {}): Route {
  const { r, w, h } = c;
  const D = c.D * (1 - Math.min(0.35, tail / (speed * c.D)));
  const start = from ?? edge(c);
  const end = to ?? edge(c, from && !to ? undefined : r.chance(0.6) ? oppositeSide(start, c) : undefined);
  const points = [start];
  const dist = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);
  let length = 0;
  if (via) points.push(...via);
  else {
    const reach = D * speed * (1 - stops * 0.4);
    for (let guard = 0; guard < 40; guard++) {
      const last = points.at(-1)!;
      let next = last;
      for (let k = 0; k < 6; k++) {
        next = { x: r.range(0.1, 0.9) * w, y: r.range(0.1, 0.9) * h };
        if (dist(last, next) > Math.min(w, h) * 0.3) break;
      }
      const leg = dist(last, next);
      if (points.length > 1 && length + leg + dist(next, end) > reach) break;
      points.push(next);
      length += leg;
    }
  }
  points.push(end);
  // Cada tramo dura según su largo; las paradas toman tiempo aparte.
  const rests = points.map((_, i) => (i > 0 && i < points.length - 1 && r.chance(stops) ? r.range(8, 22) : 0));
  const legs = points.slice(1).map((p, i) => dist(points[i]!, p) + 1);
  const resting = Math.min(rests.reduce((a, b) => a + b, 0), D * 0.45);
  const share = resting / (rests.reduce((a, b) => a + b, 0) || 1);
  const pace = (D - resting) / legs.reduce((a, b) => a + b, 0);
  const starts: number[] = [];
  let clock = 0;
  legs.forEach((leg, i) => {
    starts.push(clock);
    clock += leg * pace + rests[i + 1]! * share;
  });
  const P = (i: number) => points[clamp(i, 0, points.length - 1)]!;
  const onPath: Motion = (t) => {
    const i = Math.max(0, starts.findLastIndex((s) => t >= s));
    const u = clamp((t - starts[i]!) / (legs[i]! * pace));
    // Frena antes de una parada y arranca suave después.
    const m0 = rests[i] ? 0 : 1;
    const m1 = rests[i + 1] ? 0 : 1;
    const s = clamp((m0 + m1 - 2) * u ** 3 + (3 - 2 * m0 - m1) * u * u + m0 * u);
    const [a, b, d, e] = [P(i - 1), P(i), P(i + 1), P(i + 2)];
    const spline = (p: number, q: number, v: number, z: number) => 0.5 * (2 * q + (v - p) * s + (2 * p - 5 * q + 4 * v - z) * s * s + (3 * q - p - 3 * v + z) * s ** 3);
    const slope = (p: number, q: number, v: number, z: number) => 0.5 * (v - p + 2 * (2 * p - 5 * q + 4 * v - z) * s + 3 * (3 * q - p - 3 * v + z) * s * s);
    return { x: spline(a.x, b.x, d.x, e.x), y: spline(a.y, b.y, d.y, e.y), a: Math.atan2(slope(a.y, b.y, d.y, e.y), slope(a.x, b.x, d.x, e.x)) };
  };
  const [last, before] = [onPath(D), onPath(D - 1)];
  const away = Math.max(speed, Math.hypot(last.x - before.x, last.y - before.y));
  // Pasado el borde sigue derecho.
  const at: Motion = (t) => (t <= D ? onPath(t) : { a: before.a, x: last.x + Math.cos(before.a) * away * (t - D), y: last.y + Math.sin(before.a) * away * (t - D) });
  return {
    at,
    resting: (t) => {
      const i = Math.max(0, starts.findLastIndex((s) => t >= s));
      const stop = starts[i]! + legs[i]! * pace;
      return rests[i + 1] ? smooth((t - stop) / 2) * smooth(((starts[i + 1] ?? D) - t) / 2) : 0;
    },
  };
}

/** Rumbo a partir del desplazamiento, para trayectorias definidas solo por su posición. */
export const heading = (where: (t: number) => Point): Motion => (t) => {
  const [p, q] = [where(t - 0.25), where(t + 0.25)];
  return { ...where(t), a: Math.atan2(q.y - p.y, q.x - p.x) };
};

/** Vuelo libre alrededor de un centro: suma de ondas que no coinciden nunca. */
export function weave(r: Random, center: (t: number) => Point, rx: number, ry: number, pace = 1): (t: number) => Point {
  const w = [r.range(0.13, 0.22), r.range(0.24, 0.36), r.range(0.13, 0.22), r.range(0.24, 0.36)].map((v) => v * pace * r.sign());
  const p = w.map(() => r.range(0, 6.28));
  return (t) => {
    const c = center(t);
    return { x: c.x + rx * (0.65 * Math.sin(w[0]! * t + p[0]!) + 0.35 * Math.sin(w[1]! * t + p[1]!)), y: c.y + ry * (0.65 * Math.sin(w[2]! * t + p[2]!) + 0.35 * Math.sin(w[3]! * t + p[3]!)) };
  };
}

export const orbit = (center: (t: number) => Point, rx: number, speed: number, phase: number, squash = 0.4) => (t: number) => {
  const c = center(t);
  return { x: c.x + Math.cos(t * speed + phase) * rx, y: c.y + Math.sin(t * speed + phase) * rx * squash, front: Math.sin(t * speed + phase) > 0 };
};

export const between = (a: Point, b: Point, k: number): Point => ({ x: mix(a.x, b.x, k), y: mix(a.y, b.y, k) });

type Slot = readonly [back: number, side: number];
export const FORMATIONS = {
  cuña: (i: number): Slot => [Math.ceil(i / 2), (i % 2 ? 1 : -1) * Math.ceil(i / 2)],
  columna: (i: number): Slot => [i * 1.3, 0],
  línea: (i: number): Slot => [0, (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 1.2],
  rombo: (i: number): Slot => ([[0, 0], [1, 1], [1, -1], [2, 0], [3, 1], [3, -1], [4, 0], [5, 1], [5, -1]] as const)[i % 9]!,
  abierta: (i: number): Slot => [(i * 2.7) % 4.1, ((i * 3.9) % 7) - 3.5],
} satisfies Record<string, (i: number) => Slot>;
export type Formation = keyof typeof FORMATIONS;

/** Naves que siguen a una guía y cambian de formación en cada fase. */
export function squad(c: Scene, leader: Motion, n: number, gap: number, shapes: readonly Formation[] = ['cuña', 'columna', 'línea', 'rombo', 'abierta']): Motion[] {
  const { r, D } = c;
  const count = Math.max(2, Math.ceil(D / 28));
  const plan: Formation[] = [];
  for (let i = 0; i < count; i++) plan.push(r.pick(shapes.length > 1 ? shapes.filter((s) => s !== plan.at(-1)) : shapes));
  const span = D / count;
  return Array.from({ length: n }, (_, i) => {
    const phase = r.range(0, 6.28);
    return (t: number) => {
      const step = clamp(Math.floor(t / span), 0, count - 1);
      const k = smooth((t - step * span) / 7);
      const [now, was] = [FORMATIONS[plan[step]!](i), FORMATIONS[plan[Math.max(0, step - 1)]!](i)];
      const back = mix(was[0], now[0], k) * gap;
      const side = mix(was[1], now[1], k) * gap + Math.sin(t * 0.5 + phase) * 0.8;
      const p = leader(t - 0.02);
      return { x: p.x - Math.cos(p.a) * back - Math.sin(p.a) * side, y: p.y - Math.sin(p.a) * back * 0.9 + Math.cos(p.a) * side * TILT, a: p.a };
    };
  });
}

export interface ShipLook {
  /** Color de las luces y la estela. */
  light: RGB;
  /** Largo de la estela, en segundos. */
  wake?: number;
  /** Disolución: 1 entera, 0 invisible. */
  a?: number;
  /** Luminosidad del casco: menos de 1 la aleja. */
  shade?: number;
  /** Desfase del parpadeo. */
  beat?: number;
}

const turnOf = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Nave en vuelo: estela, casco inclinado en las curvas, motores y luces de posición. */
export function fly(p: Paint, m: Model, motion: Motion, t: number, { light, wake = 2.2, a = 1, shade = 1, beat = 0 }: ShipLook): Pose {
  const now = motion(t);
  if (a <= 0) return now;
  const reach = m.radius + wake * 14;
  if (now.x < -reach || now.y < -reach || now.x > p.w + reach || now.y > p.h + reach) return now;
  const bank = clamp(turnOf(motion(t - 0.6).a, motion(t + 0.6).a) * 1.3, -0.95, 0.95);
  const jets = m.engines.map((e) => project(e, now.a));
  const before = motion(t - 0.5);
  const thrust = clamp(Math.hypot(now.x - before.x, now.y - before.y) / 2.2);
  const steps = Math.ceil(wake * 9);
  for (let i = steps; i > 0 && thrust > 0.05; i--) {
    const q = motion(t - (i / steps) * wake);
    const k = 1 - i / steps;
    for (const e of m.engines) {
      const j = project(e, q.a);
      p.mist(q.x + j.x, q.y + j.y, light, a * thrust * k * k * 0.75);
    }
  }
  const size = Math.max(1.6, m.radius * 0.17);
  for (const j of jets) p.glow(now.x + j.x, now.y + j.y, size * (1.1 + thrust), light, a * shade * (0.25 + 0.6 * thrust) * (0.85 + 0.15 * Math.sin(t * 17 + beat)));
  p.blit(spriteOf(m, now.a, bank), now.x, now.y, a, shade);
  m.lamps.forEach((l, i) => {
    if ((t * 0.8 + beat + i * 0.37) % 1 > 0.16) return;
    const q = project(l, now.a);
    p.glow(now.x + q.x, now.y + q.y, 2.6, light, a * 0.8);
    p.put(now.x + q.x, now.y + q.y, [255, 255, 255], a >= 1 ? 1 : 0.6);
  });
  return now;
}
