# Personal Hub

Un centro de control para mis aplicaciones personales. Cada una es un planeta que crece con lo que registro en ella: se puebla, enciende ciudades, suma satélites y naves.

**[Abrir Personal Hub](https://alexevh.github.io/personal-hub/)**

![Pantalla principal: cinco planetas en distintas etapas alrededor del nivel global, una nebulosa de paso, con las misiones en curso y el texto sobre la nebulosa a la derecha](docs/img/primer-radiante.png)

No tiene servidor ni cuentas, y no envía nada a ningún lado. Todo queda en el navegador. Las capturas usan datos inventados.

## Cómo se usa

1. Abrí el hub y cada una de tus aplicaciones **en el mismo navegador**. La primera vez, cada aplicación publica su historial.
2. Usá las aplicaciones como siempre. El hub se actualiza solo.
3. Volvé al hub para ver cómo venís.

Si todavía no tenés datos, **Configuración → Cargar la demostración** agrega dos aplicaciones de prueba. Se quitan desde el mismo lugar, con todo lo que generaron.

### Los planetas

![Ficha del planeta Fitness Tracker: población, nivel, objetivos, mejoras construidas y botón para ir a la aplicación](docs/img/ficha.png)

Al tocar un planeta se abre su ficha, con un resumen y el botón para ir a la aplicación.

Un planeta puede tener hasta tres **lunas**: enlaces a páginas relacionadas, como la galería de pinturas junto a Atelier o el CV junto a Portfolio Tracker. Se abren con un clic y no suman puntos ni actividad. Se agregan en Aplicaciones, al editar la aplicación.

El planeta crece con la constancia, no con la cantidad de registros. Cada semana, el primer día con actividad suma 20 puntos, el segundo 10 y el tercero 5. Así una aplicación diaria avanza más que una semanal, pero ninguna se completa en pocos meses: con uso diario las naves llegan hacia septiembre y el anillo, el segundo año.

| Puntos | Etapa | Mejora |
| ---: | --- | --- |
| 20 | Puesto de avanzada | Primeras luces |
| 120 | Colonia | Satélite |
| 350 | Mundo habitado | Ciudades |
| 700 | Puerto espacial | Estación orbital |
| 1200 | Potencia comercial | Naves mercantes |
| 2400 | Capital del sector | Anillo orbital |

Después de dos semanas sin actividad se apagan las luces, pero lo construido no se pierde. Tampoco se reinicia al cambiar el año, aunque la aplicación empiece de cero.

Los monumentos se ven sobre el horizonte del planeta:

- **Uno por año cerrado**, según las semanas con actividad: oro desde el 75 %, plata desde el 50 % y bronce desde el 25 %. El primer año cuenta desde el primer registro y necesita al menos ocho semanas.
- **Un faro por logro**, uno por año como máximo: llegar al peso objetivo, cumplir las metas anuales de lectura, la de ahorro en Finanzas o la de ingresos en Portfolio, o terminar una obra.

Si el logro era el proyecto de la aplicación, como el peso objetivo, el planeta queda en «misión cumplida» en lugar de «sin señales» cuando dejás de registrar.

Desde los 1200 puntos, las naves mercantes viajan a otros planetas. Eligen los que tuvieron actividad los mismos días en las últimas cuatro semanas: cuantos más días en común, más tráfico. Son pocas y lentas, tres viajes a la vez como máximo.

### Acontecimientos

![Seis momentos del mapa: una nave nodriza, una anomalía gravitacional, una supernova, una escaramuza, un cometa y un desfile](docs/img/acontecimientos.png)

Cada tanto pasa algo en el mapa: un convoy, una persecución, un cometa, una nebulosa, un portal. Hay 52 tipos, con variantes, y cada uno dura entre 1 y 15 minutos. Hay uno solo por vez, con pausas en el medio. Mientras dura, un texto debajo de las misiones cuenta qué es.

Algunos celebran una misión cumplida o un logro reciente y salen del planeta de esa aplicación. Ninguno cambia los planetas ni suma puntos. En Configuración se pueden dejar todos, solo los casuales o ninguno.

### Misiones

![Misiones en curso y cumplidas, nivel global, misiones sugeridas y recompensas](docs/img/misiones.png)

Las misiones cruzan aplicaciones: entrenar tres días, leer cinco, tener actividad en tres lugares distintos. Dan XP para el nivel global. Podés empezar con las sugeridas o crear las tuyas.

Con cuatro semanas de historial, el centro muestra también la probabilidad de cumplir cada una si mantenés el ritmo.

### Las demás secciones

![Calendario del mes con un color por aplicación y las rachas](docs/img/calendario.png)

- **Calendario**, **Actividad** y **Estadísticas**: qué hiciste, cuándo y con qué constancia.
- **Respaldos**: cuándo exportaste por última vez cada aplicación. **Pedir a la app** le muestra un aviso para descargar el respaldo, si está abierta en otra pestaña.
- **Aplicaciones**: agregar, ordenar, editar, desactivar o quitar. Nada de eso toca los datos de la aplicación.
- **Configuración**: exportar e importar los datos del hub, y elegir la consola.

### Dos consolas

El botón de arriba cambia entre **El Primer Radiante**, un mapa de planetas, y **Multivac**, una terminal. Muestran los mismos datos.

A Multivac le podés escribir: entiende palabras como «falta», «tendencia», «historial», «respaldos», «nivel» o el nombre de una aplicación, y contesta con tus datos. No usa inteligencia artificial ni conexión.

![Consola Multivac: terminal verde con un campo para consultar, luces por aplicación, constancia, cintas y misiones](docs/img/multivac.png)

También funciona en el celular, y se puede instalar y usar sin conexión.

<img src="docs/img/movil.png" alt="El centro en un teléfono" width="280">

## Cómo agregar una aplicación nueva

Hay dos niveles. El primero alcanza para tenerla a mano; el segundo hace crecer su planeta.

### 1. Como acceso directo, sin programar

En **Aplicaciones → Agregar aplicación**, completá el nombre, la dirección y el icono. Sirve para cualquier sitio.

![Formulario para agregar una aplicación, con nombre, dirección, descripción, identificador e icono](docs/img/agregar-app.png)

El **identificador** une la ficha con lo que publica la aplicación, y después no se puede cambiar. Si pensás integrarla, usá el nombre de su repositorio.

### 2. Integrada, para que el planeta crezca

La aplicación tiene que estar en la misma dirección base que el hub, `https://alexevh.github.io/`. El navegador no comparte datos entre direcciones distintas.

**a. Copiá la biblioteca** desde [`packages/hub-client/dist/`](packages/hub-client/dist/) a la aplicación:

- Con Vite u otro bundler: `hub-client.js` y `hub-client.d.ts`, por ejemplo en `src/hub/`.
- Sin bundler: `hub-client.iife.js`, con una etiqueta `<script>`. Las funciones quedan en `window.PersonalHubClient`.

**b. Publicá la actividad** al abrir la aplicación y después de cada cambio:

```ts
import { scheduleHubSync } from './hub/hub-client';

scheduleHubSync(() => ({
  appId: 'mi-app-nueva', // El mismo identificador que en el hub.
  appName: 'Mi app nueva',
  appDescription: 'Lo que sea que quiera seguir.',
  appUrl: 'https://alexevh.github.io/mi-app-nueva/',
  icon: 'rocket',
  // Toda la actividad, no solo la última.
  recentEvents: registros.map((r) => ({
    id: `registro-${r.id}`, // Siempre el mismo para el mismo registro.
    date: r.fecha, // AAAA-MM-DD
    description: 'Registro guardado',
    category: 'general', // Las misiones pueden filtrar por categoría.
  })),
}));
```

Con esto alcanza. También podés mandar nivel, XP, objetivos y estadísticas, que aparecen en la ficha.

**c. Publicala y abrila una vez.** Si todavía no la agregaste al hub, aparece en **Aplicaciones → Detectadas en este navegador**, lista para sumar.

Tres cuidados:

- `recentEvents` reemplaza lo anterior: lo que borrás en la aplicación se borra en el hub. Si los datos todavía no cargaron, devolvé `null` en lugar de una lista vacía.
- Publicá lo mínimo. «Gasto registrado» alcanza, sin el importe.
- Si la aplicación tiene service worker, que borre solo sus propias cachés. Todas las aplicaciones de la misma dirección las comparten.

La [guía de integración](docs/INTEGRACION.md) tiene el resto: respaldos, límites, categorías en uso y cómo probar en local.

### Si un planeta sigue «sin integrar»

- **La aplicación no se abrió desde que se integró**, o el navegador muestra una versión vieja: abrila y recargala.
- **Las direcciones son distintas.** `localhost:5173` y `localhost:5174` tampoco se ven entre sí.
- **El identificador no coincide** con el `appId` que publica.
- **Es otro navegador u otro dispositivo.** Cada uno guarda sus propios datos.

## Desarrollo

```bash
npm install
npm run dev          # desarrollo
npm test             # lógica, protocolo e importación
npm run build        # biblioteca de integración, tipos y sitio en dist/
npm run e2e          # Chrome real contra dist/; un escenario: npm run e2e -- respaldo
npm run screenshots  # rehace las capturas de este README a partir de dist/
```

En Windows, si Vitest dice «failed to find the runner», la terminal está en `c:\` en minúscula. Entrá de nuevo con `cd C:\...`.

Cada push a `main` corre las pruebas, compila y publica en GitHub Pages desde la rama `gh-pages`.

Hecho con React, TypeScript, Vite, Tailwind y Dexie. Las decisiones están en [Arquitectura](docs/ARQUITECTURA.md).
