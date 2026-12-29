// Genera los PNG del manifiesto a partir de public/icon.svg. Usa el Chrome instalado.
import { readFile } from 'node:fs/promises';
import { chromium } from 'playwright-core';
const svg = await readFile('public/icon.svg', 'utf8');
const browser = await chromium.launch({ channel: 'chrome' });
for (const size of [192, 512]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  await page.setContent(`<style>body{margin:0}svg{display:block;width:100vw;height:100vh}</style>${svg}`);
  await page.screenshot({ path: `public/icon-${size}.png` });
}
await browser.close();
