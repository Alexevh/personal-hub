import * as z from 'zod/mini';
import { describeIssues } from '../../packages/hub-client/src/schema';
import { core, getSettings } from '../db/core';
import { exportShared, restoreShared } from '../integration/sharedStore';
import { hubDataSchema, sharedDataSchema, type HubData, type SharedData } from '../validation/schemas';

export const BACKUP_FORMAT = 'personal-hub-backup';
export const SCHEMA_VERSION = 1;
const MAX_SNAPSHOTS = 5;

/**
 * Migraciones de archivos viejos: MIGRATIONS[n] convierte `data` de la versión n a la n+1.
 * Al subir SCHEMA_VERSION hay que agregar la que corresponda.
 */
const MIGRATIONS: Record<number, (data: unknown) => unknown> = {};

export interface HubFile {
  exportedAt: string;
  version: number;
  data: HubData;
  shared: SharedData | null;
}

async function readCore(): Promise<HubData> {
  return core.transaction('r', [core.apps, core.missions, core.rewards, core.backups, core.settings], async () => ({
    apps: await core.apps.toArray(),
    missions: await core.missions.toArray(),
    rewards: await core.rewards.toArray(),
    backups: await core.backups.toArray(),
    settings: await getSettings(),
  }));
}

export async function createBackup(includeShared: boolean): Promise<string> {
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: await readCore(),
      ...(includeShared ? { shared: await exportShared() } : {}),
    },
    null,
    1,
  );
}

const envelope = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.int().check(z.minimum(1)),
  exportedAt: z.string(),
  data: z.unknown(),
  shared: z.optional(z.unknown()),
});

/** Valida el archivo completo antes de tocar nada. Lanza un Error con un mensaje para mostrar. */
export function parseBackup(json: string): HubFile {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new Error('El archivo no es un JSON válido. Puede estar incompleto o dañado.');
  }
  const head = envelope.safeParse(raw);
  if (!head.success) throw new Error('El archivo no es un respaldo de Personal Hub. Los respaldos de cada app se importan en la propia app.');
  const { schemaVersion, exportedAt } = head.data;
  if (schemaVersion > SCHEMA_VERSION) {
    throw new Error(`El respaldo es de una versión más nueva del hub (esquema ${schemaVersion}; este usa ${SCHEMA_VERSION}). Actualizá el hub e importalo de nuevo.`);
  }
  let { data } = head.data;
  for (let v = schemaVersion; v < SCHEMA_VERSION; v++) data = MIGRATIONS[v]?.(data);
  const parsed = hubDataSchema.safeParse(data);
  if (!parsed.success) throw new Error(`El respaldo tiene datos inválidos (${describeIssues(parsed.error)}).`);
  const shared = head.data.shared === undefined ? null : sharedDataSchema.safeParse(head.data.shared);
  if (shared && !shared.success) throw new Error(`La actividad del respaldo tiene datos inválidos (${describeIssues(shared.error)}).`);
  return { exportedAt, version: schemaVersion, data: parsed.data, shared: shared?.data ?? null };
}

async function saveSnapshot(reason: string): Promise<void> {
  const json = await createBackup(false);
  await core.transaction('rw', core.snapshots, async () => {
    await core.snapshots.add({ createdAt: new Date().toISOString(), reason, json });
    const ids = (await core.snapshots.toCollection().primaryKeys()) as number[];
    await core.snapshots.bulkDelete(ids.slice(0, -MAX_SNAPSHOTS));
  });
}

const TABLES = [core.apps, core.missions, core.rewards, core.backups, core.settings];

async function replaceAll(data: HubData): Promise<void> {
  await core.transaction('rw', TABLES, async () => {
    await Promise.all(TABLES.map((t) => t.clear()));
    await core.apps.bulkPut(data.apps);
    await core.missions.bulkPut(data.missions);
    await core.rewards.bulkPut(data.rewards);
    await core.backups.bulkPut(data.backups);
    await core.settings.put(data.settings);
  });
}

/** Ante el mismo registro gana el editado más recientemente. Recompensas y respaldos solo se agregan. */
async function mergeAll(data: HubData): Promise<void> {
  await core.transaction('rw', TABLES, async () => {
    for (const app of data.apps) {
      const mine = await core.apps.get(app.appId);
      if (!mine || Date.parse(app.updatedAt) > Date.parse(mine.updatedAt)) await core.apps.put(app);
    }
    for (const mission of data.missions) {
      const mine = await core.missions.get(mission.id);
      if (!mine || Date.parse(mission.updatedAt) > Date.parse(mine.updatedAt)) await core.missions.put(mission);
    }
    for (const reward of data.rewards) if (!(await core.rewards.get(reward.key))) await core.rewards.add(reward);
    for (const backup of data.backups) if (!(await core.backups.get(backup.id))) await core.backups.add(backup);
  });
}

export type ImportMode = 'replace' | 'merge';

/** Guarda una copia de seguridad interna y después aplica el archivo en una sola transacción. */
export async function applyBackup(file: HubFile, mode: ImportMode, withShared: boolean): Promise<void> {
  await saveSnapshot(mode === 'replace' ? 'Antes de reemplazar' : 'Antes de combinar');
  await (mode === 'replace' ? replaceAll(file.data) : mergeAll(file.data));
  if (withShared && file.shared) await restoreShared(file.shared);
}

export async function resetHub(): Promise<void> {
  await saveSnapshot('Antes de vaciar el hub');
  const settings = await getSettings();
  await replaceAll({ apps: [], missions: [], rewards: [], backups: [], settings: { ...settings, seeded: true } });
}

export async function restoreSnapshot(json: string): Promise<void> {
  await saveSnapshot('Antes de restaurar una copia');
  await replaceAll(parseBackup(json).data);
}

export function download(json: string, name: string): void {
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
