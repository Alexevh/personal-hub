import { format, parseISO } from 'date-fns';
import type { StoredEvent } from '../../packages/hub-client/src/schema';
import type { Activity } from '../models/types';
import { daysBetween, shiftDay, toDay } from './days';

export const eventKey = (appId: string, id: string): string => `${appId}/${id}`;

export function toActivity(event: StoredEvent): Activity {
  const date = parseISO(event.date);
  return {
    key: eventKey(event.appId, event.id),
    appId: event.appId,
    id: event.id,
    description: event.description,
    category: event.category ?? '',
    day: toDay(date),
    time: event.date.includes('T') ? format(date, 'HH:mm') : '',
    timestamp: date.getTime(),
  };
}

/** Más recientes primero; el desempate por clave mantiene un orden estable. */
export const byNewest = (a: Activity, b: Activity): number => b.timestamp - a.timestamp || a.key.localeCompare(b.key);

export interface DayBucket {
  day: string;
  total: number;
  byApp: Record<string, number>;
}

export function bucketByDay(activity: Activity[], days: string[]): DayBucket[] {
  const buckets = new Map(days.map((day) => [day, { day, total: 0, byApp: {} } as DayBucket]));
  for (const a of activity) {
    const bucket = buckets.get(a.day);
    if (!bucket) continue;
    bucket.total++;
    bucket.byApp[a.appId] = (bucket.byApp[a.appId] ?? 0) + 1;
  }
  return [...buckets.values()];
}

export function longestStreak(days: Iterable<string>): number {
  let best = 0;
  let run = 0;
  let previous = '';
  for (const day of [...new Set(days)].sort()) {
    run = previous && daysBetween(previous, day) === 1 ? run + 1 : 1;
    best = Math.max(best, run);
    previous = day;
  }
  return best;
}

/** Racha vigente: si hoy todavía no hubo actividad, vale la que llegó hasta ayer. */
export function currentStreak(days: Iterable<string>, today: string): number {
  const active = new Set(days);
  let cursor = active.has(today) ? today : shiftDay(today, -1);
  let count = 0;
  while (active.has(cursor)) {
    count++;
    cursor = shiftDay(cursor, -1);
  }
  return count;
}
