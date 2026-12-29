import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getHubSummary,
  publishHubBackup,
  publishHubEvent,
  publishHubSummary,
  removeHubEvent,
  removeHubSummary,
  MAX_EVENTS_PER_APP,
  scheduleHubSync,
  type HubSummaryInput,
} from '../packages/hub-client/src';
import { DB_NAME, req, withStores } from '../packages/hub-client/src/db';
import { exportShared, readShared, restoreShared } from '../src/integration/sharedStore';

const summary = (appId: string, extra: Partial<HubSummaryInput> = {}): HubSummaryInput => ({
  appId,
  appName: appId,
  appDescription: '',
  appUrl: `https://ejemplo.github.io/${appId}/`,
  icon: 'book-open',
  ...extra,
});
const event = (id: string, date = '2026-12-01', description = 'algo') => ({ id, date, description });
const deleteDb = () => req(indexedDB.deleteDatabase(DB_NAME));

beforeEach(deleteDb);

describe('biblioteca de integración', () => {
  it('publica, lee y actualiza sin tocar otras apps', async () => {
    expect((await publishHubSummary(summary('uno', { level: 2 }))).ok).toBe(true);
    await publishHubSummary(summary('dos'));
    await publishHubSummary(summary('uno', { level: 3 }));
    expect(await getHubSummary('uno')).toMatchObject({ ok: true, value: { level: 3, protocolVersion: 1 } });
    expect(await getHubSummary('dos')).toMatchObject({ ok: true, value: { appName: 'dos' } });
    expect(await getHubSummary('tres')).toEqual({ ok: true, value: null });
  });

  it('no exige nivel, XP ni objetivos', async () => {
    const r = await publishHubSummary(summary('simple'));
    expect(r.ok && r.value.level).toBe(undefined);
  });

  it('rechaza que otro sitio use el mismo appId, salvo takeover', async () => {
    await publishHubSummary(summary('uno'));
    const other = summary('uno', { appUrl: 'https://ejemplo.github.io/otra/' });
    expect(await publishHubSummary(other)).toMatchObject({ ok: false, code: 'conflict' });
    expect((await publishHubSummary(other, { takeover: true })).ok).toBe(true);
  });

  it('un evento republicado corrige, no duplica', async () => {
    await publishHubSummary(summary('uno', { recentEvents: [event('a')] }));
    await publishHubEvent('uno', event('a', '2026-12-02', 'corregido'));
    await publishHubEvent('dos', event('a'));
    const { events } = await readShared();
    expect(events.map((e) => [e.key, e.description])).toEqual([['uno/a', 'corregido'], ['dos/a', 'algo']]);
    await removeHubEvent('uno', 'a');
    expect((await readShared()).events.map((e) => e.key)).toEqual(['dos/a']);
  });

  it('con replaceEvents el hub refleja lo que tiene la app: agrega, corrige y quita', async () => {
    await publishHubEvent('dos', event('a'));
    const publish = (recentEvents: ReturnType<typeof event>[]) => publishHubSummary(summary('uno', { recentEvents }), { replaceEvents: true });
    await publish([event('a'), event('b')]);
    expect((await publish([event('b', '2026-12-03'), event('c'), event('rota', 'ayer')])).ok).toBe(true);
    const { events } = await readShared();
    expect(events.map((e) => `${e.key} ${e.day}`).sort()).toEqual(['dos/a 2026-12-01', 'uno/b 2026-12-03', 'uno/c 2026-12-01']);
    // Más del límite: quedan los más recientes.
    await publish(Array.from({ length: MAX_EVENTS_PER_APP + 5 }, (_, i) => event(`n${i}`, i < 5 ? '2020-01-01' : '2026-12-01')));
    const many = (await readShared()).events.filter((e) => e.appId === 'uno');
    expect(many).toHaveLength(MAX_EVENTS_PER_APP);
    expect(many.some((e) => e.id === 'n0')).toBe(false);
  });

  it('scheduleHubSync junta los cambios seguidos y no lanza si falla el armado', async () => {
    let builds = 0;
    scheduleHubSync(() => { throw new Error('no debería llamarse'); }, 5);
    scheduleHubSync(() => (builds++, summary('uno', { recentEvents: [event('a')] })), 5);
    await expect.poll(async () => (await readShared()).events.length).toBe(1);
    expect(builds).toBe(1);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    scheduleHubSync(() => { throw new Error('datos raros'); }, 5);
    await expect.poll(() => warn.mock.calls.length).toBe(1);
    warn.mockRestore();
  });

  it.each([
    [summary('uno', { appUrl: 'javascript:alert(1)' })],
    [summary('Con Espacios')],
    [summary('uno', { progress: 140 })],
    [summary('uno', { recentEvents: [event('a', '2026-02-31')] })],
    [summary('uno', { stats: { x: Number.NaN } })],
  ])('rechaza datos inválidos sin guardar nada (%#)', async (bad) => {
    expect(await publishHubSummary(bad)).toMatchObject({ ok: false, code: 'invalid' });
    const s = await readShared();
    expect(s.manifests.size + s.events.length).toBe(0);
  });

  it('quitar el resumen conserva los eventos salvo que se pida', async () => {
    await publishHubSummary(summary('uno', { recentEvents: [event('a')] }));
    await publishHubEvent('uno-bis', event('a'));
    await removeHubSummary('uno');
    expect((await readShared()).events).toHaveLength(2);
    await removeHubSummary('uno', { events: true });
    expect((await readShared()).events.map((e) => e.appId)).toEqual(['uno-bis']);
  });

  it('un respaldo registrado nunca se pisa', async () => {
    const b = { id: 'r1', date: '2026-12-01T10:00:00Z', format: 'json', formatVersion: '1' };
    await publishHubBackup('uno', b);
    await publishHubBackup('uno', { ...b, format: 'otro' });
    expect((await readShared()).backups.map((x) => x.format)).toEqual(['json']);
  });

  it('devuelve un error, sin lanzar, si no hay IndexedDB', async () => {
    const original = globalThis.indexedDB;
    // @ts-expect-error simula un navegador sin almacenamiento
    delete globalThis.indexedDB;
    try {
      expect(await publishHubSummary(summary('uno'))).toMatchObject({ ok: false, code: 'unavailable' });
    } finally {
      globalThis.indexedDB = original;
    }
  });

  it('completa una base con versión más alta a la que le faltan almacenes', async () => {
    const open = indexedDB.open(DB_NAME, 7);
    open.onupgradeneeded = () => open.result.createObjectStore('manifests', { keyPath: 'appId' });
    (await req(open)).close();
    expect((await publishHubEvent('uno', event('a'))).ok).toBe(true);
    expect((await readShared()).events).toHaveLength(1);
  });
});

describe('lectura en el hub', () => {
  it('aísla registros corruptos y versiones futuras', async () => {
    await publishHubSummary(summary('sana'));
    await withStores('readwrite', async (s) => {
      await req(s.manifests.put({ appId: 'futura', protocolVersion: 9 }));
      await req(s.manifests.put({ appId: 'rota', protocolVersion: 1 }));
      await req(s.events.put({ appId: 'sana', id: 'x', date: 'ayer' }));
    });
    const s = await readShared();
    expect(s.manifests.get('sana')?.status).toBe('ok');
    expect(s.manifests.get('futura')).toEqual({ status: 'incompatible', version: 9 });
    expect(s.manifests.get('rota')?.status).toBe('invalid');
    expect(s.discarded).toBe(1);
    expect(await publishHubSummary(summary('futura'))).toMatchObject({ ok: false, code: 'incompatible' });
  });

  it('restaurar actividad agrega solo lo que falta', async () => {
    await publishHubEvent('uno', [event('a'), event('b')]);
    const copy = await exportShared();
    await deleteDb();
    await publishHubEvent('uno', event('a', '2026-12-05', 'más nuevo'));
    expect(await restoreShared(copy)).toBe(1);
    const { events } = await readShared();
    expect(events.find((e) => e.id === 'a')?.description).toBe('más nuevo');
    expect(events).toHaveLength(2);
  });
});
