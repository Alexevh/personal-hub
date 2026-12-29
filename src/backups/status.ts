import { parseISO } from 'date-fns';
import { daysBetween, toDay } from '../events/days';
import type { BackupEntry, HubApp } from '../models/types';

export type BackupState = 'ok' | 'pending' | 'never' | 'off';

export interface BackupStatus {
  state: BackupState;
  last: BackupEntry | null;
  ageDays: number | null;
}

export function backupStatus(app: Pick<HubApp, 'appId' | 'backupIntervalDays'>, entries: BackupEntry[], today: string): BackupStatus {
  let last: BackupEntry | null = null;
  for (const e of entries) {
    if (e.appId === app.appId && (!last || Date.parse(e.date) > Date.parse(last.date))) last = e;
  }
  const ageDays = last ? Math.max(0, daysBetween(toDay(parseISO(last.date)), today)) : null;
  if (!app.backupIntervalDays) return { state: 'off', last, ageDays };
  if (ageDays === null) return { state: 'never', last, ageDays };
  return { state: ageDays >= app.backupIntervalDays ? 'pending' : 'ok', last, ageDays };
}
