import { endOfMonth, endOfWeek, getISOWeek, getISOWeekYear, parseISO } from 'date-fns';
import { longestStreak } from '../events/activity';
import { shiftDay, toDay } from '../events/days';
import type { Activity, Mission, Reward } from '../models/types';

export interface PeriodSpan {
  key: string;
  start: string;
  end: string;
}

const FAR = '9999-12-31';

/** Período al que pertenece un día, o null si la misión de rango no lo incluye. Las semanas van de lunes a domingo. */
export function periodFor(mission: Mission, day: string): PeriodSpan | null {
  const date = parseISO(day);
  switch (mission.period) {
    case 'daily':
      return { key: day, start: day, end: day };
    case 'weekly': {
      const end = toDay(endOfWeek(date, { weekStartsOn: 1 }));
      const week = String(getISOWeek(date)).padStart(2, '0');
      return { key: `${getISOWeekYear(date)}-S${week}`, start: shiftDay(end, -6), end };
    }
    case 'monthly':
      return { key: day.slice(0, 7), start: `${day.slice(0, 7)}-01`, end: toDay(endOfMonth(date)) };
    case 'range': {
      const span = rangeSpan(mission);
      return day >= span.start && day <= span.end ? span : null;
    }
  }
}

/** La clave es fija: cambiar las fechas de una misión única no habilita cobrarla otra vez. */
const rangeSpan = (m: Mission): PeriodSpan => ({ key: 'unica', start: m.startDate, end: m.endDate || FAR });

export function matches(mission: Mission, activity: Activity, demoApps: ReadonlySet<string>): boolean {
  // Admite varias separadas por comas: «entrenamiento, karate».
  if (mission.category && !mission.category.split(',').some((c) => c.trim() === activity.category)) return false;
  if (mission.appIds.length) return mission.appIds.includes(activity.appId);
  return mission.isDemo || !demoApps.has(activity.appId);
}

export function measure(mission: Mission, events: Activity[]): number {
  switch (mission.condition) {
    case 'event_count':
      return events.length;
    case 'active_days':
      return new Set(events.map((e) => e.day)).size;
    case 'distinct_apps':
      return new Set(events.map((e) => e.appId)).size;
    case 'streak_days':
      return longestStreak(events.map((e) => e.day));
  }
}

/** Evento -> período en el que ya se cobró, para una misión. */
function consumedEvents(missionId: string, rewards: Reward[]): Map<string, string> {
  const consumed = new Map<string, string>();
  for (const r of rewards) if (r.missionId === missionId) for (const key of r.eventKeys) consumed.set(key, r.periodKey);
  return consumed;
}

const usable = (consumed: Map<string, string>, key: string, periodKey: string) =>
  (consumed.get(key) ?? periodKey) === periodKey;

export type MissionState = 'active' | 'completed' | 'paused' | 'upcoming' | 'expired';

export interface MissionStatus {
  state: MissionState;
  current: number;
  target: number;
  span: PeriodSpan;
  /** Veces que se completó en total. */
  timesCompleted: number;
}

/** Período vigente de una misión y los eventos que ya suman en él. */
export function currentEvents(mission: Mission, activity: Activity[], rewards: Reward[], demoApps: ReadonlySet<string>, today: string) {
  const span = periodFor(mission, today) ?? rangeSpan(mission);
  const consumed = consumedEvents(mission.id, rewards);
  const events = activity.filter(
    (a) =>
      a.day >= span.start && a.day <= span.end && a.day <= today && matches(mission, a, demoApps) && usable(consumed, a.key, span.key),
  );
  return { span, events };
}

export function missionStatus(
  mission: Mission,
  activity: Activity[],
  rewards: Reward[],
  demoApps: ReadonlySet<string>,
  today: string,
): MissionStatus {
  const { span, events } = currentEvents(mission, activity, rewards, demoApps, today);
  const own = rewards.filter((r) => r.missionId === mission.id);
  let state: MissionState = 'active';
  if (own.some((r) => r.periodKey === span.key)) state = 'completed';
  else if (!mission.enabled) state = 'paused';
  else if (span.start > today) state = 'upcoming';
  else if (span.end < today) state = 'expired';
  return { state, current: measure(mission, events), target: mission.target, span, timesCompleted: own.length };
}

/**
 * Recompensas ganadas y todavía no asentadas, incluidos los períodos que se cumplieron con el hub cerrado.
 * Es una función pura: llamarla otra vez con el libro actualizado devuelve una lista vacía.
 */
export function pendingRewards(
  missions: Mission[],
  activity: Activity[],
  rewards: Reward[],
  demoApps: ReadonlySet<string>,
  today: string,
  now: string,
): Reward[] {
  const awarded = new Set(rewards.map((r) => r.key));
  const result: Reward[] = [];
  for (const mission of missions) {
    if (!mission.enabled) continue;
    const consumed = consumedEvents(mission.id, rewards);
    const periods = new Map<string, { span: PeriodSpan; events: Activity[] }>();
    for (const a of activity) {
      if (a.day > today || !matches(mission, a, demoApps)) continue;
      const span = periodFor(mission, a.day);
      if (!span || span.end < mission.activeFrom || !usable(consumed, a.key, span.key)) continue;
      const entry = periods.get(span.key) ?? { span, events: [] };
      entry.events.push(a);
      periods.set(span.key, entry);
    }
    for (const { span, events } of periods.values()) {
      const key = `${mission.id}:${span.key}`;
      if (awarded.has(key) || measure(mission, events) < mission.target) continue;
      result.push({
        key,
        missionId: mission.id,
        periodKey: span.key,
        missionName: mission.name,
        xp: mission.rewardXp,
        awardedAt: now,
        eventKeys: events.map((e) => e.key),
        isDemo: mission.isDemo,
      });
    }
  }
  return result;
}
