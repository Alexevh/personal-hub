/**
 * Planetas en pixel art, al estilo de los juegos VGA: pocos colores, sombreado por tramado y píxeles grandes.
 * Todo se calcula: no hay imágenes. El tipo de mundo sale del color de la app y el relieve, de su identificador.
 */
import type { Monument } from './colony';

export const SIZE = 72;
const C = SIZE / 2;
const TW = 160;
const TH = 80;

export type RGB = readonly [number, number, number];
export const rgb = (hex: string): RGB => [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];

interface WorldType {
  name: string;
  /** De lo más bajo a lo más alto. */
  ramp: RGB[];
  /** Fracción de la rampa que es mar: ahí no hay ciudades. */
  sea: number;
  bands?: number;
  clouds?: boolean;
  air: RGB;
}
const type = (name: string, ramp: string, air: string, sea = 0, extra: Partial<WorldType> = {}): WorldType => ({ name, ramp: ramp.split(' ').map(rgb), sea, air: rgb(air), ...extra });

/** Uno por cada color de app (1 a 8). */
export const WORLD_TYPES: WorldType[] = [
  type('Mundo oceánico', '#0c3a8c #1450ac #1c68c8 #3488dc #e0cc90 #58a04c #387c3c', '#8cccff', 0.58, { clouds: true }),
  type('Mundo desértico', '#6c2c10 #944018 #b85820 #d47830 #e89c50 #f4c480', '#ffc490'),
  type('Mundo templado', '#10406c #18608c #2480a4 #d4c484 #48a050 #2c8040 #205c34 #d0d8d0', '#a4f0e0', 0.38, { clouds: true }),
  type('Gigante gaseoso', '#7c4c14 #a86c1c #d09030 #e8b854 #f8dc90 #c07c28', '#ffe4a0', 0, { bands: 9 }),
  type('Mundo de nebulosa', '#5c1c50 #8c2c6c #c04884 #e87ca0 #f8b8bc #a03c7c', '#ffc0dc', 0, { bands: 4 }),
  type('Mundo selvático', '#0c3c3c #145c40 #1c7c34 #38982c #74b438 #a8cc58', '#c0f090', 0.2, { clouds: true }),
  type('Mundo helado', '#403c84 #5c5cac #8484d0 #acb0e8 #d4dcf8 #f8fcff', '#dcd8ff', 0.18),
  type('Mundo volcánico', '#fcb430 #e85c18 #a42818 #641c1c #44181c #2c1418', '#ff9470', 0.2),
];

export const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
export const LIGHT = [-0.62, -0.5, 0.6] as const;
/** Brillo de cada nivel de luz, de la sombra al reflejo. */
export const SHADES = [0.13, 0.42, 0.68, 0.88, 1.08];

export function noise3(seed: number) {
  const hash = (x: number, y: number, z: number) => {
    let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483629) ^ seed;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const value = (x: number, y: number, z: number) => {
    const [xi, yi, zi] = [Math.floor(x), Math.floor(y), Math.floor(z)];
    const s = (t: number) => t * t * (3 - 2 * t);
    const [u, v, w] = [s(x - xi), s(y - yi), s(z - zi)];
    let r = 0;
    for (let i = 0; i < 8; i++) {
      const [a, b, c] = [i & 1, (i >> 1) & 1, i >> 2];
      r += hash(xi + a, yi + b, zi + c) * (a ? u : 1 - u) * (b ? v : 1 - v) * (c ? w : 1 - w);
    }
    return r;
  };
  return (x: number, y: number, z: number, octaves: number) => {
    let r = 0;
    for (let i = 0, a = 0.5, f = 1; i < octaves; i++, a /= 2, f *= 2.1) r += a * value(x * f + 40, y * f + 40, z * f + 40);
    return r / (1 - 0.5 ** octaves);
  };
}

export interface PlanetModel {
  world: WorldType;
  /** Índice de color por punto de la superficie. */
  surface: Uint8Array;
  clouds: Uint8Array;
  /** Orden en que se encienden las luces: 1 es la primera; 0, nunca. */
  lights: Uint8Array;
}

export function createPlanet(appId: string, slot: number): PlanetModel {
  let seed = 2166136261;
  for (const c of appId) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619);
  const world = WORLD_TYPES[(slot - 1) % WORLD_TYPES.length]!;
  const noise = noise3(seed);
  const cloud = noise3(seed ^ 0x5bd1e995);
  const heights = new Float32Array(TW * TH);
  const clouds = new Uint8Array(TW * TH);
  for (let y = 0; y < TH; y++) {
    const lat = ((y + 0.5) / TH - 0.5) * Math.PI;
    for (let x = 0; x < TW; x++) {
      const lon = (x / TW) * Math.PI * 2;
      // Se muestrea sobre la esfera: no queda costura al girar.
      const [px, py, pz] = [Math.cos(lat) * Math.cos(lon), Math.sin(lat), Math.cos(lat) * Math.sin(lon)];
      const n = noise(px * 1.9, py * 1.9, pz * 1.9, 4);
      heights[y * TW + x] = world.bands ? 0.5 + 0.5 * Math.sin(lat * world.bands * 1.6 + n * 5) : n;
      if (world.clouds && cloud(px * 2.4, py * 5, pz * 2.4, 3) > 0.6) clouds[y * TW + x] = 1;
    }
  }
  // Se reparte por posición y no por valor, así todos los mundos usan la rampa completa.
  const sorted = Float32Array.from(heights).sort();
  const lights = new Uint8Array(TW * TH);
  const land: number[] = [];
  const surface = Uint8Array.from(heights, (h, i) => {
    let lo = 0;
    let hi = sorted.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (sorted[mid]! < h) lo = mid + 1;
      else hi = mid;
    }
    const rank = lo / sorted.length;
    const row = Math.floor(i / TW);
    if (rank > world.sea && row > TH * 0.2 && row < TH * 0.8) land.push(i);
    return Math.min(world.ramp.length - 1, Math.floor(rank * world.ramp.length));
  });
  let s = (seed >>> 0) % 2147483646 || 1;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  for (let n = 1; n <= 255 && land.length; n++) {
    const at = land[Math.floor(rnd() * land.length)]!;
    if (!lights[at]) lights[at] = n;
  }
  return { world, surface, clouds, lights };
}

export interface PlanetLook {
  stage: number;
  /** Integrada: se ve a todo color. */
  linked: boolean;
  /** Sin actividad hace tiempo: las luces se apagan. */
  quiet: boolean;
  monuments?: Monument[];
  /** Una de las dos naves está de viaje. */
  shipAway?: boolean;
}

const LIGHTS_BY_STAGE = [0, 45, 80, 180, 205, 230, 255];

export function drawPlanet(ctx: CanvasRenderingContext2D, model: PlanetModel, look: PlanetLook, time: number): void {
  const image = ctx.createImageData(SIZE, SIZE);
  const put = (x: number, y: number, c: RGB, k = 1) => {
    const [xi, yi] = [Math.round(x), Math.round(y)];
    if (xi < 0 || yi < 0 || xi >= SIZE || yi >= SIZE) return;
    const i = (yi * SIZE + xi) * 4;
    image.data[i] = c[0] * k;
    image.data[i + 1] = c[1] * k;
    image.data[i + 2] = c[2] * k;
    image.data[i + 3] = 255;
  };
  const { stage } = look;
  const radius = 15 + Math.min(stage, 4);
  const orbiters = orbit(stage, time, look.shipAway);
  const ring = stage >= 6 ? ringPixels(radius + 5, time) : [];
  for (const p of ring) if (p.back) put(p.x, p.y, p.color, 0.6);
  for (const o of orbiters) if (o.back) sprite(o, put);

  const spin = time * 3;
  const lit = look.quiet ? 0 : LIGHTS_BY_STAGE[stage]!;
  for (let y = -radius; y <= radius; y++) {
    for (let x = -radius; x <= radius; x++) {
      const d = x * x + y * y;
      if (d > radius * radius + radius * 0.6) continue;
      const nx = x / (radius + 0.5);
      const ny = y / (radius + 0.5);
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const lon = Math.atan2(nx, nz) / (Math.PI * 2);
      const row = Math.min(TH - 1, Math.floor((Math.asin(ny) / Math.PI + 0.5) * TH));
      const wrap = (v: number) => ((Math.floor(v) % TW) + TW) % TW;
      const at = row * TW + wrap(lon * TW + spin);
      const cloudy = model.clouds[row * TW + wrap(lon * TW + spin * 1.35)];
      const light = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
      // Cinco niveles de luz con tramado entre uno y otro.
      const px = C + x;
      const py = C + y;
      const level = Math.min(4, Math.max(0, Math.floor(light * 4.2 + BAYER[(py & 3) * 4 + (px & 3)]!)));
      const shade = SHADES[level]! * (look.linked ? 1 : 0.62);
      const order = model.lights[at]!;
      if (level <= 1 && order && order <= lit) put(px, py, [255, 214, 110]);
      else if (d > (radius - 1) * (radius - 1) && level >= 2) put(px, py, model.world.air, shade * 0.9);
      else put(px, py, cloudy ? [236, 242, 248] : model.world.ramp[model.surface[at]!]!, shade);
    }
  }
  raiseMonuments(look.monuments ?? [], radius, put);
  for (const p of ring) if (!p.back) put(p.x, p.y, p.color);
  for (const o of orbiters) if (!o.back) sprite(o, put);
  ctx.putImageData(image, 0, 0);
}

type Kind = 'satellite' | 'station' | 'ship';
interface Orbiter {
  kind: Kind;
  x: number;
  y: number;
  back: boolean;
  /** Sentido de avance en pantalla. */
  dir: 1 | -1;
}

function orbit(stage: number, time: number, shipAway = false): Orbiter[] {
  const at = (kind: Kind, distance: number, tilt: number, speed: number, phase: number): Orbiter => {
    const t = time * speed + phase;
    const [u, v] = [Math.cos(t) * distance, Math.sin(t) * distance * 0.32];
    return { kind, x: C + u * Math.cos(tilt) - v * Math.sin(tilt), y: C + u * Math.sin(tilt) + v * Math.cos(tilt), back: Math.sin(t) < 0, dir: Math.sin(t) > 0 ? -1 : 1 };
  };
  const list: Orbiter[] = [];
  if (stage >= 2) list.push(at('satellite', 25, -0.5, 0.55, 0.6));
  if (stage >= 4) list.push(at('station', 29, 0.35, 0.22, 2.4));
  if (stage >= 5) list.push(at('ship', 32, -0.12, 0.4, 4));
  if (stage >= 5 && !shipAway) list.push(at('ship', 32, -0.12, 0.4, 5.1));
  return list;
}

const SPRITES: Record<Kind, string[]> = {
  satellite: ['b.w.b', 'bwwwb', 'b.w.b'],
  station: ['...w...', '.wgwgw.', 'bgwywgb', '.wgwgw.', '...w...'],
  ship: ['w...', 'wwgy', 'w...'],
};
const PIXELS: Record<string, RGB> = { w: [226, 234, 240], g: [138, 152, 164], b: [70, 140, 220], y: [255, 206, 110] };

function sprite(o: Orbiter, put: (x: number, y: number, c: RGB, k?: number) => void): void {
  const rows = SPRITES[o.kind];
  const x0 = Math.round(o.x - rows[0]!.length / 2);
  const y0 = Math.round(o.y - rows.length / 2);
  rows.forEach((row, y) => {
    const cells = o.kind === 'ship' && o.dir < 0 ? [...row].reverse() : [...row];
    cells.forEach((c, x) => PIXELS[c] && put(x0 + x, y0 + y, PIXELS[c], o.back ? 0.8 : 1));
  });
}

/** Lugares sobre el horizonte norte, del centro hacia los costados. Entran los últimos siete. */
const SITES = [0, -0.36, 0.36, -0.72, 0.72, -1.08, 1.08];
const OBELISK = ['.m.', '.m.', '.m.', 'mdm'];
const BEACON = ['.y.', 'yyy', '.y.', '.w.', 'wgw'];
const METALS: Record<Monument['kind'], [RGB, RGB]> = {
  oro: [[255, 210, 90], [190, 130, 30]],
  plata: [[214, 224, 234], [130, 146, 162]],
  bronce: [[214, 140, 84], [140, 80, 44]],
  logro: [[255, 244, 190], [255, 206, 110]],
};

/** Un obelisco por año cerrado y un faro por logro. No giran con el planeta, para poder contarlos. */
function raiseMonuments(monuments: Monument[], radius: number, put: (x: number, y: number, c: RGB, k?: number) => void): void {
  monuments.slice(-SITES.length).forEach(({ kind }, i) => {
    const rows = kind === 'logro' ? BEACON : OBELISK;
    const x0 = Math.round(C + Math.sin(SITES[i]!) * radius) - 1;
    const y0 = Math.round(C - Math.cos(SITES[i]!) * radius) - rows.length + 1;
    const [m, d] = METALS[kind];
    rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && put(x0 + x, y0 + y, c === 'm' ? m : c === 'd' ? d : PIXELS[c]!)));
  });
}

function ringPixels(distance: number, time: number) {
  const steps = 150;
  return Array.from({ length: steps }, (_, i) => {
    const t = (i / steps) * Math.PI * 2;
    const [u, v] = [Math.cos(t) * distance, Math.sin(t) * distance * 0.22];
    const lamp = (i + Math.floor(time * 3)) % 15 === 0;
    return { x: C + u * 0.97 - v * 0.24, y: C + u * 0.24 + v * 0.97, back: Math.sin(t) < 0, color: lamp ? PIXELS.y! : PIXELS.g! };
  });
}
