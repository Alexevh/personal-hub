import { useMemo } from 'react';
import { backupStatus } from '../backups/status';
import { formatDay, daysBetween, relativeDay, shiftDay } from '../events/days';
import { activityCurve, missionForecast, roundedPercent } from '../forecast/forecast';
import { isLinked } from '../integration/connection';
import { missionStatus, type MissionStatus } from '../missions/engine';
import { globalLevel } from '../missions/level';
import type { Mission } from '../models/types';
import { colonyOf, type Colony } from '../planets/colony';
import { useHub, type AppView } from '../state/HubProvider';

/** Días sin actividad a partir de los cuales una app integrada se marca como desviada. */
export const DRIFT_DAYS = 14;

export interface OpenMission {
  mission: Mission;
  status: MissionStatus;
  /** Porcentaje redondeado, o null si no hay historial suficiente. */
  chance: number | null;
}
export interface World {
  app: AppView;
  linked: boolean;
  /** Eventos en los últimos siete días. */
  recent: number;
  /** Días sin actividad si se desvió; null si va bien o no está integrada. */
  drift: number | null;
  /** Días sin actividad si su proyecto ya se cumplió: descansa, no se desvió. */
  resting: number | null;
  colony: Colony;
}

/** Datos de la pantalla principal, comunes a las dos consolas. */
export function useDashboard() {
  const hub = useHub();
  const { apps, activeApps, activity, missions, rewards, backups, demoApps, xp, today } = hub;
  return useMemo(() => {
    const past = activity.filter((a) => a.day <= today);
    const from = shiftDay(today, -6);
    const week = past.filter((a) => a.day >= from);
    const worlds = activeApps.map((app): World => {
      const linked = isLinked(app.connection);
      const last = past.find((a) => a.appId === app.appId);
      const quiet = last ? daysBetween(last.day, today) : null;
      const colony = colonyOf(app.appId, past, today);
      const idle = linked && quiet !== null && quiet > DRIFT_DAYS ? quiet : null;
      return { app, linked, recent: week.filter((a) => a.appId === app.appId).length, drift: colony.finished ? null : idle, resting: colony.finished ? idle : null, colony };
    });
    const open = missions
      .map((mission): OpenMission => {
        const status = missionStatus(mission, activity, rewards, demoApps, today);
        const p = status.state === 'active' ? missionForecast(mission, activity, rewards, demoApps, today) : null;
        return { mission, status, chance: p === null ? null : roundedPercent(p) };
      })
      .filter((m) => m.status.state === 'active')
      .sort((a, b) => b.status.current / b.status.target - a.status.current / a.status.target);
    const goals = activeApps.flatMap((a) => a.manifest?.goals ?? []);
    const completed = goals.filter((g) => g.completed).length;
    return {
      ...hub,
      past,
      week,
      worlds,
      open,
      level: globalLevel(xp),
      curve: activityCurve(activity, today),
      due: activeApps.filter((a) => ['pending', 'never'].includes(backupStatus(a, backups, today).state)),
      figures: [
        ['Aplicaciones', apps.length],
        ['Conectadas', apps.filter((a) => isLinked(a.connection)).length],
        ['Objetivos activos', goals.length - completed],
        ['Objetivos completados', completed],
        ['Eventos en 7 días', week.length],
        ['Última actividad', past[0] ? relativeDay(past[0].day, today) : 'sin datos'],
      ] as [string, string | number][],
    };
  }, [hub, apps, activeApps, activity, missions, rewards, backups, demoApps, xp, today]);
}
export type DashboardData = ReturnType<typeof useDashboard>;

const plural = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
const UNITS = { event_count: ['registro', 'registros'], active_days: ['día con actividad', 'días con actividad'], distinct_apps: ['aplicación distinta', 'aplicaciones distintas'], streak_days: ['día seguido', 'días seguidos'] } as const;

export function remaining({ mission, status }: OpenMission, today: string): string {
  const missing = status.target - status.current;
  const [one, many] = UNITS[mission.condition];
  const end = status.span.end;
  const when = end.startsWith('9999') ? '' : end === today ? ', y termina hoy' : `, hasta el ${formatDay(end, daysBetween(today, end) < 7 ? 'EEEE' : "d 'de' MMMM")}`;
  // En una racha no alcanza con sumar lo que falta: se muestra la mejor hasta ahora.
  if (mission.condition === 'streak_days') return `Mejor racha: ${status.current} de ${plural(status.target, one, many)}${when}`;
  return `Falta${missing === 1 ? '' : 'n'} ${plural(missing, one, many)}${when}`;
}
