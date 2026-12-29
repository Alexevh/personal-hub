import { daysBetween } from '../events/days';
import type { Activity, Reward } from '../models/types';
import { MILESTONE, PROJECT_DONE } from '../planets/colony';
import { hash } from './random';
import { COSMOS } from './schedule';

const KEY = 'personal-hub:hitos-vistos';

export interface Feat {
  key: string;
  appId: string;
}
/** Hitos de ayer u hoy: misiones cumplidas y logros de las apps. */
export function recentFeats(rewards: Reward[], activity: Activity[], today: string): Feat[] {
  const fresh = (day: string) => Math.abs(daysBetween(day, today)) <= 1;
  return [
    ...rewards.filter((r) => r.eventKeys.length && fresh(r.awardedAt.slice(0, 10))).map((r) => ({ key: `m:${r.key}`, appId: r.eventKeys[0]!.split('/')[0]! })),
    ...activity.filter((a) => (a.category === MILESTONE || a.category === PROJECT_DONE) && fresh(a.day)).map((a) => ({ key: `h:${a.key}`, appId: a.appId })),
  ];
}
/** No todos se celebran: lo decide el propio hito, siempre igual. */
export const celebrates = ({ key }: Feat) => hash([...key].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619), 2166136261)) < COSMOS.milestoneChance;

/** El último hito nuevo para celebrar, si hay. Cada uno se mira una sola vez. */
export function takeFeat(feats: Feat[]): Feat | undefined {
  try {
    const stored = localStorage.getItem(KEY);
    const seen = new Set(JSON.parse(stored ?? '[]') as string[]);
    const news = feats.filter((f) => !seen.has(f.key));
    if (stored !== null && !news.length) return undefined;
    localStorage.setItem(KEY, JSON.stringify([...feats.map((f) => f.key)]));
    // La primera vez solo se toma nota de lo que ya había.
    return stored === null ? undefined : news.filter(celebrates).at(-1);
  } catch {
    return undefined;
  }
}
