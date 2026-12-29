import { describe, expect, it } from 'vitest';
import { CATALOG, perform, typeOf } from '../src/cosmos/catalog';
import { celebrates, recentFeats } from '../src/cosmos/milestones';
import { Paint } from '../src/cosmos/paint';
import { advance, COSMOS, emptyAgenda, endOf, MAX_DURATION, MIN_DURATION, planOf, type Agenda, type Occurrence } from '../src/cosmos/schedule';
import { STORIES } from '../src/cosmos/stories';
import { sceneOf } from '../src/cosmos/useCosmos';
import type { Activity } from '../src/models/types';

const T0 = 1_800_000_000_000;
const stage = { w: 520, h: 360, planets: [{ id: 'fitness', x: 60, y: 45, r: 19 }, { id: 'lectura', x: 200, y: 50, r: 19 }, { id: 'finanzas', x: 130, y: 145, r: 19 }] };
const paint = () => new Paint(260, 180, { width: 260, height: 180, data: new Uint8ClampedArray(260 * 180 * 4) } as unknown as ImageData);
const ink = (p: Paint) => {
  const d = p.image.data;
  let n = 0;
  let sum = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i]) [n, sum] = [n + 1, (sum * 31 + i + d[i - 1]! + d[i - 2]! + d[i - 3]!) % 1e9];
  return { n, sum };
};
const occurrence = (type: string, seed: number, home?: string): Occurrence => ({ type, seed, start: T0, duration: planOf(seed, type).duration, ...(home ? { home } : {}) });
/** Deja correr el mapa abierto y devuelve todo lo que ocurrió. */
function watch(hours: number, seed: number, step = 4000) {
  let agenda = emptyAgenda(T0, seed);
  const all: Occurrence[] = [];
  let crowded = 0;
  for (let now = T0, i = 0; now < T0 + hours * 3.6e6; now += step, i++) {
    agenda = advance(agenda, now, seed * 1_000_003 + i);
    for (const o of agenda.active) if (!all.includes(o)) all.push(o);
    if (agenda.active.length > COSMOS.maxActive || (agenda.active.length > 1 && agenda.active.some((o) => typeOf(o.type)!.legendary))) crowded++;
  }
  expect(crowded, 'momentos por encima del límite').toBe(0);
  return all;
}

describe('catálogo', () => {
  it('ofrece al menos treinta tipos distintos en cuatro familias', () => {
    expect(new Set(CATALOG.map((t) => t.id)).size).toBe(CATALOG.length);
    expect(new Set(CATALOG.map((t) => t.make)).size).toBe(CATALOG.length);
    expect(CATALOG.length).toBeGreaterThanOrEqual(30);
    expect(new Set(CATALOG.map((t) => t.family)).size).toBe(4);
  });
  it('cada tipo tiene su texto, breve y sin sobrantes', () => {
    expect(Object.keys(STORIES).sort()).toEqual(CATALOG.map((t) => t.id).sort());
    for (const text of Object.values(STORIES)) expect(text.length).toBeGreaterThan(100);
    for (const text of Object.values(STORIES)) expect(text.length).toBeLessThan(260);
  });
  it.each(CATALOG.map((t) => [t.id, t] as const))('%s: se ve, cambia, varía con la semilla y desaparece', (id, type) => {
    const [back, front] = [paint(), paint()];
    const looks = [11, 12].map((seed) => {
      const o = occurrence(id, seed, seed === 12 && type.fromPlanet ? 'finanzas' : undefined);
      const show = (t: number, draw = perform(type, sceneOf(o, stage))) => {
        back.clear();
        front.clear();
        draw(t, back, front);
        return [ink(back), ink(front)];
      };
      const frames = Array.from({ length: 12 }, (_, i) => show((o.duration * (i + 0.5)) / 12));
      expect(frames.filter(([a, b]) => a!.n + b!.n > 0).length, 'cuadros con dibujo').toBeGreaterThan(5);
      expect(new Set(frames.map((f) => JSON.stringify(f))).size, 'cuadros distintos').toBeGreaterThan(5);
      expect(show(o.duration * 0.625), 'misma semilla, mismo dibujo').toEqual(frames[7]);
      const [a, b] = show(o.duration + 0.01);
      expect(a!.n + b!.n, 'al terminar').toBe(0);
      const [c, d] = show(o.duration - 0.15);
      expect(c!.n + d!.n, 'se desvanece').toBeLessThan(40);
      return JSON.stringify(frames);
    });
    expect(looks[0]).not.toBe(looks[1]);
  });
});

describe('duración', () => {
  const minutes = Array.from({ length: 4000 }, (_, i) => planOf(i + 1).duration / 60);
  it('va de 1 a 15 minutos y casi siempre queda entre 2 y 8', () => {
    expect(Math.min(...minutes) * 60).toBeGreaterThanOrEqual(MIN_DURATION);
    expect(Math.max(...minutes) * 60).toBeLessThanOrEqual(MAX_DURATION);
    expect(Math.min(...minutes)).toBeLessThan(1.1);
    expect(Math.max(...minutes)).toBeGreaterThan(14.5);
    const usual = minutes.filter((m) => m >= 2 && m <= 8).length / minutes.length;
    expect(usual).toBeGreaterThan(0.65);
    expect(usual).toBeLessThan(0.78);
  });
  it('un mismo tipo dura distinto cada vez', () => expect(new Set(Array.from({ length: 20 }, (_, i) => planOf(i + 1, 'cometa').duration)).size).toBeGreaterThan(15));
});

describe('programa', () => {
  it('es frecuente sin ser constante, no se repite y hay uno solo por vez', () => {
    const all = watch(40, 7);
    expect(all.length / 40).toBeGreaterThan(5);
    expect(all.length / 40).toBeLessThan(12);
    all.forEach((o, i) => expect(all.slice(Math.max(0, i - COSMOS.memory), i).map((p) => p.type)).not.toContain(o.type));
    expect(new Set(all.map((o) => o.type)).size).toBeGreaterThan(38);
    all.slice(1).forEach((o, i) => expect(o.start).toBeGreaterThanOrEqual(endOf(all[i]!)));
  });
  it('el intervalo no depende de cuánto dure el acontecimiento', () => {
    const all = watch(40, 21);
    const gaps = all.slice(1).map((o, i) => [all[i]!.duration, (o.start - all[i]!.start) / 1000] as const);
    const mean = (list: readonly (readonly [number, number])[]) => list.reduce((s, g) => s + g[1], 0) / list.length;
    const [short, long] = [gaps.filter((g) => g[0] < 300), gaps.filter((g) => g[0] >= 300)];
    expect(Math.abs(mean(short) - mean(long))).toBeLessThan(150);
  });
  const running = (duration: number): Agenda => ({ active: [{ type: 'cometa', seed: 5, start: T0, duration }], recent: ['cometa'], nextAt: T0 + 300_000, seenAt: T0 + 10_000 });
  it('al volver a la pestaña, lo vigente sigue y conserva su comienzo', () => {
    const before = running(600);
    expect(advance(before, T0 + 200_000, 1).active).toEqual(before.active);
  });
  it('al volver a la pestaña, lo terminado no está y no hay cola', () => {
    const now = T0 + 5 * 3.6e6;
    const next = advance(running(120), now, 1);
    expect(next.active).toEqual([]);
    expect(next.nextAt).toBeGreaterThan(now);
    expect(next.nextAt).toBeLessThanOrEqual(now + COSMOS.back[1] * 1000);
    const later = advance(next, next.nextAt + 1, 2);
    expect(later.active.length).toBeLessThanOrEqual(1);
  });
  it('un reloj que retrocede no deja nada trabado', () => {
    const now = T0 - 86_400_000;
    const next = advance(running(600), now, 3);
    expect(next.active).toEqual([]);
    expect(next.nextAt - now).toBeLessThanOrEqual(COSMOS.gap[1] * 1000);
  });
});

describe('hitos', () => {
  it('nacen en el planeta que los logró, con duración propia y terminan', () => {
    const next = advance({ active: [], recent: [], nextAt: T0 + 600_000, seenAt: T0 }, T0 + 1000, 9, 'finanzas');
    const [o] = next.active;
    expect(o!.home).toBe('finanzas');
    expect(typeOf(o!.type)!.fromPlanet).toBe(true);
    expect(sceneOf(o!, stage).home?.id).toBe('finanzas');
    expect(advance(next, endOf(o!) + 1, 10).active.filter((x) => x.start === o!.start)).toEqual([]);
  });
  it('no pasan el límite', () => {
    const full: Agenda = { active: [occurrence('cometa', 5)], recent: [], nextAt: T0 + 900_000, seenAt: T0 };
    expect(advance(full, T0 + 1000, 1, 'finanzas').active.map((o) => o.type)).toEqual(['cometa']);
  });
  it('se celebra una parte, siempre la misma, y solo lo reciente', () => {
    const feats = Array.from({ length: 400 }, (_, i) => ({ key: `h:finanzas/meta-${i}`, appId: 'finanzas' }));
    const share = feats.filter(celebrates).length / feats.length;
    expect(share).toBeGreaterThan(0.38);
    expect(share).toBeLessThan(0.62);
    expect(feats.map(celebrates)).toEqual(feats.map(celebrates));
    const act = (key: string, day: string, category: string) => ({ key, day, category, appId: 'finanzas' }) as Activity;
    expect(recentFeats([], [act('a', '2026-12-29', 'hito'), act('b', '2026-12-01', 'hito'), act('c', '2026-12-29', 'habito')], '2026-12-29').map((f) => f.key)).toEqual(['h:a']);
  });
});
