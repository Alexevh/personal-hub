/*
 * Prueba de punta a punta en Chrome sobre dist/, servido en /personal-hub/ como en GitHub Pages.
 * Uso: npm run build && npm run e2e          · un solo escenario: npm run e2e -- respaldo · capturas: SHOTS=carpeta
 */
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname;
  try {
    assert(path.startsWith('/personal-hub/'));
    const file = normalize(join(DIST, path.slice('/personal-hub/'.length) || 'index.html'));
    assert(file.startsWith(normalize(DIST)));
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const ORIGIN = `http://127.0.0.1:${server.address().port}`;
const URL_HUB = `${ORIGIN}/personal-hub/`;
const browser = await chromium.launch({ channel: 'chrome' });
const problems = [];

const SHIFT = new Date(2026, 11, 30, 12).getTime() - Date.now();
function watch(context) {
  context.setDefaultTimeout(8000);
  // Siempre miércoles 30/12/2026: las misiones de la semana y del mes dependen del día en que se corre.
  context.addInitScript((shift) => {
    const Real = Date;
    globalThis.Date = class extends Real {
      constructor(...args) {
        super(...(args.length ? args : [Real.now() + shift]));
      }
      static now() {
        return Real.now() + shift;
      }
    };
  }, SHIFT);
  context.on('weberror', (e) => problems.push(`excepción: ${e.error().message}`));
  context.on('console', (m) => m.type() === 'error' && problems.push(`consola: ${m.text()}`));
  context.on('request', (r) => {
    if (!/^(blob|data):/.test(r.url()) && !r.url().startsWith(ORIGIN)) problems.push(`conexión externa: ${r.url()}`);
  });
  return context;
}
const fresh = async (options) => watch(await browser.newContext({ locale: 'es-UY', viewport: { width: 1360, height: 900 }, ...options }));
const go = (page, route) => page.goto(`${URL_HUB}#${route}`);
const button = (page, name, exact = true) => page.getByRole('button', { name, exact });
const see = (page, text) => page.getByText(text).first().waitFor();
const totalXp = async (page) => {
  await go(page, '/misiones');
  return (await page.getByText(/XP en total/).textContent()).split(' XP')[0];
};
const loadDemo = async (page) => {
  await go(page, '/configuracion');
  await button(page, 'Cargar la demostración').click();
  await button(page, 'Quitar la demostración').waitFor();
  await see(page, /Misión cumplida: Dos mundos/); // La recompensa se asienta un instante después.
};

const scenarios = {
  async 'lanzador, gestión y persistencia al cerrar el navegador'() {
    const dir = await mkdtemp(join(tmpdir(), 'hub-e2e-'));
    try {
      let context = watch(await chromium.launchPersistentContext(dir, { channel: 'chrome', locale: 'es-UY' }));
      let page = context.pages()[0];
      await go(page, '/');
      await page.locator('article').first().waitFor();
      assert.equal(await page.locator('article').count(), 5);
      const link = page.locator('article a').first();
      assert.equal(await link.getAttribute('target'), '_blank');
      assert.match(await link.getAttribute('href'), /^https:\/\/alexevh\.github\.io\/fitness-tracker\/$/);

      await go(page, '/aplicaciones');
      await button(page, 'Agregar aplicación').click();
      await button(page, 'Guardar').click();
      await see(page, 'es obligatorio');
      await page.getByLabel('Nombre').fill('Jardín');
      await page.getByLabel('Dirección').fill('javascript:alert(1)');
      await button(page, 'Guardar').click();
      await see(page, 'tiene que ser una dirección http(s) completa');
      await page.getByLabel('Dirección').fill('https://ejemplo.github.io/jardin/');
      await button(page, 'leaf').click();
      await button(page, 'Rojo').click();
      await button(page, 'Guardar').click();
      const row = page.getByRole('listitem').filter({ hasText: 'ejemplo.github.io/jardin' });
      await row.getByRole('button', { name: 'Editar' }).click();
      await button(page, 'Agregar luna').click();
      await button(page, 'Guardar').click();
      await see(page, 'es obligatorio');
      await page.getByLabel('Luna 1', { exact: true }).fill('Vivero');
      await page.getByLabel('Enlace de la luna 1').fill('https://ejemplo.com/vivero');
      await button(page, 'Guardar').click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
      await row.getByRole('button', { name: 'Editar' }).click();
      assert.equal(await page.getByLabel('Luna 1', { exact: true }).inputValue(), 'Vivero');
      assert.equal(await page.getByLabel('Identificador').inputValue(), 'jardin');
      await page.getByLabel('Nombre').fill('Mi jardín');
      await button(page, 'Guardar').click();
      await row.getByText('Mi jardín').waitFor();
      await row.getByRole('button', { name: 'Subir' }).click();
      const other = page.getByRole('listitem').filter({ hasText: 'atelier-journal' });
      await other.getByRole('button', { name: 'Desactivar' }).click();
      await other.getByText('Desactivada').waitFor();
      await other.getByRole('button', { name: 'Quitar' }).click();
      await button(page, 'Cancelar').click();
      await other.getByRole('button', { name: 'Quitar' }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Quitar' }).click();
      await other.waitFor({ state: 'detached' });
      await go(page, '/configuracion');
      await page.getByRole('group', { name: 'Consola' }).getByRole('button', { name: 'Multivac' }).click();
      await page.locator('html[data-theme=light]').waitFor();
      await context.close();

      context = watch(await chromium.launchPersistentContext(dir, { channel: 'chrome', locale: 'es-UY' }));
      page = context.pages()[0];
      await go(page, '/aplicaciones');
      await see(page, 'Mi jardín');
      assert.equal(await page.locator('html').getAttribute('data-theme'), 'light');
      assert.equal(await page.getByRole('listitem').filter({ hasText: 'atelier-journal' }).count(), 0);
      await context.close();
    } finally {
      // Windows puede retener el perfil un momento después de cerrar Chrome.
      await rm(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }).catch(() => console.warn(`  quedó un perfil temporal en ${dir}`));
    }
  },

  async 'integración en vivo, misiones sin XP duplicado y respaldo pedido'() {
    const context = await fresh({ acceptDownloads: true });
    const page = await context.newPage();
    await loadDemo(page);
    await go(page, '/');
    const card = page.locator('article').filter({ hasText: 'Dojo de prueba' });
    await card.getByText('Conectada').waitFor();
    await card.getByText('475 XP').waitFor();
    const before = await totalXp(page);

    await go(page, '/');
    const opening = context.waitForEvent('page');
    await card.getByRole('link').click();
    const demo = await opening;
    await demo.getByText('Resumen publicado').waitFor();
    await demo.reload(); // Vuelve a publicar los mismos eventos.
    await demo.getByText('Resumen publicado').waitFor();
    assert.equal(await totalXp(page), before, 'republicar no debe cambiar el XP');

    await demo.locator('#what').selectOption('Kumite con el grupo');
    await demo.locator('#save').click();
    await demo.getByText('20 registros').waitFor();
    await go(page, '/actividad');
    await page.getByText('Kumite con el grupo').first().waitFor();
    await go(page, '/');
    await card.getByText('500 XP').waitFor(); // Llegó sin recargar el hub.

    await go(page, '/respaldos');
    const row = page.getByRole('listitem').filter({ hasText: 'Dojo' });
    await row.getByRole('button', { name: 'Pedir a la app' }).click();
    await demo.getByText('te pide un respaldo').waitFor();
    const download = demo.waitForEvent('download');
    await demo.locator('#request-yes').click();
    assert.match((await download).suggestedFilename(), /^demo-dojo-.*\.json$/);
    await row.getByText('Al día').waitFor();
    await row.getByRole('button', { name: 'Ver historial' }).click();
    await see(page, /informado por la app/);
    await page.keyboard.press('Escape');

    const manual = page.getByRole('listitem').filter({ hasText: 'Fitness Tracker' });
    await manual.getByRole('button', { name: 'Registrar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Registrar' }).click();
    await manual.getByText('Al día').waitFor();

    await demo.locator('#share').uncheck();
    await demo.getByText('Ya no se comparte').waitFor();
    assert.match(await demo.locator('#summary').textContent(), /20 registros/, 'la app conserva sus datos');
    await go(page, '/');
    await card.getByText('Sin integrar').waitFor();

    await go(page, '/configuracion');
    await button(page, 'Quitar la demostración').click();
    await button(page, 'Cargar la demostración').waitFor();
    assert.equal(await totalXp(page), '0');
    await context.close();
  },

  async 'crear, pausar y eliminar una misión propia'() {
    const context = await fresh();
    const page = await context.newPage();
    await loadDemo(page);
    const before = Number(await totalXp(page));
    await button(page, 'Nueva misión').click();
    await page.getByLabel('Nombre').fill('Una por mes');
    await page.getByLabel('Meta').fill('1');
    await page.getByLabel('Período').selectOption('monthly');
    await page.getByLabel('Recompensa (XP)').fill('35');
    await page.getByRole('dialog').getByLabel('Dojo de prueba').check();
    await button(page, 'Guardar').click();
    await see(page, /Misión cumplida: Una por mes/);
    await page.getByText(new RegExp(`^${before + 35} XP en total`)).waitFor();
    const card = page.locator('article').filter({ hasText: 'Una por mes' });
    await card.getByRole('button', { name: 'Editar' }).click();
    assert(await page.getByLabel('Período').isDisabled());
    await page.getByLabel('Meta').fill('2');
    await button(page, 'Guardar').click();
    await card.getByText('de 2 eventos').waitFor();
    await card.getByRole('button', { name: 'Pausar' }).click();
    await card.getByRole('button', { name: 'Reactivar' }).click();
    await card.getByRole('button', { name: 'Eliminar' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Eliminar' }).click();
    await card.waitFor({ state: 'detached' });
    assert.equal(Number(await totalXp(page)), before + 35);
    await context.close();
  },

  async 'exportar, vaciar e importar'() {
    const context = await fresh({ acceptDownloads: true });
    const page = await context.newPage();
    await loadDemo(page);
    const xp = await totalXp(page);
    await go(page, '/configuracion');
    const wait = page.waitForEvent('download');
    await button(page, 'Exportar').click();
    const path = await (await wait).path();
    await button(page, 'Vaciar el hub').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Vaciar' }).click();
    await see(page, 'El hub quedó vacío.');
    await go(page, '/');
    await see(page, 'Todavía no hay aplicaciones a la vista');
    await go(page, '/configuracion');
    const input = page.locator('input[type=file]');
    await input.setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"a":1}') });
    await see(page, /no es un respaldo de Personal Hub/);
    for (const [option, action] of [['Reemplazar todo', 'Reemplazar mis datos'], ['Combinar con lo que tengo', 'Combinar']]) {
      await input.setInputFiles(path);
      await page.getByRole('radio', { name: option }).check();
      await button(page, action).click();
      await page.getByRole('dialog').waitFor({ state: 'detached' });
    }
    assert.equal(await totalXp(page), xp);
    await go(page, '/aplicaciones');
    await see(page, 'Atelier');
    assert.equal(await page.getByRole('button', { name: 'Editar' }).count(), 7);
    await context.close();
  },

  async 'sin conexión, incluso si otra app borró las cachés'() {
    const context = await fresh();
    const page = await context.newPage();
    await go(page, '/');
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.waitForFunction(() => navigator.serviceWorker.controller);
    // Lo que hace el service worker viejo de Fitness Tracker al activarse.
    await page.evaluate(async () => {
      await caches.open('de-otra-app');
      for (const k of await caches.keys()) if (k !== 'de-otra-app') await caches.delete(k);
    });
    await page.reload();
    await page.waitForFunction(async () => {
      const mine = (await caches.keys()).find((k) => k.startsWith('personal-hub-'));
      return mine && (await (await caches.open(mine)).keys()).length > 20;
    });
    assert(await page.evaluate(() => caches.has('de-otra-app')), 'el hub no toca cachés ajenas');
    await context.setOffline(true);
    await page.reload();
    await page.locator('article').first().waitFor();
    await go(page, '/estadisticas');
    await see(page, 'Todavía no hay datos para medir');
    await page.goto(`${URL_HUB}demo/index.html?app=demo-dojo`);
    await page.getByText('Resumen publicado').waitFor();
    await context.close();
  },

  async 'las dos consolas y la predicción'() {
    const context = await fresh();
    const page = await context.newPage();
    await go(page, '/');
    const galaxy = page.getByRole('region', { name: 'Galaxia de aplicaciones' });
    const worlds = galaxy.locator('.world');
    await worlds.first().waitFor();
    assert.equal(await worlds.count(), 5);
    await worlds.first().click();
    const link = galaxy.getByRole('dialog', { name: 'Fitness Tracker' }).getByRole('link', { name: 'Ir a la aplicación' });
    assert.equal(await link.getAttribute('target'), '_blank');
    assert.match(await link.getAttribute('href'), /fitness-tracker/);
    await page.keyboard.press('Escape');
    assert.equal(await galaxy.getByRole('dialog').count(), 0);
    assert(await worlds.first().evaluate((e) => e === document.activeElement), 'el foco vuelve al planeta');
    for (const [name, url] of [[/^Galería, luna de Atelier/, 'https://alexandreatelier.hyemintech.com/'], [/^CV, luna de Portfolio Tracker/, 'https://ceocv.hyemintech.com/']]) {
      const moon = galaxy.getByRole('link', { name });
      assert.equal(await moon.getAttribute('href'), url);
      assert.equal(await moon.getAttribute('target'), '_blank');
      await moon.click({ trial: true }); // Falla si el planeta u otra capa la tapa.
    }
    await see(page, /la proyección aparece con cuatro semanas/);
    await page.getByRole('button', { name: /^Multivac/ }).click();
    const screen = page.getByRole('region', { name: 'Pantalla de Multivac' });
    await screen.getByRole('button', { name: '¿Cómo vengo?' }).click();
    await screen.getByText(/Datos insuficientes para una respuesta significativa/).waitFor();
    await loadDemo(page);
    await go(page, '/');
    await screen.getByText(/Tres visitas al dojo/).waitFor();
    await screen.getByRole('button', { name: '¿Cómo vengo?' }).click();
    await screen.getByText(/si seguís igual: cerca de \d+/).waitFor();
    await screen.getByRole('button', { name: '¿Qué hice?' }).click();
    await screen.getByText('Sesión de kata').first().waitFor();
    const consult = async (text) => {
      await screen.getByLabel('Consultar a Multivac').fill(text);
      await page.keyboard.press('Enter');
    };
    await consult('¿Se puede revertir la entropía?');
    await screen.getByText(/Datos insuficientes para una respuesta significativa/).waitFor();
    await consult('¿cómo va el dojo?');
    await screen.getByText(/eventos? en 7 días/).last().waitFor();
    await screen.getByText('Sesión de kata').first().waitFor();
    await page.getByRole('button', { name: /^Primer Radiante/ }).click();
    await see(page, /probabilidad de cumplirla: \d+ %/);
    await galaxy.getByRole('button', { name: /^Dojo de prueba: colonia/ }).click();
    const menu = galaxy.getByRole('dialog', { name: 'Dojo de prueba' });
    await menu.getByText('Próxima mejora: ciudades').waitFor();
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'menu.png') });
    await menu.getByRole('link', { name: 'Ver la actividad de Dojo de prueba' }).click();
    await page.getByRole('button', { name: 'Dojo de prueba', pressed: true }).waitFor();
    await context.close();
  },

  async 'acontecimientos del mapa'() {
    const context = await fresh();
    const page = await context.newPage();
    const ink = () => page.evaluate(() => [...document.querySelectorAll('canvas[data-cosmos]')].filter((c) => c.width).reduce((n, c) => n + c.getContext('2d').getImageData(0, 0, c.width, c.height).data.filter((v, i) => i % 4 === 3 && v).length, 0));
    const until = async (test, what) => {
      for (let i = 0; i < 30; i++) {
        if (test(await ink())) return;
        await page.waitForTimeout(150);
      }
      assert.fail(what);
    };
    await loadDemo(page);
    // Uno en curso, de una visita anterior, y otro que terminó mientras tanto.
    const now = Date.now() + SHIFT;
    const going = { type: 'nebulosa', seed: 5, start: now - 100_000, duration: 400 };
    await page.evaluate((a) => sessionStorage.setItem('personal-hub:cosmos', JSON.stringify(a)), { active: [going, { type: 'cometa', seed: 3, start: now - 200_000, duration: 90 }], recent: [], nextAt: now + 600_000, seenAt: now - 60_000 });
    await page.reload();
    await go(page, '/');
    await until((n) => n > 1000, 'el acontecimiento en curso no se ve');
    await page.getByRole('article', { name: 'Acontecimiento en curso' }).getByText('Nebulosa temporal').waitFor();
    await page.waitForTimeout(1200);
    const { active } = await page.evaluate(() => JSON.parse(sessionStorage.getItem('personal-hub:cosmos')));
    assert.deepEqual(active, [going]);
    await go(page, '/configuracion');
    await page.getByRole('group', { name: 'Acontecimientos' }).getByRole('button', { name: 'Ninguno' }).click();
    await go(page, '/');
    await page.locator('canvas[data-cosmos]').first().waitFor({ state: 'attached' });
    await page.waitForTimeout(1300);
    assert.equal(await ink(), 0);
    assert.equal(await page.getByRole('article', { name: 'Acontecimiento en curso' }).count(), 0);
    // Laboratorio: el mismo tipo, semilla y momento dan el mismo dibujo.
    const lab = async () => {
      await page.goto(`${URL_HUB}?cosmos=convoy&semilla=42&t=90&pausa#/`);
      await page.getByRole('form', { name: 'Laboratorio de acontecimientos' }).waitFor();
      await until((n) => n > 50, 'el laboratorio no dibuja');
      await page.waitForTimeout(400);
      return ink();
    };
    assert.equal(await lab(), await lab());
    await button(page, 'Tipo siguiente').click();
    assert.equal(await page.getByLabel('Acontecimiento', { exact: true }).inputValue(), 'carguero');
    if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, 'laboratorio.png') });
    await context.close();
  },
  async 'navegación móvil y calendario semanal'() {
    const context = await fresh({ viewport: { width: 375, height: 780 } });
    const page = await context.newPage();
    await loadDemo(page);
    await go(page, '/');
    const worlds = page.locator('.world');
    await worlds.first().waitFor();
    for (let i = 0; i < (await worlds.count()); i++) {
      await worlds.nth(i).click();
      // La ficha entera queda a la vista, sin que la tape la barra de abajo.
      await page.waitForFunction(() => {
        const menu = document.querySelector('.world ~ [role=dialog]')?.getBoundingClientRect();
        return menu && menu.top >= 0 && menu.left >= 0 && menu.right <= innerWidth && menu.bottom <= innerHeight - 56;
      }, null, { timeout: 4000 });
      await page.keyboard.press('Escape');
    }
    await go(page, '/calendario');
    await button(page, 'Semana').click();
    await button(page, 'Semana anterior').click();
    await button(page, 'Hoy').click();
    await button(page, 'Más').click();
    await page.getByRole('dialog').getByRole('link', { name: 'Respaldos' }).click();
    await page.getByRole('heading', { name: 'Respaldos', exact: true }).waitFor();
    await context.close();
  },
};

const ROUTES = ['/', '/misiones', '/calendario', '/actividad', '/estadisticas', '/respaldos', '/aplicaciones', '/configuracion'];
const SIZES = { escritorio: { width: 1360, height: 900 }, tablet: { width: 820, height: 1100 }, movil: { width: 375, height: 780 } };
for (const [size, viewport] of Object.entries(SIZES)) {
  scenarios[`pantallas en ${size}, ambos temas`] = async () => {
    const context = await fresh({ viewport });
    const page = await context.newPage();
    await loadDemo(page);
    for (const [theme, label] of [['dark', 'Primer Radiante'], ['light', 'Multivac']]) {
      await go(page, '/configuracion');
      await page.getByRole('group', { name: 'Consola' }).getByRole('button', { name: label }).click();
      await page.locator(`html[data-theme=${theme}]`).waitFor();
      for (const route of ROUTES) {
        await go(page, route);
        await page.locator('main h1').first().waitFor({ state: 'attached' });
        if (route === '/' || route === '/estadisticas') await page.locator('.recharts-bar').first().waitFor();
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
        assert(overflow <= 0, `${route} desborda ${overflow}px`);
        const unnamed = await page.evaluate(() => [...document.querySelectorAll('button, a')].filter((e) => !(e.getAttribute('aria-label') || e.textContent.trim())).length);
        assert.equal(unnamed, 0, `${route}: controles sin nombre`);
        if (process.env.SHOTS) await page.screenshot({ path: join(process.env.SHOTS, `${size}-${theme}-${route.slice(1) || 'centro'}.png`), fullPage: true });
      }
    }
    await context.close();
  };
}

// Un escenario colgado no puede frenar a los demás ni dejar el proceso abierto.
const DEADLINE = 45_000;
const only = process.argv[2];
const chosen = Object.entries(scenarios).filter(([name]) => !only || name.includes(only));
const results = await Promise.all(
  chosen.map(async ([name, run]) => {
    const start = Date.now();
    let timer;
    try {
      await Promise.race([run(), new Promise((_, no) => (timer = setTimeout(() => no(new Error('superó el tiempo límite')), DEADLINE)))]);
      console.log(`✓ ${name} (${((Date.now() - start) / 1000).toFixed(1)} s)`);
      return true;
    } catch (error) {
      console.error(`✗ ${name}\n  ${error.stack}`);
      return false;
    } finally {
      clearTimeout(timer);
    }
  }),
);
for (const p of new Set(problems)) console.error(`! ${p}`);
await browser.close();
process.exit(results.every(Boolean) && chosen.length && !problems.length ? 0 : 1);
