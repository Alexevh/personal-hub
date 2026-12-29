import { CATALOG, typeOf, type CosmicType } from './catalog';
import { hash, random } from './random';

/** Perillas del sistema. Tiempos en segundos. */
export const COSMOS = {
  /** Uno por vez. Con 2 o más, `compatible` decide cuáles conviven. */
  maxActive: 1,
  /** Entre el comienzo de uno y el del siguiente, dure lo que dure. */
  gap: [4 * 60, 12 * 60],
  /** Al abrir el mapa sin nada en curso. */
  first: [20, 75],
  /** Al volver después de una ausencia, si ya tocaba uno. */
  back: [5, 40],
  /** Tipos recientes que no se repiten. */
  memory: 14,
  /** Parte de los hitos que se celebran con un acontecimiento. */
  milestoneChance: 0.5,
} as const;

export const MIN_DURATION = 60;
export const MAX_DURATION = 15 * 60;

export interface Plan {
  type: CosmicType;
  /** Segundos. */
  duration: number;
  /** Zona del mapa, de 0 a 1. */
  spot: { x: number; y: number };
}
export interface Occurrence {
  type: string;
  seed: number;
  /** Hora de comienzo, en milisegundos. */
  start: number;
  duration: number;
  /** Planeta de origen, si celebra un hito. */
  home?: string;
}
export interface Agenda {
  active: Occurrence[];
  recent: string[];
  nextAt: number;
  seenAt: number;
}

const TOTAL = CATALOG.reduce((sum, t) => sum + t.weight, 0);

/** Todo sale de la semilla: qué ocurre, cuánto dura y dónde. Con `forced`, solo se fija el tipo. */
export function planOf(seed: number, forced?: string): Plan {
  const r = random(seed);
  let pick = r() * TOTAL;
  const drawn = CATALOG.find((t) => (pick -= t.weight) < 0) ?? CATALOG[0]!;
  // De 1 a 15 minutos; siete de cada diez, entre 2 y 8.
  const kind = r();
  const minutes = kind < 0.12 ? r.range(1, 2) : kind < 0.82 ? r.range(2, 8) : r.range(8, 15);
  return { type: (forced && typeOf(forced)) || drawn, duration: Math.round(minutes * 60), spot: { x: r.range(0.18, 0.82), y: r.range(0.2, 0.8) } };
}
/** Semilla de la apariencia, separada de la que decide el tipo. */
export const lookOf = (seed: number) => Math.floor(hash(seed, 77) * 2 ** 31);

export const endOf = (o: Occurrence) => o.start + o.duration * 1000;

export function compatible(plan: Plan, active: Occurrence[]): boolean {
  if (active.length >= COSMOS.maxActive) return false;
  return active.every((o) => {
    const other = planOf(o.seed, o.type);
    if (plan.type.legendary || other.type.legendary) return false;
    if (plan.type.family === other.type.family || (plan.type.wide && other.type.wide)) return false;
    return plan.type.wide || other.type.wide || Math.hypot(plan.spot.x - other.spot.x, plan.spot.y - other.spot.y) > 0.35;
  });
}

export const emptyAgenda = (now: number, seed: number): Agenda => ({ active: [], recent: [], nextAt: now + random(seed).range(...COSMOS.first) * 1000, seenAt: now });

/**
 * Un paso del programa. No hay cola: si el mapa estuvo oculto, lo que terminó desaparece, lo vigente sigue por
 * donde iría y el próximo se vuelve a sortear. `seed` cambia en cada paso; `milestone` es el planeta a celebrar.
 */
export function advance(agenda: Agenda, now: number, seed: number, milestone?: string): Agenda {
  const active = agenda.active.filter((o) => now < endOf(o) && now >= o.start).slice(0, COSMOS.maxActive);
  const r = random(seed);
  const next: Agenda = { ...agenda, active, seenAt: now };
  const away = now - agenda.seenAt > 5000 || now < agenda.seenAt;
  if (away && (agenda.nextAt < now || agenda.nextAt - now > COSMOS.gap[1] * 1000)) next.nextAt = now + r.range(...COSMOS.back) * 1000;
  if (!milestone && now < next.nextAt) return next;

  for (let i = 0; i < 160 && active.length < COSMOS.maxActive; i++) {
    const candidate = r.seed();
    const plan = planOf(candidate);
    if (milestone ? !plan.type.fromPlanet : agenda.recent.includes(plan.type.id)) continue;
    if (!compatible(plan, active)) continue;
    next.active = [...active, { type: plan.type.id, seed: candidate, start: now, duration: plan.duration, ...(milestone ? { home: milestone } : {}) }];
    next.recent = [plan.type.id, ...agenda.recent.filter((id) => id !== plan.type.id)].slice(0, COSMOS.memory);
    next.nextAt = now + r.range(...COSMOS.gap) * 1000;
    return next;
  }
  // No hay lugar ahora: el turno pasa a más adelante. Un hito que no entra no se guarda.
  if (now >= next.nextAt) next.nextAt = now + r.range(30, 90) * 1000;
  return next;
}
