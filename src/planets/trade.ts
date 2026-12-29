import { shiftDay } from '../events/days';
import type { Activity } from '../models/types';

/** Etapa desde la que un planeta tiene naves mercantes (ver STAGES). */
export const TRADE_STAGE = 5;
/** Días que se miran para saber qué aplicaciones se usan juntas. */
const WINDOW_DAYS = 28;

export interface Trader {
  appId: string;
  stage: number;
  /** Integrada y con actividad reciente. Un planeta sin señales no manda ni recibe naves. */
  active: boolean;
}
export interface Partner {
  appId: string;
  /** Días con actividad en los dos planetas durante la ventana. */
  days: number;
}

/** Con quién comercia cada planeta con naves: los que tuvieron actividad los mismos días, de más a menos. */
export function tradeRoutes(traders: Trader[], activity: Activity[], today: string): Map<string, Partner[]> {
  const from = shiftDay(today, 1 - WINDOW_DAYS);
  const days = new Map<string, Set<string>>(traders.filter((t) => t.active).map((t) => [t.appId, new Set()]));
  for (const a of activity) if (a.day >= from && a.day <= today) days.get(a.appId)?.add(a.day);
  const routes = new Map<string, Partner[]>();
  for (const { appId, stage, active } of traders) {
    if (!active || stage < TRADE_STAGE) continue;
    const own = days.get(appId)!;
    const partners = [...days]
      .filter(([other]) => other !== appId)
      .map(([other, theirs]) => ({ appId: other, days: [...own].filter((d) => theirs.has(d)).length }))
      .filter((p) => p.days > 0)
      .sort((a, b) => b.days - a.days || a.appId.localeCompare(b.appId));
    if (partners.length) routes.set(appId, partners);
  }
  return routes;
}

/** Pocas y lentas: tres viajes a la vez como máximo en todo el mapa, y un minuto por tramo. */
export const MAX_SHIPS = 3;
export const LEG = 60;
const DOCK = 8;
const REST = 25;
export const CYCLE = LEG * 2 + DOCK + REST;

export interface Trip {
  from: string;
  to: string;
  /** Avance de 0 (origen) a 1 (destino). */
  at: number;
  /** 1 a la ida, -1 a la vuelta, 0 amarrada en el destino. */
  heading: 1 | -1 | 0;
}

const ease = (t: number) => t * t * (3 - 2 * t);

function draw(seed: string): number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 1274126177);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

/** Naves de viaje en un instante. Sale todo del reloj, sin estado: el mapa y las órbitas siempre coinciden. */
export function tripsAt(routes: Map<string, Partner[]>, time: number): Trip[] {
  const origins = [...routes.keys()].sort();
  const trips: Trip[] = [];
  for (let slot = 0; slot < Math.min(MAX_SHIPS, origins.length); slot++) {
    // Cada turno tiene sus propios planetas: ninguno manda dos naves a la vez.
    const group = origins.filter((_, i) => i % MAX_SHIPS === slot);
    const clock = time + 12 + (slot * CYCLE) / MAX_SHIPS;
    const cycle = Math.floor(clock / CYCLE);
    const t = clock - cycle * CYCLE;
    if (t >= CYCLE - REST) continue;
    const from = group[cycle % group.length]!;
    const partners = routes.get(from)!;
    // Cuantos más días en común, más seguido se elige ese destino.
    let pick = draw(`${from}/${cycle}`) * partners.reduce((s, p) => s + p.days, 0);
    const to = (partners.find((p) => (pick -= p.days) < 0) ?? partners[0]!).appId;
    if (t < LEG) trips.push({ from, to, at: ease(t / LEG), heading: 1 });
    else if (t < LEG + DOCK) trips.push({ from, to, at: 1, heading: 0 });
    else trips.push({ from, to, at: 1 - ease((t - LEG - DOCK) / LEG), heading: -1 });
  }
  return trips;
}
