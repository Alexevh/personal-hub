# Arquitectura y decisiones

## Compatibilidad con GitHub Pages

IndexedDB se separa por origen (protocolo + dominio + puerto), no por carpeta. `https://alexevh.github.io/homefinance/` y `https://alexevh.github.io/personal-hub/` son el mismo origen, así que comparten la base. Consecuencias:

| Situación | Qué pasa |
| --- | --- |
| App en otro dominio o en `localhost` | Otro origen: funciona solo como acceso directo. |
| Otro navegador, perfil o dispositivo | Otra base: no hay sincronización. |
| iPhone o iPad con las apps instaladas en la pantalla de inicio | iOS puede dar a cada app instalada su propio almacenamiento, y entonces el hub no ve lo que publican. Abriéndolas en Safari comparten origen. Sin probar en un dispositivo. |
| Limpiar los datos del sitio | Borra las bases de **todas** las apps del origen. Por eso importan los respaldos. |
| Cache Storage | También es compartido: ver «Service worker». |

Al compartir origen, cualquier app publicada ahí puede leer técnicamente las bases de las otras. El hub no lo hace, pero no hay una barrera del navegador que lo impida.

## Dos bases de datos

- **`PersonalHub`**, compartida: `manifests`, `events` y `backups`. La escriben las apps mediante la biblioteca. Usa IndexedDB nativo y se abre sin indicar versión, porque Dexie multiplica por 10 el número de versión y las apps se actualizan en momentos distintos. Su esquema solo puede **agregar** almacenes.
- **`PersonalHubCore`**, privada: fichas, misiones, XP, respaldos registrados, ajustes y copias internas. Usa Dexie y puede evolucionar sola.

## Carpetas

```
packages/hub-client/   Biblioteca de integración (src) y archivos para copiar (dist)
public/demo/           App externa simulada: sin framework y con base propia
src/models             Tipos
src/validation         Esquemas Zod de los datos propios
src/db                 Persistencia (Dexie)
src/integration        Lectura validada de la base compartida y estado de conexión
src/events             Días, agrupaciones y rachas
src/planets            Planetas: desarrollo, dibujo y ficha
src/forecast           Probabilidades y proyección
src/missions           Motor (puro), niveles y libro de recompensas
src/backups            Estado y registro de respaldos
src/services           Apps, importar/exportar, demostración
src/state              Estado de React y mensajes
src/components, pages  Interfaz
src/sw.js              Service worker
```

## Las dos consolas

El tema `dark` es **El Primer Radiante** y el `light`, **Multivac**; las dos consolas son oscuras y el segundo nombre se conserva porque está guardado en los ajustes. Las consultas escritas a Multivac se interpretan por palabras en `src/multivac/ask.ts`. Comparten datos (`src/components/useDashboard.ts`) y componentes; cambian las variables de `src/index.css` y la pantalla principal (`RadiantCenter` y `MultivacCenter`). Los iconos salen de `public/icon.svg` con `node tools/icons.mjs`.

## Planetas

En el Primer Radiante cada app es un planeta en pixel art, dibujado por código en `src/planets/render.ts`. El tipo de mundo sale del color de la app y el relieve, de su identificador, así que siempre es el mismo.

Se desarrolla con puntos por constancia: 20, 10 y 5 por el primer, segundo y tercer día con actividad de cada semana. El techo es de 35 por semana, así que completar un planeta lleva al menos 69 semanas. No cuentan la cantidad de eventos ni el XP de las misiones o de cada app: serían ventajas para la que más registra.

| Puntos | Etapa | Mejora |
| --- | --- | --- |
| 20 | Puesto de avanzada | Primeras luces |
| 120 | Colonia | Satélite |
| 350 | Mundo habitado | Ciudades |
| 700 | Puerto espacial | Estación orbital |
| 1200 | Potencia comercial | Naves mercantes |
| 2400 | Capital del sector | Anillo orbital |

El desarrollo se calcula a partir de los eventos: no se guarda aparte ni se reinicia con el año. Los monumentos salen de lo mismo: uno por año cerrado, según la proporción de semanas activas, y uno por logro (categorías `hito` y `proyecto`). Más de 14 días sin actividad apaga las luces, pero no quita mejoras. Etapas y puntos se ajustan en `src/planets/colony.ts`.

Las naves viajan según `src/planets/trade.ts`: una ruta une planetas con actividad los mismos días de las últimas cuatro semanas, y pesa según cuántos sean. La posición sale solo del reloj, sin estado, así el mapa y las órbitas coinciden: la nave que viaja falta en la órbita de su planeta. Con «reducir movimiento» no hay viajes.

## Acontecimientos del mapa

Viven en `src/cosmos/` y no tocan la evolución de los planetas.

- `catalog.ts`: los tipos, con su familia, su frecuencia relativa y si son legendarios, si ocupan todo el mapa o si pueden nacer en un planeta. Para sumar uno, se escribe una función en `events/` y se agregan una fila y su texto en `stories.ts`.
- `events/*.ts`: cada tipo recibe una escena (`Scene`: azar con semilla, tamaño, duración, zona, planetas) y devuelve `(t, atrás, adelante) => void`. No guarda estado: el dibujo depende solo del segundo `t`. Por eso retomar uno después de ocultar la pestaña es dibujarlo en el instante que corresponde.
- `schedule.ts`: cuándo empieza cada uno, cuánto dura y cuántos puede haber a la vez (uno). Las perillas están en `COSMOS` (`maxActive`, `gap`, `memory`…). La semilla decide tipo, duración, zona y apariencia. No hay cola: al volver, lo terminado desaparece y el próximo se sortea de nuevo.
- `milestones.ts`: elige qué misiones y logros se celebran. Cada uno se mira una sola vez y la mitad no produce nada.
- `useCosmos.ts`: pinta dos lienzos, detrás y delante de los planetas, a 20 cuadros por segundo mientras haya algo y revisando una vez por segundo si no. El programa se guarda en `sessionStorage`, así recargar no reinicia nada.
- `paint.ts`, `models.ts` y `effects.ts`: el motor gráfico. Los modelos son volúmenes 3D iluminados con la misma luz, los mismos cinco tonos y el mismo tramado que los planetas (`src/planets/render.ts`), sin dependencias.

### Laboratorio

Con `?cosmos` en la dirección aparece un panel debajo del mapa para elegir tipo, semilla, planeta de origen, velocidad y momento. También se puede enlazar una escena exacta: `?cosmos=convoy&semilla=42&t=90&pausa#/`.

## Predicción

`src/forecast/forecast.ts` simula 400 veces los días que faltan. Cada día futuro copia un día real de las últimas ocho semanas, del mismo día de la semana. La probabilidad de una misión es la proporción de simulaciones que la cumplen, redondeada a 5 puntos y siempre entre 5 % y 95 %. Supone que mantenés el ritmo. Con menos de cuatro semanas o de seis eventos no contesta.

## Misiones y XP

- El progreso se calcula siempre a partir de los eventos. Lo único que se guarda es la recompensa.
- Cada recompensa tiene la clave `misión:período` y es única, aun con dos pestañas abiertas.
- La recompensa recuerda qué eventos la cumplieron. Si uno cambia de fecha, no vuelve a contar en otro período de esa misión.
- El XP ganado no se quita aunque después se borre un evento.
- Los períodos cumplidos con el hub cerrado se cobran al abrirlo. Cambiar las reglas o reactivar una misión cuenta desde el período actual.
- Una semana va de lunes a domingo, y cuenta completa aunque la misión se cree un jueves.
- Los eventos con fecha futura no cuentan hasta que llega el día.
- Pasar del nivel *n* al siguiente cuesta *n* × 100 XP.

## Importar y exportar

El archivo tiene `format`, `schemaVersion` y `data`. Se valida entero antes de tocar nada, y cada cambio se aplica en una sola transacción. Antes de reemplazar, combinar, vaciar o restaurar se guarda una copia interna (quedan cinco). Al combinar gana la edición más reciente, y las recompensas solo se agregan.

La actividad publicada por las apps va en `shared` y se restaura solo si se marca la opción, sin pisar lo que ya exista.

Para cambiar el esquema: agregar `version(2)` en `src/db/core.ts`, subir `SCHEMA_VERSION` y sumar la migración en `src/services/transfer.ts`.

## Service worker

Cache Storage se comparte entre las apps del origen. Cada service worker debe borrar solo las cachés con su propio prefijo:

```js
keys.filter(k => k.startsWith(PREFIX) && k !== CACHE)
```

Fitness Tracker borraba todas hasta su caché v23; se corrigió en la v24. Por si otra app comete el mismo error, el worker del hub además repone en cada visita lo que falte.

## Seguridad

- La política de contenido del sitio bloquea conexiones y scripts de otros orígenes.
- Todo lo que publican las apps se valida al leerlo. Lo inválido se ignora sin afectar al resto.
- Las direcciones tienen que ser `http(s)`. Los iconos son nombres de una lista o emojis, nunca imágenes remotas.
