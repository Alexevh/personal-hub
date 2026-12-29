import * as z from 'zod/mini';

export const PROTOCOL_VERSION = 1;

const text = (max: number) => z.string().check(z.trim(), z.minLength(1), z.maxLength(max));

/** Slug: evita ids ambiguos entre apps. La convención es usar el nombre del repositorio. */
export const appIdSchema = z.string().check(z.regex(/^[a-z0-9][a-z0-9-]{0,63}$/, 'usá minúsculas, números y guiones'));

/** Solo http(s): descarta `javascript:`, `data:` y similares, porque el hub abre esta dirección. */
export const urlSchema = z.string().check(
  z.maxLength(2000),
  z.refine((v) => {
    try {
      return ['http:', 'https:'].includes(new URL(v).protocol);
    } catch {
      return false;
    }
  }, 'tiene que ser una dirección http(s) completa'),
);

const DATE = /^(\d{4})-(\d{2})-(\d{2})(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
export const dateSchema = z.string().check(
  z.refine((v) => {
    const m = DATE.exec(v);
    if (!m || Number.isNaN(Date.parse(v))) return false;
    // Date.parse acepta 2026-02-31 en algunos formatos; se comprueba el día real.
    const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
    const day = new Date(Date.UTC(y, mo - 1, d));
    return day.getUTCMonth() === mo - 1 && day.getUTCDate() === d;
  }, 'tiene que ser YYYY-MM-DD o ISO 8601'),
);

const num = z.number().check(z.refine(Number.isFinite, 'tiene que ser un número finito'));
const nonNegative = num.check(z.minimum(0));

export const goalSchema = z.object({
  id: text(120),
  name: text(120),
  current: num,
  target: num,
  unit: z.string().check(z.maxLength(24)),
  completed: z.boolean(),
});

export const eventSchema = z.object({
  id: text(200),
  date: dateSchema,
  description: text(300),
  category: z.optional(z.string().check(z.trim(), z.toLowerCase(), z.minLength(1), z.maxLength(40))),
});

/** Resumen sin eventos: es lo que se guarda en `manifests`; los eventos viven en su propio almacén. */
export const manifestSchema = z.object({
  appId: appIdSchema,
  appName: text(80),
  appDescription: z.string().check(z.maxLength(300)),
  appUrl: urlSchema,
  icon: z.string().check(z.maxLength(40)),
  color: z.optional(z.string().check(z.regex(/^#[0-9a-f]{6}$/i, 'tiene que ser #rrggbb'))),
  protocolVersion: z.literal(PROTOCOL_VERSION),
  lastUpdated: dateSchema,
  lastActivity: z.optional(dateSchema),
  level: z.optional(nonNegative),
  xp: z.optional(nonNegative),
  progress: z.optional(nonNegative.check(z.maximum(100))),
  stats: z.optional(
    z.record(z.string().check(z.maxLength(60)), z.union([num, z.string().check(z.maxLength(120))])).check(
      z.refine((s) => Object.keys(s).length <= 24, 'admite hasta 24 datos'),
    ),
  ),
  goals: z.optional(z.array(goalSchema).check(z.maxLength(50))),
});

export const recentEventsSchema = z.optional(z.array(eventSchema).check(z.maxLength(500)));

export const backupSchema = z.object({
  id: text(200),
  date: dateSchema,
  format: text(60),
  formatVersion: text(20),
  fileName: z.optional(z.string().check(z.maxLength(200))),
  sizeBytes: z.optional(nonNegative),
  note: z.optional(z.string().check(z.maxLength(300))),
});

export const storedEventSchema = z.extend(eventSchema, { appId: appIdSchema });
export const storedBackupSchema = z.extend(backupSchema, { appId: appIdSchema });

export type StoredManifest = z.infer<typeof manifestSchema>;
export type StoredEvent = z.infer<typeof storedEventSchema>;
export type StoredBackup = z.infer<typeof storedBackupSchema>;

export function describeIssues(error: { issues: readonly { path: PropertyKey[]; message: string }[] }): string {
  return error.issues
    .slice(0, 4)
    .map((i) => `${i.path.map(String).join('.') || 'datos'}: ${i.message}`)
    .join('; ');
}
