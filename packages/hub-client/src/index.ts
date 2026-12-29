import { broadcast, listen, req, withStores } from './db';
import {
  PROTOCOL_VERSION,
  appIdSchema,
  backupSchema,
  describeIssues,
  eventSchema,
  manifestSchema,
  recentEventsSchema,
  type StoredEvent,
} from './schema';
import type { HubClientApi, HubErrorCode, HubEvent, HubResult, HubSummaryInput } from './types';

export type * from './types';

/** Límite por app, para que el historial no crezca sin fin. Se descartan los más antiguos. */
export const MAX_EVENTS_PER_APP = 5000;

class HubError extends Error {
  constructor(
    readonly code: HubErrorCode,
    message: string,
  ) {
    super(message);
  }
}

const MESSAGES: Record<string, [HubErrorCode, string]> = {
  QuotaExceededError: ['quota', 'No queda espacio de almacenamiento en el navegador.'],
  InvalidStateError: ['unavailable', 'El navegador no permite usar IndexedDB en este modo.'],
  SecurityError: ['unavailable', 'El navegador bloqueó el almacenamiento local.'],
  TimeoutError: ['storage', 'La base compartida no respondió. Cerrá otras pestañas y probá de nuevo.'],
};

async function attempt<T>(work: () => Promise<T>): Promise<HubResult<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof HubError) return { ok: false, code: error.code, message: error.message };
    const e = error as { name?: string; message?: string } | null;
    const [code, message] = MESSAGES[e?.name ?? ''] ?? ['storage', `Error de almacenamiento: ${e?.message ?? 'desconocido'}`];
    return { ok: false, code, message };
  }
}

type Parser<T> = {
  safeParse(v: unknown): { success: true; data: T } | { success: false; error: Parameters<typeof describeIssues>[0] };
};
function check<T>(schema: Parser<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HubError('invalid', describeIssues(result.error));
  return result.data;
}

/** Origen y primera carpeta: identifica al sitio aunque cambie la página interna. */
function site(url: unknown): string {
  try {
    const u = new URL(String(url));
    return `${u.origin}/${u.pathname.split('/')[1] ?? ''}`;
  } catch {
    return '';
  }
}

const eventRange = (appId: string) => IDBKeyRange.bound([appId], [appId, []]);

const byDate = (a: { date: string }, b: { date: string }) => Date.parse(a.date) - Date.parse(b.date);

/** Deja en el hub exactamente estos eventos. Escribe solo las diferencias. */
async function replaceEvents(store: IDBObjectStore, appId: string, events: HubEvent[]): Promise<void> {
  const stored = new Map(((await req(store.getAll(eventRange(appId)))) as StoredEvent[]).map((e) => [e.id, e]));
  for (const event of events) {
    const old = stored.get(event.id);
    stored.delete(event.id);
    if (!old || old.date !== event.date || old.description !== event.description || old.category !== event.category) {
      await req(store.put({ ...event, appId }));
    }
  }
  for (const id of stored.keys()) await req(store.delete([appId, id]));
}

/** Un registro dañado no tiene que frenar la publicación de todos los demás. */
function validEvents(events: HubEvent[] = []): HubEvent[] {
  const unique = new Map<string, HubEvent>();
  for (const event of events) {
    const result = eventSchema.safeParse(event);
    if (result.success) unique.set(result.data.id, result.data);
  }
  return [...unique.values()].sort(byDate).slice(-MAX_EVENTS_PER_APP);
}

async function putEvents(store: IDBObjectStore, appId: string, events: HubEvent[]): Promise<void> {
  if (!events.length) return;
  for (const event of events) await req(store.put({ ...event, appId }));
  const total = await req(store.count(eventRange(appId)));
  if (total <= MAX_EVENTS_PER_APP) return;
  const all = (await req(store.getAll(eventRange(appId)))) as StoredEvent[];
  all.sort(byDate);
  for (const old of all.slice(0, total - MAX_EVENTS_PER_APP)) await req(store.delete([appId, old.id]));
}

const api: HubClientApi = {
  publishHubSummary: (summary, options = {}) =>
    attempt(async () => {
      const { recentEvents, ...rest } = summary;
      const manifest = check(manifestSchema, {
        ...rest,
        protocolVersion: PROTOCOL_VERSION,
        lastUpdated: rest.lastUpdated ?? new Date().toISOString(),
      });
      const events = options.replaceEvents ? validEvents(recentEvents) : (check(recentEventsSchema, recentEvents) ?? []);
      await withStores('readwrite', async ({ manifests, events: store }) => {
        const existing = (await req(manifests.get(manifest.appId))) as Record<string, unknown> | undefined;
        if (existing && typeof existing.protocolVersion === 'number' && existing.protocolVersion > PROTOCOL_VERSION) {
          throw new HubError('incompatible', 'Hay un resumen publicado con una versión más nueva del protocolo.');
        }
        if (existing && !options.takeover && site(existing.appUrl) !== site(manifest.appUrl)) {
          throw new HubError(
            'conflict',
            `Otra dirección ya publica como «${manifest.appId}» (${String(existing.appUrl)}). Usá otro appId, o takeover si la app se mudó.`,
          );
        }
        await req(manifests.put(manifest));
        await (options.replaceEvents ? replaceEvents : putEvents)(store, manifest.appId, events);
      });
      broadcast({ type: 'changed', appId: manifest.appId });
      return events.length ? { ...manifest, recentEvents: events } : manifest;
    }),

  getHubSummary: (appId) =>
    attempt(async () => {
      check(appIdSchema, appId);
      const raw = await withStores('readonly', ({ manifests }) => req(manifests.get(appId)) as Promise<unknown>);
      return raw === undefined ? null : check(manifestSchema, raw);
    }),

  removeHubSummary: (appId, options = {}) =>
    attempt(async () => {
      check(appIdSchema, appId);
      await withStores('readwrite', async ({ manifests, events }) => {
        await req(manifests.delete(appId));
        if (options.events) await req(events.delete(eventRange(appId)));
      });
      broadcast({ type: 'changed', appId });
    }),

  publishHubEvent: (appId, event) =>
    attempt(async () => {
      check(appIdSchema, appId);
      const events = (Array.isArray(event) ? event : [event]).map((e) => check(eventSchema, e));
      await withStores('readwrite', ({ events: store }) => putEvents(store, appId, events));
      broadcast({ type: 'changed', appId });
      return events.length;
    }),

  removeHubEvent: (appId, eventId) =>
    attempt(async () => {
      check(appIdSchema, appId);
      await withStores('readwrite', ({ events }) => req(events.delete([appId, eventId])));
      broadcast({ type: 'changed', appId });
    }),

  publishHubBackup: (appId, backup) =>
    attempt(async () => {
      check(appIdSchema, appId);
      const record = check(backupSchema, backup);
      await withStores('readwrite', async ({ backups }) => {
        if ((await req(backups.get([appId, record.id]))) === undefined) await req(backups.add({ ...record, appId }));
      });
      broadcast({ type: 'changed', appId });
    }),

  onHubBackupRequest: (appId, handler) =>
    listen((message) => {
      if (message.type !== 'backup-request' || message.appId !== appId) return;
      broadcast({ type: 'backup-ack', appId, requestId: message.requestId });
      handler();
    }),

  scheduleHubSync: (build, delayMs = 1500) => {
    pending = build;
    clearTimeout(timer);
    timer = setTimeout(flush, delayMs);
    if (listening || typeof document === 'undefined') return;
    listening = true;
    // Quien registra algo y pasa enseguida al hub tiene que verlo.
    document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flush());
  },

  offerHubBackup: (appId, onAccept) => api.onHubBackupRequest(appId, () => showBackupBar(onAccept)),
};

let pending: (() => HubSummaryInput | null) | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let listening = false;

function flush(): void {
  clearTimeout(timer);
  const build = pending;
  pending = null;
  if (!build) return;
  try {
    const summary = build();
    if (!summary) return;
    void api.publishHubSummary(summary, { replaceEvents: true }).then((r) => {
      if (!r.ok) console.warn('Personal Hub:', r.message);
    });
  } catch (error) {
    console.warn('Personal Hub:', error);
  }
}

/** Sin clases ni hojas de estilo: tiene que verse igual en cualquier app. */
function showBackupBar(onAccept: () => void): void {
  const id = 'personal-hub-backup';
  document.getElementById(id)?.remove();
  const bar = document.createElement('div');
  bar.id = id;
  bar.setAttribute('role', 'alert');
  bar.style.cssText =
    'position:fixed;z-index:2147483000;left:50%;top:16px;transform:translateX(-50%);display:flex;flex-wrap:wrap;gap:12px;align-items:center;box-sizing:border-box;width:max-content;max-width:calc(100vw - 32px);padding:12px 16px;border:1px solid #3a6078;border-radius:4px;background:#0a1824;color:#e6f0f6;font:15px/1.4 system-ui,sans-serif;box-shadow:0 12px 40px #000a';
  const text = document.createElement('span');
  text.textContent = 'Personal Hub pide un respaldo de esta aplicación.';
  const button = (label: string, style: string, action: () => void) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.style.cssText = `min-height:40px;padding:0 14px;border-radius:3px;font:inherit;cursor:pointer;${style}`;
    b.addEventListener('click', () => {
      bar.remove();
      action();
    });
    return b;
  };
  bar.append(
    text,
    button('Descargar respaldo', 'border:0;background:#ffc06a;color:#14202a;font-weight:600', onAccept),
    button('Ahora no', 'border:1px solid #3a6078;background:transparent;color:inherit', () => undefined),
  );
  document.body.append(bar);
}

export const {
  publishHubSummary,
  getHubSummary,
  removeHubSummary,
  publishHubEvent,
  removeHubEvent,
  publishHubBackup,
  onHubBackupRequest,
  scheduleHubSync,
  offerHubBackup,
} = api;
export { PROTOCOL_VERSION };
