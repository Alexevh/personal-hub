import { getDay, parseISO } from 'date-fns';
import { dayRange, daysBetween, shiftDay } from '../events/days';
import { currentEvents, matches, measure } from '../missions/engine';
import type { Activity, Mission, Reward } from '../models/types';

/**
 * Predicción a partir del propio historial, sin servicios externos.
 *
 * Método: se simulan muchas veces los días que faltan. Cada día futuro copia un día real al azar de las últimas
 * ocho semanas, del mismo día de la semana, así se respeta el ritmo habitual. No supone que vayas a cambiar de hábitos.
 * Con menos de cuatro semanas de historial devuelve null: mejor no contestar que inventar un número.
 */
export const HISTORY_DAYS = 56;
export const MIN_DAYS = 28;
export const MIN_EVENTS = 6;
const RUNS = 400;
const MAX_AHEAD = 92;

/** Azar reproducible: el mismo día, con los mismos datos, da siempre el mismo resultado. */
function random(seed: string): () => number {
  let state = 2166136261;
  for (const c of seed) state = Math.imul(state ^ c.charCodeAt(0), 16777619);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const weekday = (day: string) => getDay(parseISO(day));

/** Días pasados agrupados por día de la semana, incluidos los que no tuvieron actividad. */
function pastDays(events: Activity[], today: string): Activity[][][] | null {
  const from = shiftDay(today, -HISTORY_DAYS);
  const history = events.filter((e) => e.day >= from && e.day < today);
  const first = history.reduce((min, e) => (e.day < min ? e.day : min), today);
  if (daysBetween(first, today) < MIN_DAYS || history.length < MIN_EVENTS) return null;
  const byDay = Map.groupBy(history, (e) => e.day);
  const pools: Activity[][][] = Array.from({ length: 7 }, () => []);
  for (const day of dayRange(first, shiftDay(today, -1))) pools[weekday(day)]!.push(byDay.get(day) ?? []);
  return pools;
}

/** Probabilidad (0 a 1) de cumplir la misión antes de que cierre el período, o null si faltan datos o no tiene cierre. */
export function missionForecast(mission: Mission, activity: Activity[], rewards: Reward[], demoApps: ReadonlySet<string>, today: string): number | null {
  const { span, events } = currentEvents(mission, activity, rewards, demoApps, today);
  if (measure(mission, events) >= mission.target) return 1;
  if (span.start > today || span.end < today || daysBetween(today, span.end) > MAX_AHEAD) return null;
  const pools = pastDays(activity.filter((a) => matches(mission, a, demoApps)), today);
  if (!pools) return null;
  // Hoy todavía puede sumar solo si no hubo actividad.
  const ahead = dayRange(events.some((e) => e.day === today) ? shiftDay(today, 1) : today, span.end).map((day) => ({ day, pool: pools[weekday(day)]! }));
  const next = random(`${mission.id}${today}`);
  let hits = 0;
  for (let run = 0; run < RUNS; run++) {
    const simulated = [...events];
    for (const { day, pool } of ahead) for (const e of pool[Math.floor(next() * pool.length)]!) simulated.push({ ...e, day });
    if (measure(mission, simulated) >= mission.target) hits++;
  }
  return hits / RUNS;
}

/** Se redondea a 5 puntos y nunca promete ni descarta: el método no da para más precisión. */
export const roundedPercent = (p: number): number => Math.min(95, Math.max(5, Math.round(p * 20) * 5));

export interface CurvePoint {
  day: string;
  /** Eventos en los siete días que terminan en `day`. */
  value: number | null;
  mean: number | null;
  /** Rango donde cae el 80 % de las simulaciones. */
  range: [number, number] | null;
}

/** Curva de actividad: `back` días reales y, si hay historial suficiente, `ahead` días proyectados. */
export function activityCurve(activity: Activity[], today: string, back = 28, ahead = 14): { points: CurvePoint[]; projected: boolean } {
  const counts = new Map<string, number>();
  for (const a of activity) if (a.day <= today) counts.set(a.day, (counts.get(a.day) ?? 0) + 1);
  const sum7 = (day: string, get: (d: string) => number) => dayRange(shiftDay(day, -6), day).reduce((s, d) => s + get(d), 0);
  const real = (d: string) => counts.get(d) ?? 0;
  const points: CurvePoint[] = dayRange(shiftDay(today, -back), today).map((day) => ({ day, value: sum7(day, real), mean: null, range: null }));
  const pools = pastDays(activity, today);
  if (!pools) return { points, projected: false };
  const last = points.at(-1)!;
  last.mean = last.value;
  last.range = [last.value!, last.value!];
  const future = dayRange(shiftDay(today, 1), shiftDay(today, ahead));
  const results: number[][] = future.map(() => []);
  const next = random(`curva${today}`);
  // Las fechas se resuelven una vez: en las simulaciones solo se suman números.
  const totals = future.map((day) => pools[weekday(day)]!.map((events) => events.length));
  const recent = dayRange(shiftDay(today, -5), today).map(real);
  for (let run = 0; run < RUNS; run++) {
    const line = [...recent];
    totals.forEach((pool, i) => {
      line.push(pool[Math.floor(next() * pool.length)]!);
      results[i]!.push(line.slice(-7).reduce((s, v) => s + v, 0));
    });
  }
  future.forEach((day, i) => {
    const sorted = results[i]!.sort((a, b) => a - b);
    const mean = sorted.reduce((s, v) => s + v, 0) / RUNS;
    points.push({ day, value: null, mean: Math.round(mean * 10) / 10, range: [sorted[Math.floor(RUNS * 0.1)]!, sorted[Math.floor(RUNS * 0.9)]!] });
  });
  return { points, projected: true };
}
