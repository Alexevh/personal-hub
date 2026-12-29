import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import type { StoredManifest } from '../../packages/hub-client/src/schema';
import { core, getSettings } from '../db/core';
import { toDay } from '../events/days';
import { connectionOf, type ConnectionState } from '../integration/connection';
import { EMPTY_SHARED, readShared, watchShared, type SharedState } from '../integration/sharedStore';
import { pendingRewards } from '../missions/engine';
import { grantRewards } from '../missions/service';
import type { Activity, BackupEntry, HubApp, Mission, Reward, Settings } from '../models/types';
import { seedApps } from '../services/apps';
import { errorMessage, useFeedback } from './Feedback';

export interface AppView extends HubApp {
  connection: ConnectionState;
  manifest: StoredManifest | null;
}

interface HubState {
  apps: AppView[];
  /** Apps activas: las que se ven y suman. */
  activeApps: AppView[];
  missions: Mission[];
  rewards: Reward[];
  backups: BackupEntry[];
  settings: Settings;
  /** Consola en uso, ya resuelta: `dark` es el Primer Radiante y `light`, Multivac. */
  theme: 'dark' | 'light';
  /** Eventos de las apps activas, del más nuevo al más viejo. */
  activity: Activity[];
  demoApps: ReadonlySet<string>;
  /** Apps que publican en este navegador y todavía no están en el hub. */
  detected: StoredManifest[];
  discarded: number;
  sharedError: string;
  xp: number;
  today: string;
}

const Context = createContext<HubState | null>(null);
export const useHub = (): HubState => {
  const value = useContext(Context);
  if (!value) throw new Error('Falta HubProvider');
  return value;
};

const lightQuery = matchMedia('(prefers-color-scheme: light)');
const watchLight = (onChange: () => void) => {
  lightQuery.addEventListener('change', onChange);
  return () => lightQuery.removeEventListener('change', onChange);
};

const readCore = async () => ({
  apps: (await core.apps.toArray()).sort((a, b) => a.order - b.order || a.name.localeCompare(b.name)),
  missions: (await core.missions.toArray()).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id)),
  rewards: (await core.rewards.toArray()).sort((a, b) => b.awardedAt.localeCompare(a.awardedAt)),
  backups: await core.backups.toArray(),
  settings: await getSettings(),
});

export function HubProvider({ children }: { children: ReactNode }) {
  const { toast } = useFeedback();
  const [shared, setShared] = useState<SharedState | null>(null);
  const [sharedError, setSharedError] = useState('');
  const [fatal, setFatal] = useState('');
  const [today, setToday] = useState(() => toDay(new Date()));

  const refresh = useCallback(() => {
    setToday(toDay(new Date()));
    readShared().then(
      (state) => {
        setShared(state);
        setSharedError('');
      },
      // Sin la base compartida el hub sigue sirviendo como lanzador.
      (error) => {
        setShared((current) => current ?? EMPTY_SHARED);
        setSharedError(errorMessage(error));
      },
    );
  }, []);

  useEffect(() => {
    seedApps().catch((error) => setFatal(errorMessage(error)));
    refresh();
    const stop = watchShared(refresh);
    const timer = setInterval(() => setToday(toDay(new Date())), 60_000);
    return () => {
      stop();
      clearInterval(timer);
    };
  }, [refresh]);

  const data = useLiveQuery(() => readCore().catch((error) => void setFatal(errorMessage(error))), []);

  const systemLight = useSyncExternalStore(watchLight, () => lightQuery.matches);
  const choice = data?.settings.theme;
  const theme = choice === 'light' || (choice === 'system' && systemLight) ? 'light' : 'dark';

  const state = useMemo<HubState | null>(() => {
    if (!data || !shared || !data.settings.seeded) return null;
    const withEvents = new Set(shared.events.map((e) => e.appId));
    const apps = data.apps.map((app): AppView => {
      const reading = shared.manifests.get(app.appId);
      return { ...app, connection: connectionOf(app, shared, withEvents, today), manifest: reading?.status === 'ok' ? reading.manifest : null };
    });
    const activeApps = apps.filter((a) => a.enabled);
    const active = new Set(activeApps.map((a) => a.appId));
    const known = new Set(apps.map((a) => a.appId));
    return {
      ...data,
      theme,
      apps,
      activeApps,
      backups: [...data.backups, ...shared.backups.map((b): BackupEntry => ({ ...b, source: 'app' }))].sort((a, b) => Date.parse(b.date) - Date.parse(a.date)),
      activity: shared.events.filter((e) => active.has(e.appId)),
      demoApps: new Set(apps.filter((a) => a.isDemo).map((a) => a.appId)),
      detected: [...shared.manifests.values()].flatMap((r) => (r.status === 'ok' && !known.has(r.manifest.appId) ? [r.manifest] : [])),
      discarded: shared.discarded,
      sharedError,
      xp: data.rewards.reduce((sum, r) => sum + r.xp, 0),
      today,
    };
  }, [data, shared, sharedError, theme, today]);

  // Asienta lo ganado. Al guardarse, `rewards` cambia y la siguiente pasada no encuentra nada pendiente.
  useEffect(() => {
    if (!state) return;
    const due = pendingRewards(state.missions, state.activity, state.rewards, state.demoApps, state.today, new Date().toISOString());
    if (!due.length) return;
    grantRewards(due).then(
      (granted) => {
        const xp = granted.reduce((sum, r) => sum + r.xp, 0);
        if (granted.length === 1) toast(`Misión cumplida: ${granted[0]!.missionName}. +${xp} XP`, 'reward');
        else if (granted.length) toast(`${granted.length} recompensas de misiones. +${xp} XP`, 'reward');
      },
      (error) => toast(errorMessage(error), 'error'),
    );
  }, [state, toast]);

  useEffect(() => {
    if (!choice) return;
    document.documentElement.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#b9bfb9' : '#040a10');
    try {
      localStorage.setItem('personal-hub:theme', choice);
    } catch {
      /* Solo evita un parpadeo al cargar. */
    }
  }, [choice, theme]);

  if (fatal) {
    return (
      <main className="mx-auto max-w-lg px-5 py-20">
        <h1 className="text-2xl">El hub no pudo abrir su base de datos</h1>
        <p className="mt-2">{fatal}</p>
        <p className="mt-2 text-muted">Suele pasar en modo privado o si el navegador bloquea el almacenamiento del sitio. Tus aplicaciones no se ven afectadas.</p>
      </main>
    );
  }
  if (!state) return <p role="status" className="grid min-h-dvh place-items-center text-muted">Abriendo el centro de control…</p>;
  return <Context.Provider value={state}>{children}</Context.Provider>;
}
