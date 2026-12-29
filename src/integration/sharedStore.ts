import { broadcast, listen, req, withStores } from '../../packages/hub-client/src/db';
import {
  PROTOCOL_VERSION,
  appIdSchema,
  describeIssues,
  manifestSchema,
  storedBackupSchema,
  storedEventSchema,
  type StoredBackup,
  type StoredManifest,
} from '../../packages/hub-client/src/schema';
import { byNewest, toActivity } from '../events/activity';
import type { Activity } from '../models/types';
import type { SharedData } from '../validation/schemas';

export type ManifestReading =
  | { status: 'ok'; manifest: StoredManifest }
  | { status: 'incompatible'; version: number }
  | { status: 'invalid'; message: string };

export interface SharedState {
  manifests: Map<string, ManifestReading>;
  events: Activity[];
  backups: StoredBackup[];
  /** Registros que no cumplen el protocolo y se ignoraron. */
  discarded: number;
}

export const EMPTY_SHARED: SharedState = { manifests: new Map(), events: [], backups: [], discarded: 0 };

/** Todo lo que viene de las apps se valida al leerlo: que otra app lo haya escrito no lo hace confiable. */
export function readManifest(raw: unknown): ManifestReading {
  const version = (raw as { protocolVersion?: unknown } | null)?.protocolVersion;
  if (typeof version === 'number' && version > PROTOCOL_VERSION) return { status: 'incompatible', version };
  const result = manifestSchema.safeParse(raw);
  return result.success ? { status: 'ok', manifest: result.data } : { status: 'invalid', message: describeIssues(result.error) };
}

const readRaw = () =>
  withStores('readonly', async (s) => {
    const [manifests, events, backups] = await Promise.all([
      req<unknown[]>(s.manifests.getAll()),
      req<unknown[]>(s.events.getAll()),
      req<unknown[]>(s.backups.getAll()),
    ]);
    return { manifests, events, backups };
  });

export async function readShared(): Promise<SharedState> {
  const raw = await readRaw();
  const state: SharedState = { manifests: new Map(), events: [], backups: [], discarded: 0 };
  for (const m of raw.manifests) {
    const appId = appIdSchema.safeParse((m as { appId?: unknown }).appId);
    if (appId.success) state.manifests.set(appId.data, readManifest(m));
    else state.discarded++;
  }
  for (const e of raw.events) {
    const event = storedEventSchema.safeParse(e);
    if (event.success) state.events.push(toActivity(event.data));
    else state.discarded++;
  }
  for (const b of raw.backups) {
    const backup = storedBackupSchema.safeParse(b);
    if (backup.success) state.backups.push(backup.data);
    else state.discarded++;
  }
  state.events.sort(byNewest);
  return state;
}

/** Avisa cuando otra pestaña publica, y al volver al hub por si el navegador no admite BroadcastChannel. */
export function watchShared(onChange: () => void): () => void {
  const stop = listen((m) => m.type === 'changed' && onChange());
  const onVisible = () => document.visibilityState === 'visible' && onChange();
  document.addEventListener('visibilitychange', onVisible);
  window.addEventListener('focus', onChange);
  return () => {
    stop();
    document.removeEventListener('visibilitychange', onVisible);
    window.removeEventListener('focus', onChange);
  };
}

/** Copia para el respaldo del hub: solo lo que cumple el protocolo. */
export async function exportShared(): Promise<SharedData> {
  const raw = await readRaw();
  const keep = <T>(list: unknown[], schema: { safeParse(v: unknown): { success: true; data: T } | { success: false } }) =>
    list.flatMap((v) => {
      const r = schema.safeParse(v);
      return r.success ? [r.data] : [];
    });
  return {
    manifests: keep(raw.manifests, manifestSchema),
    events: keep(raw.events, storedEventSchema),
    backups: keep(raw.backups, storedBackupSchema),
  };
}

/** Restaura solo lo que falta: lo que una app ya publicó en este navegador es más confiable que un archivo. */
export async function restoreShared(data: SharedData): Promise<number> {
  const manifests = data.manifests.filter((m) => manifestSchema.safeParse(m).success);
  const added = await withStores('readwrite', async (s) => {
    let count = 0;
    const addMissing = async (store: IDBObjectStore, key: IDBValidKey, value: unknown) => {
      if ((await req(store.getKey(key))) !== undefined) return;
      await req(store.add(value));
      count++;
    };
    for (const m of manifests) await addMissing(s.manifests, m.appId as string, m);
    for (const e of data.events) await addMissing(s.events, [e.appId, e.id], e);
    for (const b of data.backups) await addMissing(s.backups, [b.appId, b.id], b);
    return count;
  });
  broadcast({ type: 'changed' });
  return added;
}
