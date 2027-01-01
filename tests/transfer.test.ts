import { beforeEach, describe, expect, it } from 'vitest';
import Dexie from 'dexie';
import { backupStatus } from '../src/backups/status';
import { core, CoreDatabase, GALLERY, getSettings, patchSettings, RESUME } from '../src/db/core';
import type { BackupEntry } from '../src/models/types';
import { deleteApp, freeColor, newApp, saveApp, seedApps, slugify, SUGGESTED_APPS } from '../src/services/apps';
import { applyBackup, createBackup, parseBackup, resetHub, restoreSnapshot } from '../src/services/transfer';

const app = (appId: string, name = appId) => newApp({ appId, name, url: `https://ejemplo.github.io/${appId}/` });
const reward = { key: 'm:1', missionId: 'm', periodKey: '1', missionName: 'M', xp: 50, awardedAt: '2026-12-01', eventKeys: [], isDemo: false };

beforeEach(() => Promise.all(core.tables.map((t) => t.clear())));

describe('aplicaciones', () => {
  it('propone las apps una sola vez', async () => {
    await Promise.all([seedApps(), seedApps()]);
    expect(await core.apps.count()).toBe(SUGGESTED_APPS.length);
    await deleteApp('homefinance');
    await seedApps();
    expect(await core.apps.get('homefinance')).toBeUndefined();
  });

  it('valida la dirección y no pisa un identificador existente', async () => {
    await saveApp(app('uno'), true);
    await expect(saveApp(app('uno', 'Otra'), true)).rejects.toThrow('Ya hay');
    await expect(saveApp({ ...app('dos'), url: 'javascript:alert(1)' }, true)).rejects.toThrow();
    expect((await core.apps.get('uno'))?.name).toBe('uno');
  });

  it('las lunas se validan y viajan en el respaldo', async () => {
    const moon = { name: 'Galería', url: 'https://ejemplo.com/' };
    await expect(saveApp({ ...app('uno'), moons: [{ ...moon, url: 'javascript:alert(1)' }] }, true)).rejects.toThrow();
    await expect(saveApp({ ...app('uno'), moons: [moon, moon, moon, moon] }, true)).rejects.toThrow();
    await saveApp({ ...app('uno'), moons: [moon] }, true);
    const json = await createBackup(true);
    await resetHub();
    await applyBackup(parseBackup(json), 'replace', false);
    expect((await core.apps.get('uno'))?.moons).toEqual([moon]);
  });

  it('quien ya usaba el hub recibe la galería como luna de Atelier, sin perder lo suyo', async () => {
    const old = new Dexie('actualizacion');
    old.version(2).stores({ apps: 'appId', missions: 'id', rewards: 'key, missionId', backups: 'id, appId', settings: 'id', snapshots: '++id' });
    await old.table('apps').bulkAdd([app('atelier-journal', 'Mi taller'), app('uno')]);
    old.close();
    const now = new CoreDatabase('actualizacion');
    expect(await now.apps.get('atelier-journal')).toMatchObject({ name: 'Mi taller', moons: [GALLERY] });
    expect((await now.apps.get('uno'))?.moons).toBeUndefined();
    now.close();
  });

  it('quien ya usaba el hub recibe el CV como luna de Portfolio Tracker, junto a las que tuviera', async () => {
    const own = { name: 'Mía', url: 'https://ejemplo.com/' };
    for (const [moons, expected] of [
      [undefined, [RESUME]],
      [[own], [own, RESUME]],
      [[own, own, own], [own, own, own]],
      [[{ ...RESUME, name: 'Mi CV' }], [{ ...RESUME, name: 'Mi CV' }]],
    ]) {
      await Dexie.delete('con-cv');
      const old = new Dexie('con-cv');
      old.version(3).stores({ apps: 'appId', missions: 'id', rewards: 'key, missionId', backups: 'id, appId', settings: 'id', snapshots: '++id' });
      await old.table('apps').bulkAdd([{ ...app('investment-tracker'), ...(moons && { moons }) }, { ...app('atelier-journal'), moons: [] }]);
      old.close();
      const now = new CoreDatabase('con-cv');
      expect((await now.apps.get('investment-tracker'))?.moons).toEqual(expected);
      expect((await now.apps.get('atelier-journal'))?.moons).toEqual([]); // Quien quitó la Galería no la recibe de nuevo.
      now.close();
    }
  });

  it('utilidades', () => {
    expect(slugify(' Mi Colección #2 ')).toBe('mi-coleccion-2');
    expect(freeColor([app('a')])).toBe(2);
  });
});

describe('importar y exportar', () => {
  it('ida y vuelta completa', async () => {
    await saveApp(app('uno'), true);
    await core.rewards.add(reward);
    await patchSettings({ theme: 'light' });
    const json = await createBackup(true);
    await resetHub();
    expect(await core.apps.count()).toBe(0);
    await applyBackup(parseBackup(json), 'replace', false);
    expect((await core.apps.toArray())[0]?.name).toBe('uno');
    expect((await core.rewards.toArray())[0]).toEqual(reward);
    expect((await getSettings()).theme).toBe('light');
  });

  it('combinar no duplica, conserva lo propio y gana la edición más reciente', async () => {
    const old = { ...app('uno', 'vieja'), updatedAt: '2026-01-01T00:00:00Z' };
    await core.apps.bulkAdd([old, app('dos', 'vieja')]);
    await core.rewards.add(reward);
    const file = parseBackup(await createBackup(false));
    await core.apps.put({ ...old, name: 'nueva', updatedAt: '2026-06-01T00:00:00Z' });
    await core.apps.delete('dos');
    await core.apps.add(app('tres'));
    await applyBackup(file, 'merge', false);
    await applyBackup(file, 'merge', false);
    const names = Object.fromEntries((await core.apps.toArray()).map((a) => [a.appId, a.name]));
    expect(names).toEqual({ uno: 'nueva', dos: 'vieja', tres: 'tres' });
    expect(await core.rewards.count()).toBe(1);
  });

  it('guarda una copia interna antes de reemplazar y permite volver', async () => {
    await saveApp(app('uno'), true);
    await resetHub();
    const [copy] = await core.snapshots.toArray();
    await restoreSnapshot(copy!.json);
    expect(await core.apps.count()).toBe(1);
    for (let i = 0; i < 7; i++) await resetHub();
    expect(await core.snapshots.count()).toBe(5);
  });

  it('rechaza archivos ajenos, dañados o más nuevos', async () => {
    const good = JSON.parse(await createBackup(false)) as Record<string, unknown>;
    expect(() => parseBackup('{')).toThrow('JSON válido');
    expect(() => parseBackup('{"app":"homefinance"}')).toThrow('no es un respaldo de Personal Hub');
    expect(() => parseBackup(JSON.stringify({ ...good, schemaVersion: 99 }))).toThrow('más nueva');
    const data = { ...(good.data as object), apps: [{ appId: 'x' }] };
    expect(() => parseBackup(JSON.stringify({ ...good, data }))).toThrow('datos inválidos');
  });
});

describe('estado de respaldos', () => {
  const entry = (date: string): BackupEntry => ({ id: date, appId: 'uno', date, format: 'json', formatVersion: '1', source: 'manual' });
  it.each([
    [30, [], 'never'],
    [30, ['2026-12-20', '2026-01-01'], 'ok'],
    [7, ['2026-12-20'], 'pending'],
    [0, [], 'off'],
  ])('intervalo %i con %j: %s', (backupIntervalDays, dates, state) => {
    expect(backupStatus({ appId: 'uno', backupIntervalDays }, (dates as string[]).map(entry), '2026-12-29').state).toBe(state);
  });
});
