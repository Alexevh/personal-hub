import { BAYER, type RGB } from '../planets/render';
import type { Sprite } from './models';
import { clamp } from './random';

const LEVELS = 6;

/**
 * Lienzo por software, con la técnica de los planetas: píxeles grandes y degradés por tramado.
 * Toda transparencia pasa por la misma matriz, así las luces y las nubes tienen el mismo grano.
 */
export class Paint {
  readonly image: ImageData;
  /** Presencia de lo que se dibuja: 1 entera, 0 nada. Sirve para que todo se desvanezca al final. */
  veil = 1;
  private readonly data: Uint8ClampedArray;
  private readonly words: Uint32Array;

  constructor(readonly w: number, readonly h: number, image: ImageData) {
    this.image = image;
    this.data = image.data;
    this.words = new Uint32Array(image.data.buffer);
  }

  clear(): void {
    this.words.fill(0);
  }

  put(x: number, y: number, c: RGB, a = 1): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    if (a <= 0 || !(xi >= 0 && yi >= 0 && xi < this.w && yi < this.h)) return;
    const d = this.data;
    const i = (yi * this.w + xi) * 4;
    const under = d[i + 3]! / 255;
    if (a >= 1 || !under) {
      d[i] = c[0];
      d[i + 1] = c[1];
      d[i + 2] = c[2];
      d[i + 3] = Math.min(1, a) * 255;
      return;
    }
    const rest = under * (1 - a);
    const out = a + rest;
    for (let k = 0; k < 3; k++) d[i + k] = (c[k]! * a + d[i + k]! * rest) / out;
    d[i + 3] = out * 255;
  }

  /** Punto translúcido con tramado: la unidad de luces, estelas y nubes. */
  mist(x: number, y: number, c: RGB, a: number): void {
    const xi = Math.round(x);
    const yi = Math.round(y);
    const level = Math.floor(clamp(a) * this.veil * LEVELS + BAYER[(yi & 3) * 4 + (xi & 3)]!);
    if (level > 0) this.put(xi, yi, c, level / LEVELS);
  }

  glow(x: number, y: number, r: number, c: RGB, a: number, squash = 1): void {
    if (a <= 0.02 || r < 0.5) return;
    const ry = r * squash;
    for (let j = Math.ceil(Math.max(0, y - ry)); j <= Math.min(this.h - 1, y + ry); j++) {
      for (let i = Math.ceil(Math.max(0, x - r)); i <= Math.min(this.w - 1, x + r); i++) {
        const f = 1 - Math.hypot(i - x, (j - y) / squash) / r;
        if (f > 0) this.mist(i, j, c, a * f * f);
      }
    }
  }

  line(x0: number, y0: number, x1: number, y1: number, c: RGB, from: number, to = from): void {
    const n = Math.min(900, Math.ceil(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    for (let i = 0; i <= n; i++) {
      const t = n ? i / n : 0;
      this.mist(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, c, from + (to - from) * t);
    }
  }

  ring(x: number, y: number, r: number, width: number, c: RGB, a: number, squash = 1): void {
    if (a <= 0.02 || r <= 0) return;
    const n = Math.ceil(r * 6.6);
    for (let k = -width; k <= width; k++) {
      const f = a * (1 - Math.abs(k) / (width + 1));
      let last = -1;
      for (let i = 0; i < n; i++) {
        const t = (i / n) * Math.PI * 2;
        const px = Math.round(x + Math.cos(t) * (r + k));
        const py = Math.round(y + Math.sin(t) * (r + k) * squash);
        const at = py * this.w + px;
        if (at !== last) this.mist(px, py, c, f);
        last = at;
      }
    }
  }

  /** Dibuja un modelo ya sombreado. Con `a` menor que 1 se disuelve por tramado, no por transparencia. */
  blit(s: Sprite, x: number, y: number, a = 1, light = 1): void {
    a *= this.veil;
    const x0 = Math.round(x) - s.half;
    const y0 = Math.round(y) - s.half;
    for (let j = 0, i = 0; j < s.size; j++) {
      for (let k = 0; k < s.size; k++, i += 4) {
        const kind = s.data[i + 3]!;
        if (!kind || (a < 1 && a <= BAYER[(j & 3) * 4 + (k & 3)]!)) continue;
        const f = kind === 2 ? 1 : light;
        this.put(x0 + k, y0 + j, [s.data[i]! * f, s.data[i + 1]! * f, s.data[i + 2]! * f]);
      }
    }
  }
}

/** Textura de nubes que se repite sin costura. */
export const TILE = 128;
export function cloudTile(seed: number): Float32Array {
  const out = new Float32Array(TILE * TILE);
  const s = (t: number) => t * t * (3 - 2 * t);
  for (let octave = 0, cells = 4, amp = 0.55; octave < 4; octave++, cells *= 2, amp *= 0.5) {
    const grid = Float32Array.from({ length: cells * cells }, (_, i) => {
      const h = Math.imul(i + 1 + octave * 7919, 668265263) ^ Math.imul(seed | 1, 374761393);
      const k = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((k ^ (k >>> 16)) >>> 0) / 4294967296;
    });
    const at = (x: number, y: number) => grid[(y % cells) * cells + (x % cells)]!;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const [u, v] = [(x / TILE) * cells, (y / TILE) * cells];
        const [i, j] = [Math.floor(u), Math.floor(v)];
        const [a, b] = [s(u - i), s(v - j)];
        out[y * TILE + x]! += amp * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
      }
    }
  }
  return out;
}
