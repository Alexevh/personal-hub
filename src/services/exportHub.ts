import { format } from 'date-fns';
import { recordBackup } from '../backups/service';
import { BACKUP_FORMAT, createBackup, download, SCHEMA_VERSION } from './transfer';

/** Descarga el respaldo del hub y deja constancia en el historial. */
export async function exportHub(includeShared: boolean): Promise<void> {
  const now = new Date();
  const json = await createBackup(includeShared);
  const fileName = `personal-hub-${format(now, 'yyyy-MM-dd-HHmm')}.json`;
  download(json, fileName);
  await recordBackup({ appId: 'personal-hub', date: now.toISOString(), format: BACKUP_FORMAT, formatVersion: String(SCHEMA_VERSION), fileName, sizeBytes: new Blob([json]).size, source: 'hub' });
}
