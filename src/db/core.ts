import Dexie, { type EntityTable } from 'dexie';
import type { BackupEntry, HubApp, Mission, Moon, Reward, Settings, Snapshot } from '../models/types';

/** Galería pública de pinturas, luna de fábrica de Atelier. */
export const GALLERY: Moon = { name: 'Galería', url: 'https://alexandreatelier.hyemintech.com/' };
/** Sitio personal con el CV, luna de fábrica de Portfolio Tracker. */
export const RESUME: Moon = { name: 'CV', url: 'https://ceocv.hyemintech.com/' };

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
    // Para cambiar el esquema: agregar version(5).stores(...).upgrade(...), sin tocar las anteriores.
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
    // Las apps pueden tener lunas. La galería de pinturas entra como luna de Atelier.
    this.version(3).upgrade((tx) =>
      tx
        .table<HubApp>('apps')
        .where('appId')
        .equals('atelier-journal')
        .and((app) => !app.moons)
        .modify({ moons: [GALLERY] }),
    );
    // El CV entra como luna de Portfolio Tracker, sin tocar las que ya tenga.
    this.version(4).upgrade((tx) =>
      tx
        .table<HubApp>('apps')
        .where('appId')
        .equals('investment-tracker')
        .and(({ moons = [] }) => moons.length < 3 && !moons.some((m) => m.url === RESUME.url))
        .modify((app) => {
          app.moons = [...(app.moons ?? []), RESUME];
        }),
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
