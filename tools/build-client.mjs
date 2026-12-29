// Compila packages/hub-client en archivos sueltos, listos para copiar a cualquier app (con o sin bundler).
import { copyFile, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../packages/hub-client/', import.meta.url));
await build({
  root,
  configFile: false,
  logLevel: 'warn',
  publicDir: false,
  build: {
    outDir: 'dist',
    emptyOutDir: false,
    target: 'es2020',
    lib: {
      entry: 'src/index.ts',
      name: 'PersonalHubClient',
      formats: ['es', 'iife'],
      fileName: (format) => (format === 'es' ? 'hub-client.js' : 'hub-client.iife.js'),
    },
  },
});

// Las declaraciones salen de types.ts: hay una sola fuente de verdad.
const types = await readFile(`${root}src/types.ts`, 'utf8');
const names = [...types.slice(types.indexOf('interface HubClientApi')).matchAll(/^ {2}(\w+)\(/gm)].map((m) => m[1]);
const consts = names.map((n) => `export declare const ${n}: HubClientApi['${n}'];`).join('\n');
await writeFile(
  `${root}dist/hub-client.d.ts`,
  `// Generado por tools/build-client.mjs. No editar a mano.\n${types}\n${consts}\nexport declare const PROTOCOL_VERSION: 1;\nexport declare const MAX_EVENTS_PER_APP: number;\n`,
);
await copyFile(`${root}dist/hub-client.iife.js`, fileURLToPath(new URL('../public/demo/hub-client.iife.js', import.meta.url)));
