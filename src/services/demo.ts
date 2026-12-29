import { publishHubEvent, publishHubSummary, removeHubSummary, type HubEvent, type HubSummaryInput } from '../../packages/hub-client/src';
import { core } from '../db/core';
import { shiftDay, toDay } from '../events/days';
import type { ColorSlot, HubApp, Mission } from '../models/types';
import { newApp } from './apps';

/** Datos de ejemplo, en el mismo archivo que usa la app de demostración (public/demo). */
interface DemoProfile {
  name: string;
  description: string;
  icon: string;
  color: string;
  slot: ColorSlot;
  category: string;
  gamified: boolean;
  history: { daysAgo: number; description: string }[];
}

export const newMission = (patch: Partial<Mission> = {}): Mission => {
  const now = new Date();
  return {
    id: crypto.randomUUID(),
    name: '',
    description: '',
    appIds: [],
    condition: 'event_count',
    target: 3,
    category: '',
    period: 'weekly',
    startDate: '',
    endDate: '',
    rewardXp: 50,
    enabled: true,
    isDemo: false,
    activeFrom: toDay(now),
    createdAt: now.toISOString(),
    updatedAt: now.toISOString(),
    ...patch,
  };
};

const must = <T,>(result: { ok: true; value: T } | { ok: false; message: string }): T => {
  if (!result.ok) throw new Error(result.message);
  return result.value;
};

export async function loadDemo(): Promise<void> {
  const response = await fetch(new URL('demo/seed.json', document.baseURI));
  if (!response.ok) throw new Error('No se pudieron leer los datos de ejemplo.');
  const profiles = (await response.json()) as Record<string, DemoProfile>;
  const today = toDay(new Date());
  const apps: HubApp[] = [];
  for (const [appId, p] of Object.entries(profiles)) {
    const url = new URL(`demo/index.html?app=${appId}`, document.baseURI).href;
    const events: HubEvent[] = p.history.map((h, i) => ({
      id: `ejemplo-${i}`,
      date: shiftDay(today, -h.daysAgo),
      description: h.description,
      category: p.category,
    }));
    const recent = p.history.filter((h) => h.daysAgo < 7).length;
    const summary: HubSummaryInput = {
      appId,
      appName: p.name,
      appDescription: p.description,
      appUrl: url,
      icon: p.icon,
      color: p.color,
      lastActivity: events[0]?.date,
      ...(p.gamified ? { xp: events.length * 25, level: 1 + Math.floor((events.length * 25) / 100) } : {}),
      stats: { 'Sesiones totales': events.length },
      goals: [{ id: 'semana', name: 'Sesiones en 7 días', current: recent, target: 4, unit: 'sesiones', completed: recent >= 4 }],
      progress: Math.min(100, Math.round((recent / 4) * 100)),
    };
    must(await publishHubSummary(summary, { takeover: true }));
    must(await publishHubEvent(appId, events));
    apps.push(newApp({ appId, name: p.name, description: p.description, url, icon: p.icon, color: p.slot, isDemo: true }));
  }
  const missions = [
    newMission({ id: 'demo-dojo-semanal', name: 'Tres visitas al dojo', description: 'Entrenar tres veces en la semana.', appIds: ['demo-dojo'], category: 'karate', target: 3, rewardXp: 60, isDemo: true }),
    newMission({ id: 'demo-dos-mundos', name: 'Dos mundos', description: 'Tener actividad en dos aplicaciones distintas en la semana.', condition: 'distinct_apps', target: 2, rewardXp: 40, isDemo: true }),
    newMission({ id: 'demo-racha', name: 'Siete días en marcha', description: 'Mantener la actividad siete días seguidos dentro del mes.', condition: 'streak_days', period: 'monthly', target: 7, rewardXp: 150, isDemo: true }),
  ];
  await core.transaction('rw', core.apps, core.missions, async () => {
    await core.apps.bulkPut(apps);
    await core.missions.bulkPut(missions);
  });
}

/** Quita apps, misiones, XP, respaldos y publicaciones de demostración. No toca nada más. */
export async function removeDemo(): Promise<void> {
  const demo = (await core.apps.toArray()).filter((a) => a.isDemo).map((a) => a.appId);
  for (const appId of demo) must(await removeHubSummary(appId, { events: true }));
  await core.transaction('rw', core.apps, core.missions, core.rewards, core.backups, async () => {
    await core.apps.bulkDelete(demo);
    await core.missions.filter((m) => m.isDemo).delete();
    await core.rewards.filter((r) => r.isDemo).delete();
    await core.backups.where('appId').anyOf(demo).delete();
  });
}
