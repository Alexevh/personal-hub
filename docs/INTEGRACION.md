# Integrar una aplicación

La app sigue guardando en su propia base. Después de guardar, publica un resumen. Si el hub no existe o algo falla, la app no se entera: ninguna función de la biblioteca lanza excepciones.

## 1. Copiar la biblioteca

Desde `packages/hub-client/dist/`:

- **Con bundler** (Finanzas, Portfolio, Library Quest, Atelier): `hub-client.js` y `hub-client.d.ts`, por ejemplo en `src/hub/`.
- **Sin bundler** (Fitness Tracker): `hub-client.iife.js` con `<script src="js/hub-client.iife.js"></script>`. Queda en `window.PersonalHubClient`. Hay que sumarlo a `ASSETS` en `sw.js` y subir la versión de `CACHE`.

Zod va incluido, así que no importa qué versión use la app.

## 2. Publicar

```ts
import { scheduleHubSync } from './hub/hub-client';

// Al abrir la app y después de cada cambio:
scheduleHubSync(() => ({
  appId: 'reading-tracker',
  appName: 'The Library Quest',
  appDescription: 'Tu aventura de lectura, página a página.',
  appUrl: 'https://alexevh.github.io/reading-tracker/',
  icon: 'book-open',
  // Todo lo que sigue es opcional.
  level: 4,
  xp: 1250,
  stats: { 'Racha de lectura (días)': 12 },
  goals: [{ id: 'anual', name: 'Libros del año', current: 12, target: 20, unit: 'libros', completed: false }],
  // La actividad completa, armada a partir de los datos de la app.
  recentEvents: [{ id: 'sesion-81', date: '2026-12-29', description: 'Sesión de lectura', category: 'lectura' }],
}));
```

`scheduleHubSync` junta los cambios seguidos y deja en el hub exactamente los eventos que recibe: lo que se edita se corrige y lo que se borra desaparece. La primera vez sube todo el historial. Si los datos todavía no cargaron, devolvé `null`: con una lista vacía el hub entendería que se borró todo.

Para publicar eventos sueltos, sin mandar la lista completa, están `publishHubSummary`, `publishHubEvent` y `removeHubEvent`.

## 3. Reglas

- **`appId`**: el de la ficha en el hub. Para las apps sugeridas es el nombre del repositorio: `fitness-tracker`, `reading-tracker`, `homefinance`, `investment-tracker`, `atelier-journal`.
- **`id` del evento**: estable, por ejemplo el id del registro original. Republicar con el mismo id corrige; con otro id se cuenta dos veces.
- **`date`**: `YYYY-MM-DD` si solo importa el día, o ISO con hora.
- **`category`**: es lo que filtran las misiones. Una misión puede pedir varias, separadas por comas. Las que se usan están en la tabla del final. Dos tienen un significado propio: `hito` deja un monumento en el planeta (uno por año como máximo) y `proyecto` además da por terminado el proyecto de la app, así dejar de registrar no se muestra como abandono.
- **Privacidad**: publicá lo mínimo. «Gasto registrado» alcanza; el monto no hace falta.
- Límites: 5000 eventos por app (quedan los más recientes) y 500 por llamada a `publishHubSummary` sin `replaceEvents`.

## 4. Respaldos (opcional)

```ts
// Después de que la app exporta su archivo:
publishHubBackup('homefinance', { id: exportedAt, date: exportedAt, format: 'homefinance-json', formatVersion: '1', fileName });

// Si el hub lo pide con la app abierta: muestra un aviso y exporta cuando la persona acepta.
const stop = offerHubBackup('homefinance', () => downloadBackup());
```

El hub nunca recibe el archivo, solo la constancia. Un registro existente no se pisa.

## 5. Probar

En desarrollo la app y el hub están en puertos distintos, o sea en orígenes distintos, y no se ven. Para ver el resultado en la misma base hay que publicarlas, o servir ambas carpetas `dist/` desde un mismo servidor local. `public/demo/app.js` es un ejemplo completo.

## Qué publica cada app

| App | Código | Categorías |
| --- | --- | --- |
| Fitness Tracker | `js/hub.js` | `proyecto` o `hito` (peso objetivo alcanzado), `peso`, `medidas`, `entrenamiento` (pesas y series), `karate`, `bienestar` (pasos y sueño, un evento por día), `ayuno` |
| The Library Quest | `src/hub/` | `lectura`, `libro` (terminado), `hito` (metas del año) |
| Finanzas del Hogar | `src/hub/` | `gasto`, `ingreso`, `ahorro`, `hito` (meta de ahorro del año) |
| Portfolio Tracker | `src/hub/` | `inversion` (acciones y opciones), `dividendo`, `efectivo`, `hito` (meta de ingresos del año) |
| Atelier | `src/hub/` | `pintura` (sesiones), `obra` (iniciada), `hito` (obra terminada), `idea` |

Ninguna publica importes, tickers, peso ni notas. Library Quest y Atelier incluyen el título del libro o de la obra.

Al cambiar la biblioteca hay que correr `npm run build:client` y volver a copiar los archivos a cada app.

## Versiones del protocolo

`protocolVersion` es 1. Agregar campos opcionales no la cambia. Si un cambio es incompatible, sube, y un hub viejo muestra «Versión más nueva» en esa app en lugar de fallar.
