import { parseISO } from 'date-fns';
import { daysBetween, toDay } from '../events/days';
import type { HubApp } from '../models/types';
import type { SharedState } from './sharedStore';

export type ConnectionState = 'connected' | 'stale' | 'events' | 'none' | 'incompatible' | 'invalid' | 'disabled';

export const STALE_DAYS = 30;

export const CONNECTION: Record<ConnectionState, { label: string; hint: string }> = {
  connected: { label: 'Conectada', hint: 'Publica su resumen en este navegador.' },
  stale: { label: 'Sin novedades', hint: `Está integrada, pero hace más de ${STALE_DAYS} días que no publica.` },
  events: { label: 'Solo eventos', hint: 'Publica eventos, pero todavía no un resumen.' },
  none: { label: 'Sin integrar', hint: 'Funciona como acceso directo. Para ver sus datos, la app tiene que publicar un resumen.' },
  incompatible: { label: 'Versión más nueva', hint: 'La app usa una versión del protocolo que este hub no conoce. Actualizá el hub.' },
  invalid: { label: 'Datos inválidos', hint: 'La app publicó un resumen que no cumple el protocolo. Se ignora.' },
  disabled: { label: 'Desactivada', hint: 'No aparece en el centro ni suma a misiones.' },
};

export function connectionOf(app: HubApp, shared: SharedState, withEvents: ReadonlySet<string>, today: string): ConnectionState {
  if (!app.enabled) return 'disabled';
  const reading = shared.manifests.get(app.appId);
  if (!reading) return withEvents.has(app.appId) ? 'events' : 'none';
  if (reading.status !== 'ok') return reading.status;
  return daysBetween(toDay(parseISO(reading.manifest.lastUpdated)), today) > STALE_DAYS ? 'stale' : 'connected';
}

export const isLinked = (state: ConnectionState): boolean => state === 'connected' || state === 'stale' || state === 'events';
