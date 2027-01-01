import type { StoredBackup } from '../../packages/hub-client/src/schema';

/** Lugar en la paleta (1 a 8). Cada tema define su tono; el color identifica siempre a la misma app. */
export type ColorSlot = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** Enlace a una página relacionada con una app. No publica nada ni suma puntos. */
export interface Moon {
  name: string;
  url: string;
}

export interface HubApp {
  /** Coincide con el `appId` que la app publica. No se puede cambiar después de crearla. */
  appId: string;
  name: string;
  description: string;
  url: string;
  icon: string;
  color: ColorSlot;
  enabled: boolean;
  isDemo: boolean;
  order: number;
  /** Cada cuántos días conviene respaldar. 0 = sin recordatorio. */
  backupIntervalDays: number;
  backupFormat: string;
  backupFormatVersion: string;
  /** Páginas asociadas: en el mapa son lunas del planeta. Sin valor, ninguna. */
  moons?: Moon[];
  createdAt: string;
  updatedAt: string;
}

export type MissionCondition = 'event_count' | 'active_days' | 'distinct_apps' | 'streak_days';
export type MissionPeriod = 'daily' | 'weekly' | 'monthly' | 'range';

export interface Mission {
  id: string;
  name: string;
  description: string;
  /** Vacío = todas las apps activas (sin contar las de demostración). */
  appIds: string[];
  condition: MissionCondition;
  target: number;
  /** Vacío = cualquier categoría. */
  category: string;
  period: MissionPeriod;
  /** Solo para `range`. `endDate` vacío = sin fecha de cierre. */
  startDate: string;
  endDate: string;
  rewardXp: number;
  enabled: boolean;
  isDemo: boolean;
  /** Los períodos que terminaron antes de este día no se recompensan. */
  activeFrom: string;
  createdAt: string;
  updatedAt: string;
}

/** Asiento del libro de XP. La clave `misión:período` impide otorgar dos veces la misma recompensa. */
export interface Reward {
  key: string;
  missionId: string;
  periodKey: string;
  missionName: string;
  xp: number;
  awardedAt: string;
  /** Eventos que la hicieron cumplir: si luego cambian de fecha, no vuelven a contar en otro período. */
  eventKeys: string[];
  isDemo: boolean;
}

export interface BackupEntry extends StoredBackup {
  source: 'manual' | 'app' | 'hub';
}

export type ThemeChoice = 'dark' | 'light' | 'system';

export type SpaceEvents = 'all' | 'ambient' | 'off';
export interface Settings {
  id: 'main';
  theme: ThemeChoice;
  /** Ya se propusieron las apps iniciales: no vuelven a aparecer si se eliminan. */
  seeded: boolean;
  /** Acontecimientos del mapa: todos, sin los que celebran hitos, o ninguno. Sin valor, todos. */
  spaceEvents?: SpaceEvents;
}

export interface Snapshot {
  id?: number;
  createdAt: string;
  reason: string;
  json: string;
}

/** Evento de una app registrada, con el día local ya calculado. */
export interface Activity {
  key: string;
  appId: string;
  id: string;
  description: string;
  category: string;
  /** Día local, `YYYY-MM-DD`. */
  day: string;
  /** `HH:mm`, o vacío si la app publicó solo el día. */
  time: string;
  timestamp: number;
}
