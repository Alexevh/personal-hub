import { daysBetween, shiftDay } from '../events/days';
import type { Activity } from '../models/types';

/**
 * Desarrollo de cada planeta. Cuenta la constancia y no la cantidad: una app donde se anota todo a diario
 * no le saca ventaja a otra que se usa una vez por semana. El planeta nunca se reinicia.
 * Puntos del primer, segundo y tercer día con actividad de cada semana. Los demás no suman.
 */
const DAY_POINTS = [20, 10, 5];

/**
 * Pensadas para un año: con uso diario las naves llegan hacia septiembre y el anillo, el segundo año.
 * Con uso semanal, la estación llega hacia octubre.
 */
export const STAGES = [
  { from: 0, name: 'Sin colonizar', improvement: '' },
  { from: 20, name: 'Puesto de avanzada', improvement: 'Primeras luces' },
  { from: 120, name: 'Colonia', improvement: 'Satélite' },
  { from: 350, name: 'Mundo habitado', improvement: 'Ciudades' },
  { from: 700, name: 'Puerto espacial', improvement: 'Estación orbital' },
  { from: 1200, name: 'Potencia comercial', improvement: 'Naves mercantes' },
  { from: 2400, name: 'Capital del sector', improvement: 'Anillo orbital' },
] as const;

/** Categorías que dejan un monumento. `proyecto` además da por terminado el proyecto de la app. */
export const MILESTONE = 'hito';
export const PROJECT_DONE = 'proyecto';

const MEDALS = [
  { from: 0.75, medal: 'oro' },
  { from: 0.5, medal: 'plata' },
  { from: 0.25, medal: 'bronce' },
] as const;
/** Con menos semanas que estas, el año en que empezó una app no se evalúa. */
const MIN_WEEKS = 8;

export type Medal = (typeof MEDALS)[number]['medal'];
export interface Monument {
  year: number;
  /** Por la constancia de un año cerrado, o por un logro: uno por año como máximo. */
  kind: Medal | 'logro';
  title: string;
}
export interface Colony {
  points: number;
  /** Índice en STAGES. Cada etapa suma una mejora visible y conserva las anteriores. */
  stage: number;
  name: string;
  population: number;
  improvements: string[];
  next: { improvement: string; into: number; needed: number } | null;
  monuments: Monument[];
  /** Semanas con actividad del año en curso, sobre las que van. */
  year: { active: number; weeks: number };
  /** La app dio por cumplido su proyecto: dejar de registrar no es abandono. */
  finished: boolean;
}

const mondayOf = (day: string) => shiftDay(day, -((new Date(`${day}T12:00`).getDay() + 6) % 7));
/** Una semana es del año en que cae su jueves: ninguna cuenta en dos. */
const yearOfWeek = (monday: string) => Number(shiftDay(monday, 3).slice(0, 4));

export function colonyOf(appId: string, activity: Activity[], today: string): Colony {
  const own = activity.filter((a) => a.appId === appId && a.day <= today);
  const weeks = new Map<string, number>();
  for (const day of new Set(own.map((a) => a.day))) {
    const monday = mondayOf(day);
    weeks.set(monday, (weeks.get(monday) ?? 0) + 1);
  }
  let points = 0;
  for (const days of weeks.values()) points += DAY_POINTS.slice(0, days).reduce((a, b) => a + b, 0);

  // Semanas activas y transcurridas de cada año, desde el primer registro.
  const years = new Map<number, { active: number; weeks: number }>();
  const thisWeek = mondayOf(today);
  const first = [...weeks.keys()].sort()[0];
  if (first) {
    for (let i = 0, n = daysBetween(first, thisWeek) / 7; i <= n; i++) {
      const monday = shiftDay(first, i * 7);
      const year = yearOfWeek(monday);
      const count = years.get(year) ?? { active: 0, weeks: 0 };
      years.set(year, { active: count.active + (weeks.has(monday) ? 1 : 0), weeks: count.weeks + 1 });
    }
  }
  const currentYear = yearOfWeek(thisWeek);
  const monuments: Monument[] = [];
  for (const [year, { active, weeks: total }] of years) {
    if (year >= currentYear || total < MIN_WEEKS) continue;
    const medal = MEDALS.find((m) => active / total >= m.from)?.medal;
    if (medal) monuments.push({ year, kind: medal, title: `${active} de ${total} semanas activas` });
  }
  const achieved = own.filter((a) => a.category === MILESTONE || a.category === PROJECT_DONE).sort((a, b) => a.day.localeCompare(b.day));
  for (const a of achieved) {
    const year = Number(a.day.slice(0, 4));
    if (!monuments.some((m) => m.kind === 'logro' && m.year === year)) monuments.push({ year, kind: 'logro', title: a.description });
  }
  monuments.sort((a, b) => a.year - b.year);

  const stage = STAGES.findLastIndex((s) => points >= s.from);
  const next = STAGES[stage + 1];
  return {
    points,
    stage,
    name: STAGES[stage]!.name,
    population: Math.round(points ** 1.6 * 100),
    improvements: STAGES.slice(1, stage + 1).map((s) => s.improvement),
    next: next ? { improvement: next.improvement, into: points - STAGES[stage]!.from, needed: next.from - STAGES[stage]!.from } : null,
    monuments,
    year: years.get(currentYear) ?? { active: 0, weeks: 0 },
    finished: own.some((a) => a.category === PROJECT_DONE),
  };
}

export function formatPopulation(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toLocaleString('es', { maximumFractionDigits: 1 })} millones`;
  return n.toLocaleString('es');
}
