import { core, GALLERY, getSettings, RESUME } from '../db/core';
import type { ColorSlot, HubApp, Moon } from '../models/types';
import { appSchema } from '../validation/schemas';

export function newApp(patch: Partial<HubApp> & Pick<HubApp, 'appId'>): HubApp {
  const now = new Date().toISOString();
  return {
    name: '',
    description: '',
    url: '',
    icon: 'compass',
    color: 1,
    enabled: true,
    isDemo: false,
    order: Date.now(),
    backupIntervalDays: 30,
    backupFormat: 'JSON propio de la app',
    backupFormatVersion: '',
    createdAt: now,
    updatedAt: now,
    ...patch,
  };
}

const BASE = 'https://alexevh.github.io/';
const MOONS: Record<string, Moon[]> = { 'atelier-journal': [GALLERY], 'investment-tracker': [RESUME] };

/** Apps ya publicadas. El appId es el nombre del repositorio, y es el que cada una debe usar al integrarse. */
export const SUGGESTED_APPS: HubApp[] = (
  [
    ['fitness-tracker', 'Fitness Tracker', 'Peso, medidas, entrenamiento, sueño y ayunos.', 'dumbbell', 2],
    ['reading-tracker', 'The Library Quest', 'Tu aventura de lectura, página a página.', 'book-open', 7],
    ['homefinance', 'Finanzas del Hogar', 'Ingresos, gastos y ahorro de la casa.', 'coins', 4],
    ['investment-tracker', 'Portfolio Tracker', 'Acciones, opciones, dividendos y snapshots.', 'chart-line', 1],
    ['atelier-journal', 'Atelier', 'Diario del proceso de cada pintura al óleo.', 'palette', 5],
  ] as [string, string, string, string, ColorSlot][]
).map(([appId, name, description, icon, color], order) =>
  newApp({ appId, name, description, icon, color, url: `${BASE}${appId}/`, order, ...(MOONS[appId] ? { moons: MOONS[appId] } : {}) }),
);

/** Solo la primera vez. Si después se elimina alguna, no vuelve a aparecer. */
export async function seedApps(): Promise<void> {
  await core.transaction('rw', core.apps, core.settings, async () => {
    const settings = await getSettings();
    if (settings.seeded) return;
    if (!(await core.apps.count())) await core.apps.bulkAdd(SUGGESTED_APPS);
    await core.settings.put({ ...settings, seeded: true });
  });
}

export async function saveApp(draft: HubApp, isNew: boolean): Promise<void> {
  const app = { ...appSchema.parse(draft), updatedAt: new Date().toISOString() };
  if (!isNew) {
    await core.apps.put(app);
    return;
  }
  await core.transaction('rw', core.apps, async () => {
    if (await core.apps.get(app.appId)) throw new Error(`Ya hay una aplicación con el identificador «${app.appId}».`);
    await core.apps.add(app);
  });
}

/** Quita la app del hub. No toca la base de la app ni lo que ella publicó. */
export const deleteApp = (appId: string) => core.apps.delete(appId);

export async function moveApp(apps: HubApp[], appId: string, step: -1 | 1): Promise<void> {
  const list = [...apps];
  const from = list.findIndex((a) => a.appId === appId);
  const to = from + step;
  if (from < 0 || to < 0 || to >= list.length) return;
  [list[from], list[to]] = [list[to]!, list[from]!];
  await core.transaction('rw', core.apps, () => Promise.all(list.map((a, order) => core.apps.update(a.appId, { order }))));
}

export function freeColor(apps: HubApp[]): ColorSlot {
  const slots: ColorSlot[] = [1, 2, 3, 4, 5, 6, 7, 8];
  const uses = (s: ColorSlot) => apps.filter((a) => a.color === s).length;
  return slots.reduce((best, s) => (uses(s) < uses(best) ? s : best));
}

export const slugify = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
