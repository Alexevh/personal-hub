import * as z from 'zod/mini';
import { appIdSchema, dateSchema, storedBackupSchema, storedEventSchema, urlSchema } from '../../packages/hub-client/src/schema';
import type { BackupEntry, HubApp, Mission, Reward, Settings } from '../models/types';

const text = (max: number) => z.string().check(z.trim(), z.minLength(1, 'es obligatorio'), z.maxLength(max));
const free = (max: number) => z.string().check(z.trim(), z.maxLength(max));
const int = (min: number, max: number) =>
  z.int().check(z.minimum(min, `el mínimo es ${min}`), z.maximum(max, `el máximo es ${max}`));
const day = z.string().check(z.regex(/^\d{4}-\d{2}-\d{2}$/), z.refine((v) => dateSchema.safeParse(v).success, 'no es una fecha válida'));
const optionalDay = z.union([z.literal(''), day]);

export const MAX_MOONS = 3;

export const appSchema = z.object({
  appId: appIdSchema.check(z.refine((v) => v !== 'personal-hub', 'está reservado para el hub')),
  name: text(80),
  description: free(300),
  url: urlSchema,
  icon: free(40),
  color: z.literal([1, 2, 3, 4, 5, 6, 7, 8]),
  enabled: z.boolean(),
  isDemo: z.boolean(),
  order: z.number(),
  backupIntervalDays: int(0, 365),
  backupFormat: free(60),
  backupFormatVersion: free(20),
  moons: z.optional(z.array(z.object({ name: text(24), url: urlSchema })).check(z.maxLength(MAX_MOONS))),
  createdAt: dateSchema,
  updatedAt: dateSchema,
}) satisfies z.ZodMiniType<HubApp>;

export const missionSchema = z
  .object({
    id: text(100),
    name: text(80),
    description: free(300),
    appIds: z.array(appIdSchema).check(z.maxLength(100)),
    condition: z.enum(['event_count', 'active_days', 'distinct_apps', 'streak_days']),
    target: int(1, 1000),
    category: z.string().check(z.trim(), z.toLowerCase(), z.maxLength(40)),
    period: z.enum(['daily', 'weekly', 'monthly', 'range']),
    startDate: optionalDay,
    endDate: optionalDay,
    rewardXp: int(0, 10000),
    enabled: z.boolean(),
    isDemo: z.boolean(),
    activeFrom: day,
    createdAt: dateSchema,
    updatedAt: dateSchema,
  })
  .check(
    z.refine((m) => m.period !== 'range' || m.startDate !== '', { path: ['startDate'], message: 'es obligatoria' }),
    z.refine((m) => m.period !== 'range' || !m.endDate || m.endDate >= m.startDate, {
      path: ['endDate'],
      message: 'tiene que ser posterior al inicio',
    }),
  ) satisfies z.ZodMiniType<Mission>;

export const rewardSchema = z.object({
  key: text(200),
  missionId: text(100),
  periodKey: text(40),
  missionName: free(80),
  xp: int(0, 10000),
  awardedAt: dateSchema,
  eventKeys: z.array(z.string()),
  isDemo: z.boolean(),
}).check(z.refine((r) => r.key === `${r.missionId}:${r.periodKey}`, 'la clave no coincide con la misión')) satisfies z.ZodMiniType<Reward>;

export const backupEntrySchema = z.extend(storedBackupSchema, {
  source: z.enum(['manual', 'app', 'hub']),
}) satisfies z.ZodMiniType<BackupEntry>;

export const settingsSchema = z.object({
  id: z.literal('main'),
  theme: z.enum(['dark', 'light', 'system']),
  seeded: z.boolean(),
  spaceEvents: z.optional(z.enum(['all', 'ambient', 'off'])),
}) satisfies z.ZodMiniType<Settings>;

export const hubDataSchema = z.object({
  apps: z.array(appSchema),
  missions: z.array(missionSchema),
  rewards: z.array(rewardSchema),
  backups: z.array(backupEntrySchema),
  settings: settingsSchema,
});
export type HubData = z.infer<typeof hubDataSchema>;

export const sharedDataSchema = z.object({
  manifests: z.array(z.record(z.string(), z.unknown())),
  events: z.array(storedEventSchema),
  backups: z.array(storedBackupSchema),
});
export type SharedData = z.infer<typeof sharedDataSchema>;
