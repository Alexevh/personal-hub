import type { Activity, Reward } from '../models/types';

/**
 * Desarrollo de cada planeta. Solo mira lo que mide el hub (eventos y misiones), no el XP propio de cada app:
 * cada una tiene su escala y no serían comparables.
 */
const POINTS_PER_EVENT = 10;
/** Tope diario, para que una importación masiva o registrar de más no construya un imperio en una tarde. */
const MAX_EVENTS_PER_DAY = 5;

export const STAGES = [
  { from: 0, name: 'Sin colonizar', improvement: '' },
  { from: 10, name: 'Puesto de avanzada', improvement: 'Primeras luces' },
  { from: 100, name: 'Colonia', improvement: 'Satélite' },
  { from: 300, name: 'Mundo habitado', improvement: 'Ciudades' },
  { from: 700, name: 'Puerto espacial', improvement: 'Estación orbital' },
  { from: 1500, name: 'Potencia comercial', improvement: 'Naves mercantes' },
  { from: 3000, name: 'Capital del sector', improvement: 'Anillo orbital' },
] as const;

export interface Colony {
  points: number;
  /** Índice en STAGES. Cada etapa suma una mejora visible y conserva las anteriores. */
  stage: number;
  name: string;
  population: number;
  improvements: string[];
  next: { improvement: string; into: number; needed: number } | null;
}

export function colonyOf(appId: string, activity: Activity[], rewards: Reward[], today: string): Colony {
  const perDay = new Map<string, number>();
  for (const a of activity) if (a.appId === appId && a.day <= today) perDay.set(a.day, (perDay.get(a.day) ?? 0) + 1);
  let points = 0;
  for (const count of perDay.values()) points += Math.min(count, MAX_EVENTS_PER_DAY) * POINTS_PER_EVENT;
  for (const r of rewards) if (r.eventKeys.some((k) => k.startsWith(`${appId}/`))) points += r.xp;
  const stage = STAGES.findLastIndex((s) => points >= s.from);
  const next = STAGES[stage + 1];
  return {
    points,
    stage,
    name: STAGES[stage]!.name,
    population: Math.round(points ** 1.6 * 100),
    improvements: STAGES.slice(1, stage + 1).map((s) => s.improvement),
    next: next ? { improvement: next.improvement, into: points - STAGES[stage]!.from, needed: next.from - STAGES[stage]!.from } : null,
  };
}

export function formatPopulation(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('es', { maximumFractionDigits: 1 })} millones`;
  return n.toLocaleString('es');
}
