import { rgb, type RGB } from '../../planets/render';
import { beam, cone, haze, jump, vortex, WHITE } from '../effects';
import { buoy, LIGHTS, probe, relic, RELICS, ship, spinOf, spriteOf } from '../models';
import { between, edge, fade, fly, heading, orbit, phases, route, type Draw, type Point, type Scene } from '../motion';
import { clamp, drift, hash, mix, smooth } from '../random';

const tones = (list: string): RGB[] => list.split(' ').map(rgb);
const DEEP = ['#101850 #2838a0 #5080e8 #a0d8ff #f0ffff', '#280c48 #58208c #a040c8 #f080d0 #ffe8f0', '#043030 #087068 #20b890 #90f0b0 #f4ffe0', '#401008 #902c10 #e06820 #ffb850 #fff8d0'].map(tones);
/** Lugar despejado cerca de la zona propia, para que un objeto quieto no quede tapado. */
const clear = (c: Scene): Point => {
  let best = c.spot;
  let far = -1;
  for (let i = 0; i < 14; i++) {
    const p = i ? { x: clamp(c.spot.x + c.r.range(-70, 70) * c.s, 22, c.w - 22), y: clamp(c.spot.y + c.r.range(-55, 55) * c.s, 24, c.h - 24) } : c.spot;
    const d = Math.min(120, ...c.planets.map((q) => Math.hypot(q.x - p.x, (q.y + 10 - p.y) * 1.2)));
    if (d > far + 4) [best, far] = [p, d];
  }
  return best;
};

/** Baliza desconocida: gira, llama en código y a veces algo le responde. */
export function beacon(c: Scene): Draw {
  const { r, D, s } = c;
  const at = clear(c);
  const model = buoy(r, r.range(8, 11) * s);
  const light = r.pick(LIGHTS);
  const seed = r.seed();
  const pace = r.range(0.5, 1) * r.sign();
  const mood = phases(r, D, ['faro', 'llamada', 'respuesta', 'silencio'] as const, 14, 30);
  const far = edge(c);
  const visitor = ship('drone', r, s * 1.6);
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 4, 6);
    const y = at.y + Math.sin(t * 0.4) * 2;
    const top = { x: at.x, y: y - model.radius * 0.6 };
    if (f.kind === 'faro') for (const d of [0, Math.PI]) cone(back, top.x, top.y, t * pace + d, 0.12, 86 * s, light, 0.75 * f.k * k, 0.5);
    const call = f.kind === 'llamada' || f.kind === 'respuesta';
    if (call) for (let i = 0; i < 3; i++) {
      const u = (t * 0.4 + i / 3) % 1;
      back.ring(top.x, top.y, u * 62 * s, 1, light, 0.8 * (1 - u) * f.k * k, 0.62);
    }
    if (f.kind === 'respuesta') {
      const u = (t * 0.16) % 1;
      const p = between(far, top, u);
      back.line(p.x, p.y, mix(p.x, far.x, 0.12), mix(p.y, far.y, 0.12), WHITE, 0.9 * f.k, 0);
      back.glow(p.x, p.y, 6, light, f.k);
    }
    if (f.kind !== 'silencio') {
      const ring = orbit(() => ({ x: at.x, y }), 24 * s, 0.6, seed % 7, 0.4);
      fly(ring(t).front ? front : back, visitor, heading(ring), t, { light, a: f.k * k, wake: 1.6 });
    }
    const on = call ? (hash(seed, Math.floor(t * 4)) > 0.45 ? 1 : 0.2) : f.kind === 'silencio' ? 0.15 : 0.7 + 0.3 * Math.sin(t * 3);
    front.glow(top.x, top.y, 13 * s, light, on * k);
    front.blit(spinOf(model, t * 0.35, 0), at.x, y, k);
    front.glow(top.x, top.y, 3.4, WHITE, on * k);
  };
}

/** Señal de origen desconocido: una onda que cruza la galaxia y dibuja símbolos. */
export function unknownSignal(c: Scene): Draw {
  const { r, D, s } = c;
  // Un tramo del mapa, no todo el ancho.
  const w = c.w * r.range(0.4, 0.5);
  const west = clamp(c.spot.x - w / 2, 4, c.w - w - 4);
  const seed = r.seed();
  const color = r.pick(LIGHTS);
  const y0 = clamp(c.spot.y, 40, c.h - 40);
  const slope = r.range(-0.22, 0.22);
  const mood = phases(r, D, ['portadora', 'mensaje', 'símbolos', 'estática'] as const, 14, 30);
  const marks = Array.from({ length: 4 }, (_, i) => ({ x: west + w * (0.17 + i * 0.22), y: y0 + (i % 2 ? 1 : -1) * r.range(24, 36) * s, seed: r.seed() }));
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 6, 8);
    let last = y0;
    for (let x = 0; x < w; x++) {
      const u = x / w;
      const env = Math.sin(u * Math.PI) ** 0.6;
      const wave = Math.sin(x * 0.11 - t * 3) * (0.4 + 0.6 * drift(seed, x * 0.02 - t * 0.6));
      const code = hash(seed, Math.floor(x / 7 - t * 2.2)) > 0.5 ? 1 : 0.12;
      const noise = haze(x * 9 + t * 160, 31) * 2 - 1;
      const v = f.kind === 'mensaje' ? mix(wave, Math.sin(x * 0.9) * code, f.k) : f.kind === 'estática' ? mix(wave, noise * 1.5, f.k) : wave;
      const y = y0 + (x - w / 2) * slope + v * 15 * env * s;
      const lit = k * env * (0.45 + 0.55 * drift(seed + 3, x * 0.03 - t * 1.3));
      if (x) back.line(west + x - 1, last, west + x, y, color, lit);
      back.mist(west + x, y + 1, color, lit * 0.5);
      if (code === 1 && f.kind === 'mensaje' && x % 3 === 0) back.glow(west + x, y, 3, WHITE, 0.6 * lit * f.k);
      last = y;
    }
    if (f.kind === 'símbolos') marks.forEach((m, i) => {
      // Glifos simétricos: cada semilla escribe otro alfabeto.
      const v = f.k * k * smooth((f.t - 1 - i * 1.1) / 1.4);
      if (v <= 0) return;
      front.glow(m.x, m.y, 17 * s, color, 0.35 * v);
      for (let a = 0; a < 3; a++) for (let b = 0; b < 5; b++) if (hash(m.seed + f.index, a, b) > 0.42) for (const d of [-1, 1]) for (let q = 0; q < 4; q++) front.mist(m.x + d * a * 2 + (q & 1), m.y + (b - 2) * 2 + (q >> 1), hash(i, a, b) > 0.8 ? WHITE : color, v);
      front.ring(m.x, m.y, 11 * s, 0, color, 0.7 * v * smooth(Math.sin(t * 0.9 + i) + 0.6));
    });
  };
}

/** Campo de energía: una cúpula de hexágonos se despliega alrededor de un planeta. */
export function forceField(c: Scene): Draw {
  const { r, D, s } = c;
  const planet = c.home ?? r.pick(c.planets) ?? { ...c.spot, id: '', r: 19 * s };
  const color = r.pick(LIGHTS);
  const R = planet.r + r.range(9, 15) * s;
  const seed = r.seed();
  const cell = r.range(5, 7.5);
  const mood = phases(r, D, ['malla', 'barrido', 'ondas', 'rotación'] as const, 14, 30);
  const emitters = Array.from({ length: r.int(3, 5) }, (_, i, ) => ({ m: probe(r, 4.6 * s), a: i }));
  return (t, back, front) => {
    const f = mood(t);
    const open = smooth(t / 8) * smooth((D - t) / 8);
    back.glow(planet.x, planet.y, R * 1.7, color, 0.35 * open);
    for (let j = -Math.ceil(R); j <= R; j++) {
      for (let i = -Math.ceil(R); i <= R; i++) {
        const d = Math.hypot(i, j) / R;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d * d);
        // Se proyecta la malla sobre la esfera para que se curve con ella.
        const lon = Math.atan2(i / R, z) * R + t * (f.kind === 'rotación' ? 5 : 1.4);
        const lat = Math.asin(j / R) * R;
        const row = Math.floor(lat / (cell * 0.87));
        const u = ((lon + (row & 1 ? cell / 2 : 0)) / cell % 1 + 1) % 1;
        const v = ((lat / (cell * 0.87)) % 1 + 1) % 1;
        const line = u < 0.17 || v < 0.17;
        const wave = f.kind === 'ondas' ? smooth(Math.sin(d * 9 - t * 3) * 2) * f.k : f.kind === 'barrido' ? smooth(1 - Math.abs(i / R - Math.sin(t * 0.7)) * 5) * f.k : 0;
        const lit = 0.45 + 0.5 * drift(seed + Math.floor(lon / cell) * 7 + row, t / 3);
        if (j / R > 1 - open * 2) front.mist(planet.x + i, planet.y + j, d > 0.95 ? WHITE : color, open * (d ** 4 * 0.75 + (line ? 0.34 * lit + wave * 0.7 : wave * 0.14)));
      }
    }
    emitters.forEach(({ m, a }) => {
      const ring = orbit(() => planet, R * 1.55, 0.2, (a / emitters.length) * 6.28, 0.42);
      const q = ring(t);
      const p = q.front ? front : back;
      const edgeAt = between(planet, q, 0.66);
      p.line(q.x, q.y, edgeAt.x, edgeAt.y, color, 0.6 * open);
      p.glow(edgeAt.x, edgeAt.y, 5, color, 0.8 * open);
      p.blit(spinOf(m, t * 0.4 + a), q.x, q.y, open);
    });
  };
}

/** Gran portal dimensional: se abre con esfuerzo, muestra otro cielo y deja pasar algo. */
export function portal(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const colors = r.pick(DEEP);
  const size = r.range(32, 42) * s;
  const squash = r.range(0.62, 1);
  const seed = r.seed();
  const arms = r.int(2, 5);
  const cast = (['scout', 'capsule', 'sail', 'research', 'drone'] as const).map((k) => ship(k, r, s * 1.05));
  const light = colors[3]!;
  const every = r.range(9, 14);
  const doors = Array.from({ length: 6 }, () => edge(c));
  const mood = phases(r, D, ['estable', 'fluctúa', 'desborde'] as const, 16, 32);
  return (t, back, front) => {
    const f = mood(t);
    const open = smooth((t - 3) / 8) * smooth((D - 3 - t) / 7) * (1 + (f.kind === 'fluctúa' ? Math.sin(t * 2.7) * 0.12 * f.k : 0));
    for (let i = 0; i < 6; i++) {
      // Descargas que cosen el borde al abrirse y al cerrarse.
      const strain = Math.max(smooth(1 - Math.abs(t - 6) / 6), smooth(1 - Math.abs(D - 6 - t) / 6));
      const a = hash(seed, i, Math.floor(t * 6)) * 6.28;
      if (strain > 0.1) back.line(spot.x + Math.cos(a) * size * 0.3, spot.y + Math.sin(a) * size * 0.3 * squash, spot.x + Math.cos(a + 0.4) * size * 1.7, spot.y + Math.sin(a + 0.4) * size * 1.5 * squash, WHITE, 0.9 * strain, 0);
    }
    vortex(back, spot.x, spot.y, size, open, t, colors, seed % 97, squash, arms);
    if (f.kind === 'desborde') for (let i = 0; i < 120; i++) {
      const u = (hash(seed, i) + t * 0.13) % 1;
      const a = hash(seed, i, 1) * 6.28 + u * 2.4;
      front.mist(spot.x + Math.cos(a) * size * (0.8 + u * 2), spot.y + Math.sin(a) * size * (0.8 + u * 2) * squash, colors[2 + (i % 3)]!, (1 - u) * f.k * open);
    }
    for (let i = Math.max(0, Math.floor((t - 34) / every)); i <= t / every; i++) {
      const at = 13 + i * every;
      const age = t - at;
      if (at > D - 24 || age < 0 || age > 18) continue;
      const door = doors[i % 6]!;
      const path = (q: number) => between(spot, door, clamp((q - at) / 18) ** 1.4);
      front.ring(spot.x, spot.y, size * (0.4 + age * 0.35), 1, WHITE, 0.8 * (1 - age / 1.6), squash);
      fly(front, cast[Math.floor(hash(seed, i) * cast.length)]!, heading(path), t, { light, wake: 2.8, a: smooth(age / 1.6) });
    }
  };
}

/** Agujeros de gusano que se abren de a pares en lugares distintos: lo que entra por uno sale por el otro. */
export function wormholes(c: Scene): Draw {
  const { r, D, w, h, s } = c;
  const colors = r.pick(DEEP);
  const seed = r.seed();
  const turn = r.range(16, 24);
  const traveller = ship(r.pick(['scout', 'racer', 'drone'] as const), r, s * 1.1);
  const spots = Array.from({ length: Math.ceil(D / turn) + 1 }, () => {
    const a = { x: r.range(0.12, 0.88) * w, y: r.range(0.14, 0.86) * h };
    let b = a;
    for (let i = 0; i < 9 && Math.hypot(a.x - b.x, a.y - b.y) < Math.min(w, h) * 0.45; i++) b = { x: r.range(0.12, 0.88) * w, y: r.range(0.14, 0.86) * h };
    return { a, b, go: r.range(0, 6.28), out: r.range(0, 6.28) };
  });
  const size = r.range(12, 17) * s;
  return (t, back, front) => {
    const i = Math.floor(t / turn);
    const u = t - i * turn;
    const span = Math.min(turn, D - i * turn);
    const p = spots[i];
    if (!p || span < 9) return;
    const open = (lag: number) => smooth((u - lag) / 2.4) * smooth((span - 1 - u) / 2.4);
    vortex(back, p.a.x, p.a.y, size, open(0), t, colors, seed % 90, 0.8, 2);
    vortex(back, p.b.x, p.b.y, size, open(2), -t, colors, seed % 71, 0.8, 2);
    const mid = span * 0.48;
    const far = 74 * s;
    const inn = heading((q) => { const k = 1 - clamp((q - i * turn - 2) / (mid - 2)); return { x: p.a.x + Math.cos(p.go) * far * k ** 0.7, y: p.a.y + Math.sin(p.go) * far * 0.7 * k ** 0.7 }; });
    const out = heading((q) => { const k = clamp((q - i * turn - mid - 0.5) / (span - mid - 1)); return { x: p.b.x + Math.cos(p.out) * far * k ** 1.3, y: p.b.y + Math.sin(p.out) * far * 0.7 * k ** 1.3 }; });
    if (u < mid) fly(front, traveller, inn, t, { light: colors[3]!, a: smooth((u - 1.5) / 2) * smooth((mid - u) / 0.7) });
    else fly(front, traveller, out, t, { light: colors[3]!, a: smooth((u - mid - 0.4) / 0.7) * smooth((span - u) / 2) });
    jump(front, p.a.x, p.a.y, p.go, (u - mid + 0.8) / 1.6, colors[4]!, 11 * s);
    jump(front, p.b.x, p.b.y, p.out, (u - mid) / 1.6, colors[4]!, 11 * s);
  };
}

/** Red de satélites: orbitan planetas, se enlazan entre sí y reflejan la luz. */
export function satellites(c: Scene): Draw {
  const { r, D, s } = c;
  const hosts = c.home ? [c.home] : r.shuffle(c.planets).slice(0, r.int(1, 2));
  const list = hosts.length ? hosts : [{ ...c.spot, r: 14 }];
  const light = r.pick(LIGHTS);
  const seed = r.seed();
  const crew = list.flatMap((host, n) =>
    Array.from({ length: r.int(2, 3) }, (_, i, ) => ({ m: probe(r, r.range(5, 6.6) * s), n, ring: orbit(() => host, host.r + 8 + (i % 3) * 6, r.range(0.14, 0.28) * (i % 2 ? 1 : -1), i * 1.7 + n, 0.36 + (i % 3) * 0.14), spin: r.range(0.15, 0.5), i })),
  );
  const mood = phases(r, D, ['órbita', 'enlace', 'mapeo'] as const, 16, 34);
  return (t, back, front) => {
    const f = mood(t);
    const open = fade(t, D, 7, 8);
    const at = crew.map((b) => {
      const q = b.ring(t);
      const host = list[b.n]!;
      return { x: mix(host.x, q.x, open), y: mix(host.y, q.y, open), front: q.front };
    });
    crew.forEach((b, i) => {
      const p = at[i]!;
      const next = at[(i + 1) % at.length]!;
      if (f.kind === 'enlace') beam(back, p, next, t + i, light, f.k * open * 0.9);
      const layer = p.front ? front : back;
      const host = list[b.n]!;
      if (f.kind === 'mapeo' && p.front && i % 2 === 0) cone(front, p.x, p.y, Math.atan2(host.y - p.y, host.x - p.x), 0.3, 34 * s, light, 0.6 * f.k * open);
      layer.blit(spinOf(b.m, t * b.spin + b.i, 1), p.x, p.y, open, p.front ? 1 : 0.7);
      const flare = smooth(Math.sin(t * b.spin + b.i * 2 + hash(seed, i)) * 12 - 10.8) * open;
      if (flare > 0.05) {
        layer.glow(p.x, p.y, 11 * s, WHITE, flare);
        layer.line(p.x - 10 * flare * s, p.y, p.x + 10 * flare * s, p.y, WHITE, 0.8 * flare);
      }
      if (hash(i, Math.floor(t * 1.2)) > 0.75) layer.glow(p.x, p.y, 4, light, 0.8 * open);
    });
  };
}

/** Sonda autónoma: visita planetas, orbita cada uno y transmite lo que encuentra. */
export function rover(c: Scene): Draw {
  const { r, D, s } = c;
  const model = probe(r, r.range(9, 12) * s);
  const light = r.pick(LIGHTS);
  const list = r.shuffle(c.planets);
  const stops = (list.length ? list : [{ ...c.spot, id: '', r: 19 }]).slice(0, clamp(Math.round(D / 55), 1, 5));
  const [from, to] = [c.home ?? edge(c), edge(c)];
  const slot = D / (stops.length + 0.6);
  const travel = Math.min(18, slot * 0.4);
  const phase = r.range(0, 6.28);
  const seed = r.seed();
  const ringOf = (p: Point, t: number): Point & { front: boolean } => orbit(() => p, (c.planets[0]?.r ?? 14) + 9, 0.42, phase, 0.42)(t);
  const where = (t: number): Point & { front: boolean } => {
    const i = clamp(Math.floor(t / slot), 0, stops.length);
    const u = t - i * slot;
    const goal = stops[i];
    const prev = i ? ringOf(stops[i - 1]!, t) : { ...from, front: true };
    if (!goal) return { ...between(prev, to, smooth(u / (D - i * slot))), front: true };
    const k = smooth(u / travel);
    const ring = ringOf(goal, t);
    return { ...between(prev, ring, k), front: k < 0.98 || ring.front };
  };
  return (t, back, front) => {
    const i = clamp(Math.floor(t / slot), 0, stops.length);
    const u = t - i * slot;
    const at = where(t);
    const p = at.front ? front : back;
    for (let j = 1; j < 26; j++) {
      const q = where(t - j * 0.22);
      p.mist(q.x, q.y, light, (1 - j / 26) * 0.5);
    }
    const goal = stops[i];
    const busy = goal ? smooth((u - travel) / 3) * smooth((slot - u) / 3) : 0;
    if (goal && busy > 0.05) {
      const send = (Math.floor(t / 7) + i) % 2 === 0;
      if (at.front && !send) cone(front, at.x, at.y, Math.atan2(goal.y - at.y, goal.x - at.x), 0.24, 32 * s, light, 0.7 * busy);
      if (send) for (let j = 0; j < 9; j++) {
        // Paquetes de datos rumbo al centro.
        const v = (t * 0.22 + j / 9) % 1;
        const q = between(at, { x: c.w / 2, y: c.h * 0.47 }, v);
        const size = hash(seed, j) > 0.5 ? 1 : 0;
        for (let a = 0; a <= size; a++) back.mist(q.x + a, q.y, j % 3 ? light : WHITE, busy * Math.sin(v * Math.PI));
      }
    }
    p.glow(at.x, at.y, 8 * s, light, 0.3);
    p.blit(spinOf(model, t * 0.25 + Math.sin(t * 0.2), 1), at.x, at.y, fade(t, D, 2, 2));
    if ((t * 0.9) % 1 < 0.14) p.glow(at.x, at.y - 3, 5, WHITE, 0.95);
  };
}

/** Holograma: un proyector dibuja mundos, naves y figuras que se transforman. */
export function hologram(c: Scene): Draw {
  const { r, D, s } = c;
  const at = clear(c);
  const color = r.pick(tones('#70e0ff #80ffb0 #ffb870 #c8a0ff'));
  const size = r.range(24, 32) * s;
  const base = buoy(r, 5.5 * s);
  const seed = r.seed();
  const N = 34;
  const mood = phases(r, D, ['mundo', 'cubo', 'toro', 'galaxia', 'hélice', 'nave'] as const, 13, 26);
  const vessel = ship('cruiser', r, s);
  type V = [number, number, number];
  const shape = (kind: string, i: number, j: number): V => {
    const [u, v] = [(i / N) * 6.28, (j / 8) * Math.PI];
    if (kind === 'mundo') return [Math.cos(u) * Math.sin(v), Math.cos(v), Math.sin(u) * Math.sin(v)];
    if (kind === 'cubo') {
      const k = Math.max(Math.abs(Math.cos(u)), Math.abs(Math.sin(u)));
      return [(Math.cos(u) / k) * 0.68, (j / 8 - 0.5) * 1.36, (Math.sin(u) / k) * 0.68];
    }
    if (kind === 'toro') return [Math.cos(u) * (0.72 + 0.28 * Math.cos(v * 2)), 0.28 * Math.sin(v * 2), Math.sin(u) * (0.72 + 0.28 * Math.cos(v * 2))];
    if (kind === 'galaxia') {
      const q = i / N;
      return [Math.cos(q * 5 + (j % 4) * 1.57) * q, (hash(i, j) - 0.5) * 0.16, Math.sin(q * 5 + (j % 4) * 1.57) * q];
    }
    if (kind === 'nave') return [0, 0, 0];
    const q = i / N;
    return [Math.cos(q * 9 + (j % 2) * Math.PI) * 0.45 * (j < 2 ? 1 : (j - 4.5) / 3.5), (q - 0.5) * 2, Math.sin(q * 9 + (j % 2) * Math.PI) * 0.45 * (j < 2 ? 1 : (j - 4.5) / 3.5)];
  };
  return (t, back, front) => {
    const f = mood(t);
    const was = mood(Math.max(0, t - f.t - 0.01)).kind;
    const k = fade(t, D, 5, 6) * (hash(seed, Math.floor(t * 11)) > 0.05 ? 1 : 0.35);
    const y = at.y - size * 0.3;
    const foot = { x: at.x, y: at.y + size * 1.05 };
    cone(back, foot.x, foot.y - 3, -Math.PI / 2, 0.42, size * 2.1, color, 0.3 * k);
    const [ca, sa] = [Math.cos(t * 0.5), Math.sin(t * 0.5)];
    const m = smooth(f.t / 3);
    const scan = ((t * 0.3) % 1) * 2.4 - 1.2;
    const point = (i: number, j: number) => {
      const [p, q] = [shape(was, i % N, j), shape(f.kind, i % N, j)];
      const v = [mix(p[0], q[0], m), mix(p[1], q[1], m), mix(p[2], q[2], m)] as const;
      const [x, z] = [v[0] * ca - v[2] * sa, v[0] * sa + v[2] * ca];
      return { x: at.x + x * size, y: y + (v[1] * 0.94 + z * 0.3) * size, z, v: v[1] };
    };
    const solid = f.kind === 'nave' ? 1 - m : 1;
    if (solid > 0.03) for (let j = 0; j <= 8; j++) for (let i = 0; i < N; i++) {
      const p = point(i, j);
      const q = f.kind === 'hélice' || f.kind === 'galaxia' ? point(Math.min(N - 1, i + 1), j) : point(i + 1, j);
      const lit = k * solid * (0.34 + 0.3 * p.z + 0.7 * smooth(1 - Math.abs(p.v - scan) * 5));
      front.line(p.x, p.y, q.x, q.y, color, lit);
      if (j < 8 && i % 4 === 0 && f.kind !== 'galaxia') {
        const down = point(i, j + 1);
        front.line(p.x, p.y, down.x, down.y, color, lit * 0.8);
      }
    }
    if (f.kind === 'nave') {
      const img = spriteOf(vessel, t * 0.4);
      for (let j = 0, o = 0; j < img.size; j++) for (let i = 0; i < img.size; i++, o += 4) {
        if (!img.data[o + 3]) continue;
        const v = (img.data[o]! + img.data[o + 1]! + img.data[o + 2]!) / 765;
        front.mist(at.x + i - img.half, y + j - img.half, v > 0.75 ? WHITE : color, k * f.k * (j % 2 ? 0.45 : 1) * (0.3 + v));
      }
    }
    front.blit(spinOf(base, t * 0.3, 0), foot.x, foot.y + 2, fade(t, D, 3, 3));
    front.glow(foot.x, foot.y - 4, 7, color, 0.8 * k);
  };
}

/** Objeto desconocido: cruza sin prisa, no responde y altera lo que tiene cerca. */
export function visitor(c: Scene): Draw {
  const { r, D, s } = c;
  const kind = r.pick(RELICS);
  const model = relic(r, kind, r.range(13, 18) * s);
  const trip = route(c, { speed: r.range(3.5, 5.5), stops: 0.35 });
  const color = r.pick(LIGHTS);
  const seed = r.seed();
  const spin = r.range(0.12, 0.3) * r.sign();
  const mood = phases(r, D, ['mudo', 'halo', 'atracción', 'eco'] as const, 15, 32);
  return (t, back, front) => {
    const f = mood(t);
    const p = trip.at(t);
    const y = p.y + Math.sin(t * 0.35) * 3;
    back.glow(p.x, y, model.radius * 2.4, color, 0.22 + 0.2 * drift(seed, t / 5));
    if (f.kind === 'eco') for (let i = 1; i <= 5; i++) {
      const q = trip.at(t - i * 2.4);
      back.blit(spinOf(model, (t - i * 2.4) * spin, 1), q.x, q.y + Math.sin((t - i * 2.4) * 0.35) * 3, f.k * (0.62 - i * 0.1), 0.8);
    }
    for (let i = 0; i < 90; i++) {
      const a = hash(seed, i) * 6.28 + t * 0.25 * (hash(seed, i, 1) + 0.4);
      const u = (hash(seed, i, 2) + t * 0.05) % 1;
      const q = model.radius * (f.kind === 'atracción' ? mix(1.6, 0.6 + (1 - u) * 3, f.k) : 1.35 + 0.5 * Math.sin(t * 0.4 + i));
      const layer = Math.sin(a) > 0 ? front : back;
      layer.mist(p.x + Math.cos(a) * q, y + Math.sin(a) * q * 0.45, i % 6 ? color : WHITE, 0.35 + 0.5 * Math.sin(t + i));
    }
    front.blit(spinOf(model, t * spin, 1), p.x, y);
    if (f.kind === 'halo') for (const v of [0, 1]) front.ring(p.x, y, model.radius * (1.15 + v * 0.3) + Math.sin(t * 1.4 + v) * 2, 1, v ? WHITE : color, 0.8 * f.k, 0.45);
    for (const q of c.planets) {
      const d = Math.hypot(q.x - p.x, q.y - y);
      const near = smooth(1.6 - d / (55 * s));
      if (near > 0.03 && Math.sin(t * 9 + q.x) > -0.2) front.ring(q.x, q.y, q.r + 2, 1, color, 0.8 * near);
    }
  };
}

/** Constelación que se dibuja estrella por estrella, brilla entera y se apaga. */
export function constellation(c: Scene): Draw {
  const { r, D, s, spot } = c;
  const seed = r.seed();
  const color = r.pick(LIGHTS);
  const n = r.int(7, 11);
  const drawings = Array.from({ length: Math.max(1, Math.round(D / 70)) }, () => {
    const stars: Point[] = [{ x: 0, y: 0 }];
    for (let i = 1; i < n; i++) {
      let best = { x: 0, y: 0 };
      let far = -1;
      for (let k = 0; k < 9; k++) {
        const p = { x: r.range(-1, 1) * 92 * s, y: r.range(-1, 1) * 56 * s };
        const d = Math.min(...stars.map((q) => Math.hypot(q.x - p.x, q.y - p.y)));
        if (d > far) [best, far] = [p, d];
      }
      stars.push(best);
    }
    // Cada estrella se une con la más cercana ya dibujada: siempre queda un árbol legible.
    const links = stars.slice(1).map((p, i) => stars.slice(0, i + 1).reduce((m, q, j) => (Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(stars[m]!.x - p.x, stars[m]!.y - p.y) ? j : m), 0));
    return { stars, links };
  });
  const span = D / drawings.length;
  return (t, back) => {
    const i = clamp(Math.floor(t / span), 0, drawings.length - 1);
    const u = t - i * span;
    const { stars, links } = drawings[i]!;
    const pace = (span * 0.5) / n;
    const out = smooth((span - u) / 7);
    const sway = Math.sin(t * 0.03) * 0.14;
    const at = (p: Point) => ({ x: spot.x + p.x * Math.cos(sway) - p.y * Math.sin(sway), y: spot.y + p.x * Math.sin(sway) + p.y * Math.cos(sway) });
    const done = smooth((u - pace * n) / 4) * out;
    cloudOf(back, at, stars, done, t);
    links.forEach((from, j) => {
      const k = smooth((u - (j + 1) * pace) / (pace * 0.8));
      if (k <= 0) return;
      const [a, b] = [at(stars[from]!), at(stars[j + 1]!)];
      const q = between(a, b, k);
      back.line(a.x, a.y, q.x, q.y, color, (0.55 + 0.35 * done * Math.sin(t * 1.1 + j)) * out);
      if (k < 1) back.glow(q.x, q.y, 7, WHITE, out);
    });
    stars.forEach((p, j) => {
      const k = smooth((u - j * pace) / 1.6) * out;
      const q = at(p);
      const z = (4 + 4 * hash(seed, j, i)) * s * (0.8 + 0.35 * Math.sin(t * 1.7 + j * 2));
      back.glow(q.x, q.y, z * 2.1, color, 0.75 * k);
      back.glow(q.x, q.y, z * 0.7, WHITE, k);
      back.line(q.x - z * 1.5, q.y, q.x + z * 1.5, q.y, WHITE, 0.6 * k);
      back.line(q.x, q.y - z * 1.5, q.x, q.y + z * 1.5, WHITE, 0.6 * k);
    });
  };
  function cloudOf(p: Parameters<Draw>[1], at: (q: Point) => Point, stars: Point[], k: number, t: number) {
    if (k < 0.05) return;
    for (let i = 0; i < 260; i++) {
      const [a, b] = [stars[i % stars.length]!, stars[(i * 7 + 1) % stars.length]!];
      const q = at(between(a, b, hash(seed, i)));
      p.mist(q.x + (hash(seed, i, 1) - 0.5) * 26 * s, q.y + (hash(seed, i, 2) - 0.5) * 26 * s, color, k * 0.55 * Math.max(0, Math.sin(t * 0.8 + i)));
    }
  }
}
