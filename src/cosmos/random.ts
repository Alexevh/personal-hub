/** Azar con semilla: la misma semilla da siempre el mismo acontecimiento. */
export interface Random {
  (): number;
  range(from: number, to: number): number;
  int(from: number, to: number): number;
  pick<T>(list: readonly T[]): T;
  chance(p: number): boolean;
  sign(): 1 | -1;
  shuffle<T>(list: readonly T[]): T[];
  seed(): number;
}

/** Valor entre 0 y 1 para una semilla y hasta dos índices. */
export function hash(seed: number, a = 0, b = 0): number {
  let h = Math.imul(seed ^ 0x9e3779b9, 374761393) ^ Math.imul(a + 1, 668265263) ^ Math.imul(b + 1, 2147483629);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 15), 2246822519);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function random(seed: number): Random {
  let s = seed >>> 0;
  const next = (() => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }) as Random;
  next.range = (from, to) => from + next() * (to - from);
  next.int = (from, to) => Math.floor(next.range(from, to + 1));
  next.pick = (list) => list[Math.floor(next() * list.length)]!;
  next.chance = (p) => next() < p;
  next.sign = () => (next() < 0.5 ? 1 : -1);
  next.shuffle = (list) => list.map((v) => [next(), v] as const).sort((a, b) => a[0] - b[0]).map(([, v]) => v);
  next.seed = () => Math.floor(next() * 2 ** 31);
  return next;
}

export const clamp = (v: number, from = 0, to = 1) => Math.min(to, Math.max(from, v));
export const smooth = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Curva suave que nunca se repite, entre 0 y 1. Da vida a intensidades y tamaños. */
export function drift(seed: number, x: number): number {
  const i = Math.floor(x);
  return mix(hash(seed, i), hash(seed, i + 1), smooth(x - i));
}
