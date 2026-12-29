import { rgb, type RGB } from '../planets/render';
import { cloudTile, TILE, type Paint } from './paint';
import { clamp, hash, random, smooth } from './random';
import type { Point } from './motion';

let tile: Float32Array | undefined;
/** Una sola textura de nubes para todos los fenómenos: cada uno la recorre a su manera. */
export const haze = (x: number, y: number): number => {
  tile ??= cloudTile(20260);
  return tile[((Math.floor(y) % TILE) + TILE) % TILE * TILE + (((Math.floor(x) % TILE) + TILE) % TILE)]!;
};

export const WHITE: RGB = [255, 255, 255];
const FIRE = ['#fff4c8', '#ffd060', '#f07828', '#a03020', '#4c3438'].map(rgb);

/** Bola de fuego con destello, onda, chispas y humo. `t` en segundos desde el estallido. */
export function blast(p: Paint, x: number, y: number, t: number, seed: number, size: number): void {
  if (t < 0 || t > 5) return;
  if (t < 0.5) p.glow(x, y, size * 3.2, FIRE[0]!, 1 - t * 2);
  p.ring(x, y, size * (0.6 + t * 1.9), 1, FIRE[1]!, 0.7 * (1 - t / 1.8), 0.62);
  const r = size * (0.5 + 0.9 * smooth(t / 1.4));
  const heat = t / 3.2;
  if (heat < 1) {
    for (let j = -Math.ceil(r); j <= r; j++) {
      for (let i = -Math.ceil(r); i <= r; i++) {
        const d = Math.hypot(i, j) / r;
        const n = haze(i * 4 + seed * 7, j * 4 - t * 14);
        const v = 1.15 - d - heat * 0.9 + (n - 0.5) * 1.1;
        if (v > 0) p.mist(x + i, y + j - t, FIRE[clamp(Math.floor((1 - v) * 3.2 + heat * 2.4), 0, 4)]!, Math.min(1, v * 2.4));
      }
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = hash(seed, i) * 6.28;
    const v = size * (0.7 + 1.6 * hash(seed, i, 1));
    const life = 1.5 + 3 * hash(seed, i, 2);
    const s = 1 - Math.exp(-t * 1.1);
    if (t < life) p.mist(x + Math.cos(a) * v * s * 1.8, y + Math.sin(a) * v * s * 1.2, t < life * 0.4 ? FIRE[1]! : FIRE[2]!, 1 - t / life);
  }
}

/** Disparo que viaja de un punto a otro. `u` de 0 a 1. */
export function bolt(p: Paint, a: Point, b: Point, u: number, c: RGB, length = 9): void {
  if (u < 0 || u > 1) return;
  const d = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const back = Math.max(0, u - length / d);
  p.line(a.x + (b.x - a.x) * back, a.y + (b.y - a.y) * back, a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, c, 0.2, 1);
  p.glow(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 3.4, c, 0.8);
}

/** Haz continuo con pulsos que lo recorren. */
export function beam(p: Paint, a: Point, b: Point, t: number, c: RGB, k: number, speed = 1): void {
  if (k <= 0.02) return;
  p.line(a.x, a.y, b.x, b.y, c, 0.28 * k);
  for (let i = 0; i < 3; i++) {
    const u = (((t * 0.4 * speed + i / 3) % 1) + 1) % 1;
    p.glow(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 3, c, 0.9 * k);
  }
}

/** Cono de luz, para faros, reflectores y proyectores. */
export function cone(p: Paint, x: number, y: number, angle: number, width: number, reach: number, c: RGB, k: number, squash = 1): void {
  if (k <= 0.02) return;
  for (let d = 3; d < reach; d++) {
    const half = d * width;
    const f = k * (1 - d / reach) ** 1.3;
    for (let s = -half; s <= half; s++) {
      const e = 1 - Math.abs(s) / (half + 0.8);
      p.mist(x + Math.cos(angle) * d - Math.sin(angle) * s, y + (Math.sin(angle) * d + Math.cos(angle) * s) * squash, c, f * (0.35 + 0.65 * e));
    }
  }
}

interface Field {
  at: number;
  /** Mitad del ancho y del alto. */
  w: number;
  h: number;
  tone: Uint8Array;
  alpha: Float32Array;
}
const fields = new Map<number, Field>();
const FIELD_RATE = 5;

/**
 * Nube grande que cambia despacio: se calcula cinco veces por segundo y se pinta en cada cuadro.
 * `fill` escribe tono y opacidad de cada punto; `id` distingue una nube de otra.
 */
export function field(p: Paint, id: number, x: number, y: number, rx: number, ry: number, tones: readonly RGB[], k: number, t: number, fill: (f: Field, t: number) => void): void {
  if (k <= 0.02) return;
  const [w, h] = [Math.ceil(rx), Math.ceil(ry)];
  // Cada nube en su turno, para no juntar el trabajo en un mismo cuadro.
  const at = Math.floor(t * FIELD_RATE + hash(id));
  let f = fields.get(id);
  if (!f || f.at !== at || Math.abs(f.w - w) > 2 || Math.abs(f.h - h) > 2) {
    const size = (w * 2 + 1) * (h * 2 + 1);
    f = { at, w, h, tone: f?.tone.length === size ? f.tone.fill(0) : new Uint8Array(size), alpha: f?.alpha.length === size ? f.alpha.fill(0) : new Float32Array(size) };
    fill(f, t);
    fields.delete(id);
    fields.set(id, f);
    if (fields.size > 8) fields.delete(fields.keys().next().value!);
  }
  const [x0, y0] = [Math.round(x) - f.w, Math.round(y) - f.h];
  for (let j = 0, i = 0; j <= f.h * 2; j++) for (let q = 0; q <= f.w * 2; q++, i++) if (f.alpha[i]! > 0) p.mist(x0 + q, y0 + j, tones[f.tone[i]!]!, f.alpha[i]! * k);
}

/** Banco de nubes con volumen: `tones` va de la sombra a la luz, que llega de donde llega a los planetas. */
export function cloud(p: Paint, x: number, y: number, rx: number, ry: number, tones: readonly RGB[], k: number, t: number, seed: number, look: { cover?: number; flow?: number; grain?: number; twist?: number } = {}): void {
  const { cover = 0.5, flow = 1, grain = 1, twist = 0 } = look;
  const [ox, oy] = [hash(seed) * TILE, hash(seed, 1) * TILE];
  field(p, seed, x, y, rx, ry, tones, k, t, (f, at) => {
    const wide = f.w * 2 + 1;
    for (let j = -f.h, i = 0; j <= f.h; j++) {
      for (let q = -f.w; q <= f.w; q++, i++) {
        const d = (q / rx) ** 2 + (j / ry) ** 2;
        if (d >= 1) continue;
        // El remolino gira más cerca del centro.
        const a = twist * (1 - d);
        const [c, s] = twist ? [Math.cos(a), Math.sin(a)] : [1, 0];
        const [px, py] = [q * c - j * s, q * s + j * c];
        const n = haze(px * grain + ox + at * flow, py * grain * 1.3 + oy) * 0.64 + haze(px * grain * 2.1 - at * flow * 0.7 + oy, py * grain * 2.3 + ox + at * flow * 0.3) * 0.36;
        f.alpha[i] = Math.max(0, ((n - 0.5) * 2.7 + cover - 0.12 + (1 - d) * 0.42) * Math.min(1, (1 - d) * 2.6));
      }
    }
    // Relieve: se aclara la cara que mira a la luz y se oscurece la que tapa el propio cuerpo.
    for (let j = 0, i = 0; j <= f.h * 2; j++) {
      for (let q = 0; q < wide; q++, i++) {
        const density = f.alpha[i]!;
        if (density <= 0.04) continue;
        const lit = j >= 4 && q >= 4 ? density - f.alpha[i - 4 * wide - 4]! : 0;
        f.tone[i] = clamp(Math.floor((density * 0.52 + 0.06 + lit * 0.85) * tones.length), 0, tones.length - 1);
      }
    }
    for (let i = 0; i < f.alpha.length; i++) f.alpha[i] = f.alpha[i]! <= 0.04 ? 0 : Math.min(0.94, f.alpha[i]! * 1.25);
  });
}

/** Boca de un portal: remolino por dentro y corona de chispas. `open` de 0 a 1. */
export function vortex(p: Paint, x: number, y: number, size: number, open: number, t: number, tones: readonly RGB[], seed: number, squash = 1, arms = 3): void {
  const r = size * open;
  if (r < 1) return;
  const ry = r * squash;
  p.glow(x, y, r * 1.9, tones[0]!, 0.42 * open, squash);
  for (let j = -Math.ceil(ry); j <= ry; j++) {
    for (let i = -Math.ceil(r); i <= r; i++) {
      const d = Math.hypot(i, j / squash) / r;
      if (d > 1) continue;
      const a = Math.atan2(j / squash, i);
      const v = Math.sin(a * arms + Math.log(d + 0.08) * 5.5 + t * 2.2) * 0.5 + 0.5;
      const n = haze(i * 3 + t * 9, j * 3 + seed);
      if (d < 0.2) p.put(x + i, y + j, [6, 6, 18]);
      else p.put(x + i, y + j, tones[clamp(Math.floor((v * 0.7 + n * 0.5 - (1 - d) * 0.3) * tones.length), 0, tones.length - 1)]!, 0.35 + 0.6 * d);
    }
  }
  p.ring(x, y, r, 1.6, tones.at(-1)!, 0.95, squash);
  for (let i = 0; i < 26; i++) {
    const life = (t * (0.35 + 0.4 * hash(seed, i)) + hash(seed, i, 1)) % 1;
    const a = hash(seed, i, 2) * 6.28 + t * 0.7 + life;
    const q = r * (1.05 + (1 - life) * 0.55);
    p.mist(x + Math.cos(a) * q, y + Math.sin(a) * q * squash, tones.at(-1)!, life * open);
  }
}

/** Rayo ramificado. */
export function lightning(p: Paint, a: Point, b: Point, seed: number, c: RGB, k: number, fork = 2): void {
  const r = random(seed);
  const n = Math.max(4, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / 7));
  let from = a;
  for (let i = 1; i <= n; i++) {
    const u = i / n;
    const jag = i === n ? 0 : 5;
    const to = { x: a.x + (b.x - a.x) * u + r.range(-jag, jag), y: a.y + (b.y - a.y) * u + r.range(-jag, jag) };
    p.line(from.x, from.y, to.x, to.y, i % 2 ? WHITE : c, k);
    p.glow(to.x, to.y, 5, c, 0.3 * k);
    if (fork && r.chance(0.3)) lightning(p, to, { x: to.x + r.range(-24, 24), y: to.y + r.range(-6, 22) }, r.seed(), c, k * 0.6, fork - 1);
    from = to;
  }
}

/** Destello de salto: una línea que se comprime en un punto. `u` de 0 a 1. */
export function jump(p: Paint, x: number, y: number, a: number, u: number, c: RGB, size: number): void {
  if (u <= 0 || u >= 1) return;
  const k = Math.sin(u * Math.PI);
  const l = size * 5 * (1 - u) * k;
  p.line(x - Math.cos(a) * l, y - Math.sin(a) * l, x + Math.cos(a) * size, y + Math.sin(a) * size, c, 0, k);
  p.glow(x, y, size * (0.8 + k), c, 0.9 * k);
  p.ring(x, y, size * (0.4 + u * 1.6), 1, WHITE, 0.6 * (1 - u), 0.62);
}
