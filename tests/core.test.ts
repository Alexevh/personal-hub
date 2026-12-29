import Dexie from 'dexie';
import { expect, it } from 'vitest';
import { CoreDatabase } from '../src/db/core';

it.each([['Avance', 'Fitness Tracker'], ['Mi gimnasio', 'Mi gimnasio']])('al actualizar, la ficha «%s» queda como «%s»', async (before, after) => {
  const name = `core-${before}`;
  const old = new Dexie(name);
  old.version(1).stores({ apps: 'appId', missions: 'id', rewards: 'key, missionId', backups: 'id, appId', settings: 'id', snapshots: '++id' });
  await old.table('apps').bulkAdd([{ appId: 'fitness-tracker', name: before, order: 3 }, { appId: 'otra', name: 'Avance' }]);
  old.close();
  const db = new CoreDatabase(name);
  expect(await db.apps.get('fitness-tracker')).toEqual({ appId: 'fitness-tracker', name: after, order: 3 });
  expect((await db.apps.get('otra'))?.name).toBe('Avance');
  db.close();
});
