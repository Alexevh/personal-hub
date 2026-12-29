import * as encounters from './events/encounters';
import * as heavens from './events/heavens';
import * as mysteries from './events/mysteries';
import * as voyages from './events/voyages';
import type { Draw, Scene } from './motion';
import { smooth } from './random';

export type Family = 'navegación' | 'encuentro' | 'cielo' | 'misterio';
export interface CosmicType {
  id: string;
  name: string;
  family: Family;
  /** Probabilidad relativa. */
  weight: number;
  /** Ocupa todo el mapa: no convive con otro que también lo haga. */
  wide?: boolean;
  /** Legendario: aparece solo, y nada nuevo empieza mientras dura. */
  legendary?: boolean;
  /** Puede nacer en un planeta para celebrar un hito. */
  fromPlanet?: boolean;
  make: (scene: Scene) => Draw;
}

const [COMMON, UNCOMMON, RARE, LEGENDARY] = [10, 6, 3, 1.5];
const list = (family: Family, rows: [id: string, name: string, weight: number, make: CosmicType['make'], extra?: Pick<CosmicType, 'wide' | 'legendary' | 'fromPlanet'>][]): CosmicType[] => rows.map(([id, name, weight, make, extra]) => ({ id, name, family, weight, make, ...extra }));

/** Para sumar un acontecimiento: escribir su función en `events/` y agregar una fila acá. */
export const CATALOG: CosmicType[] = [
  ...list('navegación', [
    ['explorador', 'Nave exploradora', COMMON, voyages.explorer, { fromPlanet: true }],
    ['pareja', 'Pareja de naves', COMMON, voyages.pair, { fromPlanet: true }],
    ['escuadrilla', 'Escuadrilla de exploración', COMMON, voyages.squadron, { fromPlanet: true }],
    ['convoy', 'Convoy de transporte', COMMON, voyages.convoy, { fromPlanet: true }],
    ['carguero', 'Nave de carga', COMMON, voyages.freighter, { fromPlanet: true }],
    ['investigacion', 'Nave de investigación', COMMON, voyages.research, { fromPlanet: true }],
    ['patrulla', 'Patrulla de seguridad', COMMON, voyages.patrol],
    ['enjambre', 'Flota de pequeñas naves', UNCOMMON, voyages.swarm, { fromPlanet: true }],
    ['velero', 'Veleros solares', UNCOMMON, voyages.sailer, { fromPlanet: true }],
    ['carrera', 'Carrera espacial', RARE, voyages.race],
    ['astillero', 'Astillero en órbita', RARE, voyages.shipyard],
    ['desfile', 'Desfile con bengalas', RARE, voyages.parade, { fromPlanet: true }],
    ['arca', 'Arca generacional', LEGENDARY, voyages.ark, { wide: true, legendary: true }],
    ['nodriza', 'Nave nodriza', LEGENDARY, voyages.mothership, { wide: true, legendary: true }],
  ]),
  ...list('encuentro', [
    ['escaramuza', 'Escaramuza entre naves', COMMON, encounters.skirmish],
    ['persecucion', 'Persecución espacial', COMMON, encounters.pursuit],
    ['intercepcion', 'Intercepción', UNCOMMON, encounters.intercept],
    ['acrobacias', 'Maniobras de formación', UNCOMMON, encounters.aerobatics],
    ['cumbre', 'Encuentro entre dos flotas', UNCOMMON, encounters.summit],
    ['senales', 'Señales luminosas entre naves', UNCOMMON, encounters.signals],
    ['capsulas', 'Lanzamiento de cápsulas', COMMON, encounters.capsules, { fromPlanet: true }],
    ['drones', 'Despliegue de drones', UNCOMMON, encounters.drones, { fromPlanet: true }],
    ['rescate', 'Rescate de una nave averiada', UNCOMMON, encounters.rescue],
    ['puerta', 'Puerta de salto', RARE, encounters.jumpgate],
    ['simulacro', 'Prácticas de tiro', UNCOMMON, encounters.drill],
  ]),
  ...list('cielo', [
    ['meteoritos', 'Lluvia de meteoritos', COMMON, heavens.meteors, { wide: true }],
    ['cometa', 'Cometa', COMMON, heavens.comet],
    ['asteroides', 'Campo de asteroides', COMMON, heavens.asteroids, { wide: true }],
    ['nebulosa', 'Nebulosa temporal', COMMON, heavens.nebula],
    ['tormenta', 'Tormenta cósmica', UNCOMMON, heavens.storm],
    ['aurora', 'Aurora espacial', UNCOMMON, heavens.aurora, { fromPlanet: true }],
    ['eclipse', 'Eclipse', UNCOMMON, heavens.eclipse],
    ['fugaces', 'Estrellas fugaces', COMMON, heavens.shootingStars, { wide: true }],
    ['pozo', 'Anomalía gravitacional', RARE, heavens.gravityWell],
    ['onda', 'Onda de energía', UNCOMMON, heavens.energyWave, { wide: true, fromPlanet: true }],
    ['distorsion', 'Distorsión del espacio', UNCOMMON, heavens.distortion],
    ['pulsar', 'Púlsar', RARE, heavens.pulsar],
    ['binaria', 'Estrellas binarias', RARE, heavens.binary],
    ['cristales', 'Cúmulo de cristales', UNCOMMON, heavens.crystals],
    ['bombardeo', 'Impactos contra un escudo', UNCOMMON, heavens.bombardment],
    ['plasma', 'Marea de plasma', UNCOMMON, heavens.plasma, { wide: true }],
    ['supernova', 'Supernova', LEGENDARY, heavens.supernova, { wide: true, legendary: true }],
  ]),
  ...list('misterio', [
    ['baliza', 'Baliza desconocida', COMMON, mysteries.beacon],
    ['senal', 'Señal de origen desconocido', UNCOMMON, mysteries.unknownSignal, { wide: true }],
    ['campo', 'Campo de energía', UNCOMMON, mysteries.forceField, { fromPlanet: true }],
    ['satelites', 'Red de satélites', COMMON, mysteries.satellites, { fromPlanet: true }],
    ['sonda', 'Sonda autónoma', COMMON, mysteries.rover, { fromPlanet: true }],
    ['holograma', 'Proyección holográfica', UNCOMMON, mysteries.hologram],
    ['agujeros', 'Portales que se abren y cierran', RARE, mysteries.wormholes, { wide: true }],
    ['objeto', 'Objeto desconocido', RARE, mysteries.visitor],
    ['constelacion', 'Constelación pasajera', UNCOMMON, mysteries.constellation],
    ['portal', 'Portal dimensional', LEGENDARY, mysteries.portal, { wide: true, legendary: true }],
  ]),
];

/** El acontecimiento listo para dibujar: antes y después de su tiempo no hay nada, y el final siempre se desvanece. */
export function perform(type: CosmicType, scene: Scene): Draw {
  const draw = type.make(scene);
  return (t, back, front) => {
    if (t < 0 || t >= scene.D) return;
    back.veil = front.veil = smooth((scene.D - t) / 4);
    draw(t, back, front);
    back.veil = front.veil = 1;
  };
}

export const typeOf = (id: string): CosmicType | undefined => CATALOG.find((t) => t.id === id);
