import Dexie, { type EntityTable } from 'dexie';
import type { BackupEntry, HubApp, Mission, Reward, Settings, Snapshot } from '../models/types';

/**
 * Datos propios del hub, separados de la base compartida `PersonalHub`:
 * ninguna app escribe acá, y el esquema puede evolucionar sin coordinarlo con ellas.
 */
export class CoreDatabase extends Dexie {
  apps!: EntityTable<HubApp, 'appId'>;
  missions!: EntityTable<Mission, 'id'>;
  rewards!: EntityTable<Reward, 'key'>;
  backups!: EntityTable<BackupEntry, 'id'>;
  settings!: EntityTable<Settings, 'id'>;
  snapshots!: EntityTable<Snapshot, 'id'>;

  constructor(name = 'PersonalHubCore') {
    super(name);
    // Para cambiar el esquema: agregar version(3).stores(...).upgrade(...), sin tocar las anteriores.
    this.version(1).stores({
      apps: 'appId',
      missions: 'id',
      rewards: 'key, missionId',
      backups: 'id, appId',
      settings: 'id',
      snapshots: '++id',
    });
    // Avance pasó a llamarse Fitness Tracker. Solo cambia el nombre de fábrica, no uno elegido por la persona.
    this.version(2).upgrade((tx) =>
      tx
        .table<HubApp>('apps')
        .where('appId')
        .equals('fitness-tracker')
        .and((app) => app.name === 'Avance')
        .modify({ name: 'Fitness Tracker' }),
    );
  }
}

export const core = new CoreDatabase();

export const DEFAULT_SETTINGS: Settings = { id: 'main', theme: 'dark', seeded: false };
export const getSettings = async (): Promise<Settings> => (await core.settings.get('main')) ?? DEFAULT_SETTINGS;
export const patchSettings = (patch: Partial<Settings>) =>
  core.transaction('rw', core.settings, async () => {
    await core.settings.put({ ...(await getSettings()), ...patch, id: 'main' });
  });
