import { broadcast, listen } from '../../packages/hub-client/src/db';
import { core } from '../db/core';
import type { BackupEntry } from '../models/types';
import { backupEntrySchema } from '../validation/schemas';

/** `add`, no `put`: un registro existente nunca se pisa. */
export const recordBackup = async (entry: Omit<BackupEntry, 'id'>): Promise<void> => {
  await core.backups.add(backupEntrySchema.parse({ ...entry, id: crypto.randomUUID() }));
};

export const deleteBackupEntry = (id: string) => core.backups.delete(id);

/**
 * Le pide a una app abierta que inicie su propia exportación. Devuelve false si ninguna pestaña contesta.
 * El hub nunca recibe el archivo: la app lo descarga y deja constancia con publishHubBackup().
 */
export function requestAppBackup(appId: string, timeoutMs = 1500): Promise<boolean> {
  const requestId = crypto.randomUUID();
  return new Promise((resolve) => {
    const finish = (answered: boolean) => {
      clearTimeout(timer);
      stop();
      resolve(answered);
    };
    const stop = listen((m) => {
      if (m.type === 'backup-ack' && m.requestId === requestId) finish(true);
    });
    const timer = setTimeout(() => finish(false), timeoutMs);
    broadcast({ type: 'backup-request', appId, requestId });
  });
}
