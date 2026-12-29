// Capturas del README, con datos inventados. Necesita dist/ y Chrome: npm run build && npm run screenshots
import { mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = `${root}docs/img/`;
await mkdir(out, { recursive: true });
const client = await readFile(`${root}public/demo/hub-client.iife.js`, 'utf8');
const server = await preview({ root, logLevel: 'error', preview: { port: 4196, strictPort: true } });
const browser = await chromium.launch({ channel: 'chrome' });

/** Publica como lo harían las apps: cada una en una etapa distinta. */
async function publishExamples() {
  const day = (ago) => {
    const d = new Date();
    d.setDate(d.getDate() - ago);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  // Azar con semilla: las capturas salen iguales cada vez.
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const apps = [
    ['fitness-tracker', 'Fitness Tracker', 'dumbbell', 330, 0.72, [['Entrenamiento de fuerza', 'entrenamiento'], ['Pasos y sueño registrados', 'bienestar'], ['Entrenamiento de karate', 'karate'], ['Pesaje registrado', 'peso']], { level: 9, xp: 2480, stats: { 'Días seguidos con registro': 12 }, goals: [['Pesas de la semana', 110, 150, 'min'], ['Karate de la semana', 3, 3, 'h']] }],
    ['reading-tracker', 'The Library Quest', 'book-open', 170, 0.62, [['Lectura de «Fundación», 24 páginas', 'lectura'], ['Lectura de «Yo, robot», 18 páginas', 'lectura']], { level: 4, xp: 2310, stats: { 'Racha de lectura (días)': 9 }, goals: [['Libros del año', 9, 12, 'libros'], ['Páginas del año', 3120, 4000, 'páginas']] }],
    ['homefinance', 'Finanzas del Hogar', 'coins', 760, 0.92, [['Gasto registrado', 'gasto'], ['Gasto diario registrado', 'gasto'], ['Ingreso registrado', 'ingreso']], { stats: { 'Movimientos del mes': 41 }, goals: [['Saldos de ahorro del mes', 3, 4, 'cuentas']] }],
    ['investment-tracker', 'Portfolio Tracker', 'chart-line', 120, 0.32, [['Compra registrada', 'inversion'], ['Dividendo cobrado', 'dividendo'], ['Opción vendida', 'inversion']], { stats: { 'Posiciones abiertas': 8 } }],
    ['atelier-journal', 'Atelier', 'palette', 60, 0.24, [['Sesión de pintura en «Marina»', 'pintura'], ['Idea anotada', 'idea']], { stats: { 'Obras en curso': 2 } }],
  ];
  for (const [appId, appName, icon, days, chance, kinds, { goals = [], ...rest }] of apps) {
    const recentEvents = [];
    for (let i = days; i >= 0; i--) {
      if (random() > chance && i > 1) continue;
      const [description, category] = kinds[Math.floor(random() * kinds.length)];
      recentEvents.push({ id: `ejemplo-${i}`, date: day(i), description, category });
    }
    const achieved = { 'fitness-tracker': [40, 'Objetivo de peso alcanzado', 'proyecto'], 'atelier-journal': [20, 'Obra terminada: «Marina»', 'hito'] }[appId];
    if (achieved) recentEvents.push({ id: 'ejemplo-logro', date: day(achieved[0]), description: achieved[1], category: achieved[2] });
    const result = await window.PersonalHubClient.publishHubSummary(
      { appId, appName, appDescription: '', appUrl: `https://alexevh.github.io/${appId}/`, icon, ...rest, recentEvents, goals: goals.map(([name, current, target, unit]) => ({ id: name, name, current, target, unit, completed: current >= target })) },
      { replaceEvents: true },
    );
    if (!result.ok) throw new Error(result.message);
  }
  for (const [appId, ago] of [['fitness-tracker', 3], ['reading-tracker', 11], ['homefinance', 45], ['investment-tracker', 6]]) {
    const date = new Date(Date.now() - ago * 864e5).toISOString();
    await window.PersonalHubClient.publishHubBackup(appId, { id: date, date, format: 'json', formatVersion: '1' });
  }
}

/** Escenas de la lámina de acontecimientos: tipo, semilla y segundo. Se eligen con el laboratorio (?cosmos). */
const SCENES = [
  ['nodriza', 23, 49],
  ['pozo', 23, 49],
  ['supernova', 11, 110],
  ['escaramuza', 23, 49],
  ['cometa', 23, 49],
  ['desfile', 23, 49],
];

try {
  const context = await browser.newContext({ viewport: { width: 1360, height: 860 }, colorScheme: 'dark', locale: 'es-UY', serviceWorkers: 'block' });
  context.setDefaultTimeout(10_000);
  const page = await context.newPage();
  const go = async (path) => {
    await page.goto(`http://localhost:4196/#${path}`);
    await page.waitForTimeout(700);
  };
  const shot = (name, options) => page.screenshot({ path: `${out}${name}.png`, ...options });
  /** Abre el mapa con un acontecimiento ya empezado: es el máximo, así que no se suma ninguno al azar. */
  const mapWith = async (...event) => {
    await page.evaluate(([type, seed, at]) => {
      const now = Date.now();
      sessionStorage.setItem('personal-hub:cosmos', JSON.stringify({ active: [{ type, seed, start: now - at * 1000, duration: 400 }], recent: [], nextAt: now + 6e5, seenAt: now }));
    }, event);
    await page.reload();
    await go('/');
    await page.waitForTimeout(1000);
  };
  await go('/');
  await page.evaluate(client.replace(/^var /, 'window.').replace(/^"use strict";/, ''));
  await page.evaluate(publishExamples);
  await go('/misiones');
  for (const name of ['Entrenar tres veces', 'Leer cinco días', 'Tres frentes', 'Siete días en marcha']) {
    await page.getByRole('button', { name: new RegExp(name) }).first().click();
    const save = page.getByRole('dialog').getByRole('button', { name: /Guardar|Crear/ });
    if (await save.waitFor({ timeout: 1500 }).then(() => true, () => false)) await save.click();
    await page.waitForTimeout(400);
  }
  await page.waitForTimeout(8000); // Que se vayan los avisos.
  await shot('misiones');
  await mapWith('nebulosa', 5, 150);
  await shot('primer-radiante');
  await page.setViewportSize({ width: 1360, height: 1000 }); // Que la ficha entre sin desplazar la página.
  await page.getByRole('button', { name: /^Fitness Tracker:/ }).click();
  await page.waitForTimeout(600);
  await shot('ficha', { clip: { x: 0, y: 0, width: 1000, height: 930 } });
  await page.setViewportSize({ width: 1360, height: 860 });
  await page.keyboard.press('Escape');
  const scenes = [];
  for (const [type, seed, t] of SCENES) {
    await page.goto(`http://localhost:4196/?cosmos=${type}&semilla=${seed}&t=${t}&pausa#/`);
    await page.getByRole('form', { name: 'Laboratorio de acontecimientos' }).waitFor();
    await page.waitForTimeout(900);
    const map = page.getByRole('region', { name: 'Galaxia de aplicaciones' });
    scenes.push([await page.getByLabel('Acontecimiento', { exact: true }).evaluate((e) => e.selectedOptions[0].text), (await map.screenshot()).toString('base64')]);
  }
  const sheet = await context.newPage();
  await sheet.setContent(`<body style="margin:0;background:#050d15;color:#ffce8c;font:22px Georgia,serif"><div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;padding:12px">${scenes.map(([name, png]) => `<figure style="margin:0"><img style="display:block;width:100%" src="data:image/png;base64,${png}"><figcaption style="padding:6px 4px;text-align:center">${name}</figcaption></figure>`).join('')}</div>`);
  await sheet.waitForTimeout(300);
  await sheet.screenshot({ path: `${out}acontecimientos.png`, fullPage: true });
  await sheet.close();
  await go('/calendario');
  await shot('calendario');
  await go('/aplicaciones');
  await page.getByRole('button', { name: 'Agregar aplicación' }).click();
  await page.getByLabel('Nombre').fill('Mi app nueva');
  await page.getByLabel('Dirección').fill('https://alexevh.github.io/mi-app-nueva/');
  await page.getByLabel('Descripción').fill('Lo que sea que quiera seguir.');
  await page.waitForTimeout(300);
  await shot('agregar-app');
  await page.keyboard.press('Escape');
  await go('/configuracion');
  await page.getByRole('group', { name: 'Consola' }).getByRole('button', { name: 'Multivac' }).click();
  await go('/');
  await shot('multivac');
  await page.setViewportSize({ width: 390, height: 800 });
  await go('/configuracion');
  await page.getByRole('group', { name: 'Consola' }).getByRole('button', { name: 'Primer Radiante' }).click();
  await mapWith('nodriza', 8, 120);
  await shot('movil');
} finally {
  await browser.close();
  await server.close();
}
