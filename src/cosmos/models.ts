import { BAYER, LIGHT, rgb, SHADES, type RGB } from '../planets/render';
import { clamp, hash, type Random } from './random';

/**
 * Naves, sondas y rocas en 3D. Cada modelo es una suma de cuerpos simples; se traza un rayo por píxel y se
 * ilumina con la misma luz, los mismos cinco niveles y el mismo tramado que los planetas.
 * Ejes: x hacia adelante, y hacia el costado, z hacia arriba. Medidas en píxeles del mapa.
 */
type V3 = readonly [number, number, number];
interface Part {
  /** `ball` elipsoide, `box` caja, `tube` cilindro a lo largo de x, `ring` toro (eje x, o z si `flat`), `gem` octaedro. */
  shape: 'ball' | 'box' | 'tube' | 'ring' | 'gem';
  at: V3;
  size: V3;
  color: RGB;
  /** Ancho en la punta delantera respecto de la trasera. */
  taper?: number;
  mirror?: boolean;
  flat?: boolean;
  /** Emite luz: no se sombrea. */
  glow?: boolean;
  windows?: boolean;
}
export interface Model {
  parts: Part[];
  radius: number;
  engines: V3[];
  lamps: V3[];
  /** Relieve irregular, para rocas. */
  rough: number;
  seed: number;
  sprites: Map<number, Sprite>;
}
export interface Sprite {
  size: number;
  half: number;
  /** RGB y tipo: 0 vacío, 1 materia, 2 luz propia. */
  data: Uint8ClampedArray;
}

/** El mapa se mira inclinado: el piso se acorta y lo alto sube. */
export const TILT = 0.62;
const RISE = Math.sqrt(1 - TILT * TILT);
const HEADINGS = 48;
const ROLL_STEP = 0.32;

function distance(m: Model, x: number, y0: number, z: number): [number, Part] {
  let best = 1e9;
  let hit = m.parts[0]!;
  for (const p of m.parts) {
    const y = p.mirror ? Math.abs(y0) : y0;
    const px = x - p.at[0];
    const py = y - p.at[1];
    const pz = z - p.at[2];
    const [a, b, c] = p.size;
    const f = p.taper === undefined ? 1 : 1 + (p.taper - 1) * clamp((px / a + 1) / 2);
    let d: number;
    if (p.shape === 'ball') {
      const k = Math.hypot(px / a, py / b, pz / c);
      d = (k * (k - 1)) / (Math.hypot(px / (a * a), py / (b * b), pz / (c * c)) || 1e-6);
    } else if (p.shape === 'box') {
      const qx = Math.abs(px) - a;
      const qy = Math.abs(py) - b * f;
      const qz = Math.abs(pz) - c * f;
      d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - 0.25;
    } else if (p.shape === 'tube') {
      const qx = Math.abs(px) - a;
      const qr = Math.hypot(py, pz) - b * f;
      d = Math.hypot(Math.max(qx, 0), Math.max(qr, 0)) + Math.min(Math.max(qx, qr), 0);
    } else if (p.shape === 'ring') {
      d = p.flat ? Math.hypot(Math.hypot(px, py) - a, pz) - b : Math.hypot(Math.hypot(py, pz) - a, px) - b;
    } else {
      d = (Math.abs(px) / a + Math.abs(py) / b + Math.abs(pz) / c - 1) * Math.min(a, b, c) * 0.57;
    }
    if (d < best) {
      best = d;
      hit = p;
    }
  }
  if (m.rough) best += (Math.sin(x * 0.9 + m.seed) * Math.sin(y0 * 1.1 + m.seed * 2) * Math.sin(z + m.seed * 3) + 0.5 * Math.sin(x * 2.1) * Math.sin(y0 * 2.3) * Math.sin(z * 1.9)) * m.rough;
  return [best, hit];
}

const WINDOW: RGB = [255, 214, 110];

function render(m: Model, yaw: number, roll: number): Sprite {
  const half = Math.ceil(m.radius) + 1;
  const size = half * 2 + 1;
  const data = new Uint8ClampedArray(size * size * 4);
  const [cy, sy, cr, sr] = [Math.cos(yaw), Math.sin(yaw), Math.cos(roll), Math.sin(roll)];
  // De la pantalla al modelo: se deshace la inclinación, el rumbo y el alabeo.
  const local = (X: number, Y: number, Z: number): V3 => {
    const x = X * cy + Y * sy;
    const y = -X * sy + Y * cy;
    return [x, y * cr + Z * sr, -y * sr + Z * cr];
  };
  const ray = local(0, -RISE, -TILT);
  const lamp = local(LIGHT[0], TILT * LIGHT[1] + RISE * LIGHT[2], -RISE * LIGHT[1] + TILT * LIGHT[2]);
  for (let j = 0; j < size; j++) {
    for (let i = 0; i < size; i++) {
      const [u, v] = [i - half, j - half];
      if (u * u + v * v > half * half) continue;
      let [x, y, z] = local(u, TILT * v + RISE * m.radius, -RISE * v + TILT * m.radius);
      let part: Part | undefined;
      for (let step = 0, far = 0; step < 40 && far < m.radius * 2.2; step++) {
        const [d, p] = distance(m, x, y, z);
        if (d < 0.12) {
          part = p;
          break;
        }
        const go = Math.max(0.15, d * 0.8);
        far += go;
        x += ray[0] * go;
        y += ray[1] * go;
        z += ray[2] * go;
      }
      if (!part) continue;
      const o = (j * size + i) * 4;
      let color: RGB = part.color;
      let k = 1;
      let kind = 1;
      if (part.glow) kind = 2;
      else {
        const e = 0.3;
        const at = distance(m, x, y, z)[0];
        const nx = distance(m, x + e, y, z)[0] - at;
        const ny = distance(m, x, y + e, z)[0] - at;
        const nz = distance(m, x, y, z + e)[0] - at;
        const n = Math.hypot(nx, ny, nz) || 1;
        const light = (nx * lamp[0] + ny * lamp[1] + nz * lamp[2]) / n;
        const level = clamp(Math.floor((light * 0.85 + 0.2) * 4.2 + BAYER[(j & 3) * 4 + (i & 3)]!), 0, 4);
        k = SHADES[level]!;
        // Chapas de distinto tono; en las rocas, vetas.
        const cell = m.rough ? 1.7 : 2.6;
        k *= 0.86 + 0.24 * hash(m.seed, Math.floor(x / cell) * 31 + Math.floor(z / cell), Math.floor(y / cell));
        if (part.windows && hash(m.seed + 5, Math.floor(x / 1.5), Math.floor(z / 1.5) * 57 + Math.floor(y / 2)) > (level <= 1 ? 0.6 : 0.9)) {
          color = WINDOW;
          k = 1;
          kind = 2;
        }
      }
      data[o] = color[0] * k;
      data[o + 1] = color[1] * k;
      data[o + 2] = color[2] * k;
      data[o + 3] = kind;
    }
  }
  return { size, half, data };
}

const turn = (v: number) => ((Math.round(v) % HEADINGS) + HEADINGS) % HEADINGS;
/** Giro sobre el piso que corresponde a un rumbo en pantalla. */
const yawOf = (heading: number) => Math.atan2(Math.sin(heading) / TILT, Math.cos(heading));

/** Imagen del modelo mirando hacia `heading` (radianes en pantalla). Se calcula una vez por ángulo. */
export function spriteOf(m: Model, heading: number, bank = 0): Sprite {
  return frame(m, turn((yawOf(heading) / (Math.PI * 2)) * HEADINGS), clamp(Math.round(bank / ROLL_STEP), -3, 3));
}
/** Imagen girando sobre su eje, para rocas, sondas y todo lo que no avanza de frente. */
export const spinOf = (m: Model, angle: number, lean = 1) => frame(m, turn((angle / (Math.PI * 2)) * HEADINGS), lean);

function frame(m: Model, yaw: number, roll: number): Sprite {
  const key = yaw * 8 + roll + 3;
  let s = m.sprites.get(key);
  if (!s) m.sprites.set(key, (s = render(m, (yaw / HEADINGS) * Math.PI * 2, roll * ROLL_STEP)));
  return s;
}

/** Dónde queda en pantalla un punto del modelo, respecto de su centro. */
export function project([x, y, z]: V3, heading: number): { x: number; y: number } {
  const yaw = yawOf(heading);
  return { x: x * Math.cos(yaw) - y * Math.sin(yaw), y: (x * Math.sin(yaw) + y * Math.cos(yaw)) * TILT - z * RISE };
}

// --- Astillero ---

const HULLS = [
  ['#d4dee6', '#8496a8', '#4c5c70'],
  ['#e6cc98', '#a8824c', '#5c4430'],
  ['#c4d8d0', '#64908c', '#34504c'],
  ['#d8c4bc', '#a4685c', '#583838'],
  ['#c8c8e4', '#7474a8', '#3c3c64'],
  ['#dcdccc', '#8c9470', '#4c5440'],
].map((h) => h.map(rgb) as [RGB, RGB, RGB]);
const ACCENTS = ['#e85c3c', '#f0b434', '#3cb8c8', '#58b45c', '#c458a8', '#5c84e8'].map(rgb);
export const LIGHTS = ['#8cd8ff', '#ffc46c', '#9cffb8', '#ff9c8c', '#d0a8ff', '#fff0c8'].map(rgb);
const GLASS = rgb('#7ce0ff');

type Extra = Partial<Omit<Part, 'shape' | 'at' | 'size' | 'color'>>;
const part = (shape: Part['shape'], color: RGB, at: V3, size: V3, extra: Extra = {}): Part => ({ shape, color, at, size, ...extra });

function build(r: Random, parts: Part[], engines: V3[] = [], lamps: V3[] = [], rough = 0): Model {
  const radius = Math.max(...parts.map((p) => {
    const reach = p.shape === 'ring' ? p.size[0] + p.size[1] : p.shape === 'ball' || p.shape === 'gem' ? Math.max(...p.size) : Math.hypot(p.size[0], p.size[1], p.shape === 'tube' ? 0 : p.size[2]);
    return Math.hypot(...p.at) + reach;
  }));
  return { parts, radius: radius + rough + 0.5, engines, lamps, rough, seed: r.seed() % 9973, sprites: new Map() };
}

export type ShipClass = 'scout' | 'fighter' | 'cargo' | 'research' | 'cruiser' | 'mother' | 'ark' | 'sail' | 'tug' | 'racer' | 'capsule' | 'drone';
export const SHIP_CLASSES: ShipClass[] = ['scout', 'fighter', 'cargo', 'research', 'cruiser', 'mother', 'ark', 'sail', 'tug', 'racer', 'capsule', 'drone'];

/** Una nave distinta por semilla: cambian el plano, las proporciones y la pintura. `scale` la achica en pantallas chicas. */
export function ship(kind: ShipClass, r: Random, scale = 1): Model {
  const [light, mid, dark] = r.pick(HULLS);
  const accent = r.pick(ACCENTS);
  const L = scale * { scout: r.range(7, 9), fighter: r.range(5, 6.5), cargo: r.range(14, 20), research: r.range(11, 14), cruiser: r.range(17, 23), mother: r.range(32, 40), ark: r.range(50, 62), sail: r.range(7, 9), tug: r.range(6, 8), racer: r.range(6, 7.5), capsule: 2.6, drone: 2.4 }[kind];
  const plan = r.int(0, 2);
  const flame = (x: number, y: number, s: number, z = 0, mirror = true) => part('ball', GLASS, [x, y, z], [s * 0.6, s, s], { glow: true, mirror });
  switch (kind) {
    case 'scout': {
      const body = [
        [part('box', light, [0, 0, 0], [L, L * 0.24, L * 0.16], { taper: 0.25 }), part('box', mid, [-L * 0.3, L * 0.48, 0], [L * 0.42, L * 0.36, L * 0.05], { mirror: true, taper: 0.35 })],
        [part('ball', light, [0, 0, 0], [L * 0.85, L * 0.72, L * 0.2]), part('box', mid, [L * 0.6, L * 0.24, 0], [L * 0.42, L * 0.1, L * 0.08], { mirror: true, taper: 0.4 })],
        [part('tube', light, [L * 0.2, 0, 0], [L * 0.75, L * 0.2, 0], { taper: 0.4 }), part('tube', mid, [-L * 0.25, L * 0.5, 0], [L * 0.6, L * 0.13, 0], { mirror: true }), part('box', dark, [-L * 0.3, 0, 0], [L * 0.16, L * 0.5, L * 0.05])],
      ][plan]!;
      const y = [0.2, 0.3, 0.5][plan]! * L;
      return build(r, [...body, part('ball', GLASS, [L * 0.3, 0, L * 0.16], [L * 0.22, L * 0.12, L * 0.12]), part('box', accent, [-L * 0.55, 0, L * 0.28], [L * 0.2, L * 0.04, L * 0.18], { taper: 0.4 }), flame(-L * 0.9, y, L * 0.11)], [[-L, y, 0], [-L, -y, 0]], [[-L * 0.4, L * 0.75, 0], [-L * 0.4, -L * 0.75, 0]]);
    }
    case 'fighter':
      return build(r, [
        part('box', plan ? light : mid, [0, 0, 0], [L, L * 0.2, L * 0.16], { taper: 0.2 }),
        plan === 1 ? part('box', accent, [-L * 0.35, L * 0.5, 0], [L * 0.6, L * 0.06, L * 0.42], { mirror: true }) : part('box', accent, [-L * 0.3, L * 0.45, 0], [L * 0.5, L * 0.42, L * 0.05], { mirror: true, taper: plan ? 0.1 : 0.6 }),
        part('ball', GLASS, [L * 0.2, 0, L * 0.16], [L * 0.22, L * 0.12, L * 0.12]),
        flame(-L, 0, L * 0.16, 0, false),
      ], [[-L, 0, 0]], [[-L * 0.5, L * 0.8, 0]]);
    case 'racer':
      return build(r, [part('box', accent, [0, 0, 0], [L, L * 0.13, L * 0.12], { taper: 0.1 }), part('tube', light, [-L * 0.45, L * 0.34, 0], [L * 0.45, L * 0.14, 0], { mirror: true }), part('box', mid, [-L * 0.4, L * 0.2, 0], [L * 0.12, L * 0.14, L * 0.04], { mirror: true }), flame(-L * 0.92, L * 0.34, L * 0.13)], [[-L, L * 0.34, 0], [-L, -L * 0.34, 0]]);
    case 'tug':
      return build(r, [part('box', accent, [0, 0, 0], [L * 0.6, L * 0.42, L * 0.36]), part('ball', GLASS, [L * 0.5, 0, L * 0.25], [L * 0.26, L * 0.3, L * 0.2]), part('box', dark, [-L * 0.15, L * 0.55, 0], [L * 0.7, L * 0.13, L * 0.16], { mirror: true }), part('box', light, [L * 0.8, L * 0.3, 0], [L * 0.24, L * 0.07, L * 0.07], { mirror: true }), flame(-L * 0.88, L * 0.55, L * 0.14)], [[-L * 0.9, L * 0.55, 0], [-L * 0.9, -L * 0.55, 0]], [[0, 0, L * 0.5]]);
    case 'cargo': {
      const rows = r.int(3, 5);
      const step = (L * 1.35) / rows;
      const boxes = Array.from({ length: rows }, (_, i) => part('box', r.pick([...ACCENTS, mid, dark]), [L * 0.42 - i * step, plan === 1 ? 0 : L * 0.17, plan === 1 ? L * 0.1 : 0], [step * 0.42, plan === 1 ? L * 0.26 : L * 0.13, L * (plan === 2 ? 0.24 : 0.16)], { mirror: plan !== 1 }));
      return build(r, [part('tube', mid, [0, 0, 0], [L * 0.95, L * 0.06, 0]), ...boxes, part('box', light, [L * 0.8, 0, L * 0.06], [L * 0.17, L * 0.17, L * 0.15], { taper: 0.6, windows: true }), part('box', dark, [-L * 0.86, 0, 0], [L * 0.12, L * 0.28, L * 0.13]), flame(-L, L * 0.16, L * 0.08)], [[-L * 1.02, L * 0.16, 0], [-L * 1.02, -L * 0.16, 0]], [[L * 0.8, 0, L * 0.25], [-L * 0.86, L * 0.3, 0]]);
    }
    case 'research':
      return build(r, [part('tube', light, [0, 0, 0], [L * 0.9, L * 0.12, 0], { windows: true }), part('ring', mid, [plan * L * 0.12, 0, 0], [L * 0.52, L * 0.09, 0], { windows: true }), part('box', dark, [plan * L * 0.12, 0, 0], [L * 0.05, L * 0.5, L * 0.04]), part('ball', light, [L * 0.95, 0, 0], [L * 0.09, L * 0.3, L * 0.3]), part('ball', accent, [-L * 0.65, 0, 0], [L * 0.24, L * 0.22, L * 0.22]), flame(-L * 0.95, 0, L * 0.11, 0, false)], [[-L, 0, 0]], [[L * 1.05, 0, 0], [plan * L * 0.12, 0, L * 0.6]]);
    case 'cruiser': {
      const hull = plan === 1 ? [part('ball', light, [0, 0, 0], [L, L * 0.24, L * 0.16], { windows: true }), part('box', mid, [-L * 0.4, L * 0.34, -L * 0.04], [L * 0.42, L * 0.08, L * 0.09], { mirror: true, taper: 0.5 })] : [part('box', light, [0, 0, 0], [L, L * (plan ? 0.2 : 0.42), L * 0.11], { taper: plan ? 0.5 : 0.06, windows: true }), part('box', mid, [-L * 0.25, 0, L * 0.12], [L * 0.6, L * (plan ? 0.14 : 0.24), L * 0.07], { taper: 0.2, windows: true })];
      return build(r, [...hull, part('box', mid, [-L * 0.55, 0, L * 0.28], [L * 0.12, L * 0.13, L * 0.1], { windows: true }), part('box', accent, [L * 0.25, L * 0.12, L * 0.13], [L * 0.16, L * 0.03, L * 0.03], { mirror: true }), flame(-L, L * 0.17, L * 0.08), flame(-L, 0, L * 0.08, 0, false)], [[-L * 1.02, L * 0.17, 0], [-L * 1.02, -L * 0.17, 0], [-L * 1.02, 0, 0]], [[-L * 0.55, 0, L * 0.42], [L * 0.95, 0, 0]]);
    }
    case 'mother': {
      const core = [
        [part('ball', light, [0, 0, 0], [L, L * 0.86, L * 0.15], { windows: true }), part('ball', mid, [0, 0, L * 0.13], [L * 0.46, L * 0.42, L * 0.2], { windows: true }), part('ring', dark, [0, 0, 0], [L * 0.8, L * 0.05, 0], { flat: true })],
        [part('box', light, [0, 0, 0], [L, L * 0.62, L * 0.09], { taper: 0.05, windows: true }), part('box', mid, [-L * 0.3, 0, L * 0.13], [L * 0.6, L * 0.32, L * 0.08], { taper: 0.15, windows: true }), part('box', dark, [-L * 0.66, 0, L * 0.32], [L * 0.1, L * 0.24, L * 0.07], { windows: true })],
        [part('tube', light, [0, 0, 0], [L * 0.95, L * 0.13, 0], { windows: true }), part('ring', mid, [0, 0, 0], [L * 0.62, L * 0.09, 0], { flat: true, windows: true }), part('box', dark, [0, 0, 0], [L * 0.06, L * 0.6, L * 0.05]), part('ball', light, [L * 0.75, 0, 0], [L * 0.26, L * 0.24, L * 0.2], { windows: true })],
      ][plan]!;
      return build(r, [...core, part('box', accent, [L * 0.2, 0, -L * 0.1], [L * 0.3, L * 0.08, L * 0.05]), flame(-L * 0.97, L * 0.2, L * 0.06), flame(-L * 0.97, 0, L * 0.07, 0, false)], [[-L, L * 0.2, 0], [-L, -L * 0.2, 0], [-L, 0, 0]], [[0, 0, L * 0.35], [L * 0.95, 0, 0], [0, L * 0.7, 0], [0, -L * 0.7, 0]]);
    }
    case 'ark': {
      const rings = r.int(2, 4);
      return build(r, [part('tube', light, [0, 0, 0], [L * 0.94, L * 0.075, 0], { windows: true }), ...Array.from({ length: rings }, (_, i) => part('ring', i % 2 ? mid : light, [L * (0.5 - i * 0.34), 0, 0], [L * (plan ? 0.24 : 0.3 - i * 0.03), L * 0.045, 0], { windows: true })), part('ball', rgb('#58a878'), [L * 0.86, 0, L * 0.03], [L * 0.16, L * 0.13, L * 0.13], { windows: true }), part('box', dark, [-L * 0.8, 0, 0], [L * 0.13, L * 0.17, L * 0.11], { windows: true }), flame(-L * 0.95, L * 0.1, L * 0.045)], [[-L * 0.98, L * 0.1, 0], [-L * 0.98, -L * 0.1, 0]], [[L, 0, 0], [0, 0, L * 0.3], [-L * 0.8, 0, L * 0.18]]);
    }
    case 'sail': {
      const cloth = r.pick([rgb('#ffdc8c'), rgb('#c8ecff'), rgb('#ffc0a8'), rgb('#dccaff')]);
      const sails = plan === 1 ? [part('ball', cloth, [L * 0.4, L * 0.95, 0], [L * 0.09, L * 0.8, L * 1.15], { mirror: true })] : [part('ball', cloth, [L * 0.5, 0, L * 0.1], [L * 0.1, L * 1.6, L * 1.6])];
      return build(r, [part('box', mid, [-L * 0.2, 0, 0], [L * 0.75, L * 0.13, L * 0.13], { taper: 0.5 }), part('ball', GLASS, [-L * 0.5, 0, L * 0.12], [L * 0.2, L * 0.12, L * 0.12]), ...sails], [], [[-L * 0.95, 0, 0]]);
    }
    case 'capsule':
      return build(r, [part('ball', light, [0, 0, 0], [L, L * 0.7, L * 0.7]), part('ball', accent, [-L * 0.6, 0, 0], [L * 0.4, L * 0.6, L * 0.6])], [[-L, 0, 0]]);
    case 'drone':
      return build(r, [part('ball', light, [0, 0, 0], [L * 0.6, L * 0.6, L * 0.5]), part('box', accent, [0, L * 0.9, 0], [L * 0.45, L * 0.18, L * 0.08], { mirror: true })], [[-L * 0.6, 0, 0]], [[0, 0, L * 0.6]]);
  }
}

const GOLD = rgb('#e0b04c');
const PANEL = rgb('#3c64b4');
/** Sonda o satélite con paneles. */
export function probe(r: Random, size: number): Model {
  const panels = r.int(0, 2);
  const body = r.pick([GOLD, rgb('#d4dee6')]);
  return build(r, [part('box', body, [0, 0, 0], [size * 0.34, size * 0.26, size * 0.32]), part('box', PANEL, [0, size * 0.85, 0], [size * (panels ? 0.24 : 0.4), size * 0.5, size * 0.04], { mirror: true }), part('ball', rgb('#e8eef4'), [size * 0.46, 0, size * 0.1], [size * 0.1, size * 0.34, size * 0.34]), ...(panels === 2 ? [part('tube', rgb('#8496a8'), [-size * 0.7, 0, 0], [size * 0.5, size * 0.05, 0])] : [])], [[-size * 0.4, 0, 0]], [[0, 0, size * 0.45]]);
}
export function buoy(r: Random, size: number): Model {
  const [light, mid, dark] = r.pick(HULLS);
  return build(r, [part('box', mid, [0, 0, 0], [size * 0.16, size * 0.16, size * 0.7]), part('ring', light, [0, 0, -size * 0.1], [size * 0.55, size * 0.09, 0], { flat: true, windows: true }), part('box', dark, [0, 0, -size * 0.1], [size * 0.5, size * 0.05, size * 0.05]), part('gem', r.pick(LIGHTS), [0, 0, size * 0.85], [size * 0.24, size * 0.24, size * 0.3], { glow: true })], [], [[0, 0, size * 0.85]]);
}
export function gate(r: Random, size: number): Model {
  const [light, mid] = r.pick(HULLS);
  return build(r, [part('ring', light, [0, 0, 0], [size, size * 0.1, 0], { windows: true }), part('box', mid, [0, size, 0], [size * 0.14, size * 0.12, size * 0.2], { mirror: true })], [], [[0, size, 0], [0, -size, 0], [0, 0, size]]);
}
const ROCKS = ['#8c7c6c', '#7c7c88', '#947058', '#64707c', '#a08c74'].map(rgb);
export function rock(r: Random, size: number, color = r.pick(ROCKS)): Model {
  const lumps = Array.from({ length: size < 2 ? 1 : 3 }, (_, i) => part('ball', color, i ? [r.range(-0.4, 0.4) * size, r.range(-0.4, 0.4) * size, r.range(-0.3, 0.3) * size] : [0, 0, 0], [size * r.range(0.6, 0.85), size * r.range(0.45, 0.7), size * r.range(0.45, 0.7)]));
  return build(r, lumps, [], [], size * 0.13);
}
export const moon = (r: Random, size: number, color: RGB): Model => build(r, [part('ball', color, [0, 0, 0], [size, size, size])], [], [], 0.25);
export const RELICS = ['monolito', 'cristal', 'anillos', 'esfera'] as const;
/** Objetos que nadie construyó. */
export function relic(r: Random, kind: (typeof RELICS)[number], size: number): Model {
  const dark = r.pick(['#2c3444', '#3c2c4c', '#243c3c'].map(rgb));
  const glow = r.pick(LIGHTS);
  const parts = {
    monolito: [part('box', dark, [0, 0, 0], [size * 0.14, size * 0.42, size]), part('box', glow, [0, 0, 0], [size * 0.17, size * 0.03, size * 0.7], { glow: true })],
    cristal: [part('gem', r.pick(ACCENTS), [0, 0, 0], [size * 0.55, size * 0.55, size]), part('gem', glow, [size * 0.4, size * 0.3, -size * 0.2], [size * 0.25, size * 0.25, size * 0.6]), part('gem', dark, [-size * 0.35, -size * 0.3, -size * 0.1], [size * 0.3, size * 0.3, size * 0.7])],
    anillos: [part('ring', dark, [0, 0, 0], [size * 0.9, size * 0.08, 0]), part('ring', r.pick(ACCENTS), [0, 0, 0], [size * 0.65, size * 0.07, 0], { flat: true }), part('ball', glow, [0, 0, 0], [size * 0.24, size * 0.24, size * 0.24], { glow: true })],
    esfera: [part('ball', dark, [0, 0, 0], [size * 0.7, size * 0.7, size * 0.7]), part('ring', glow, [0, 0, 0], [size * 0.7, size * 0.06, 0], { flat: true, glow: true }), part('ring', glow, [0, 0, 0], [size * 0.7, size * 0.05, 0], { glow: true })],
  }[kind];
  return build(r, parts);
}
