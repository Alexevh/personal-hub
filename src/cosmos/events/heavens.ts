import { rgb, type RGB } from '../../planets/render';
import { blast, cloud, field, haze, lightning, WHITE } from '../effects';
import { moon, rock, spinOf } from '../models';
import { between, edge, fade, phases, route, type Draw, type Point, type Scene } from '../motion';
import { clamp, drift, hash, mix, smooth } from '../random';

const tones = (list: string): RGB[] => list.split(' ').map(rgb);
const NEBULAE = ['#3c1c5c #6c2c84 #b0489c #f088b0 #ffd8d0', '#10344c #18607c #2c9ca4 #7cdcc4 #e0ffe4', '#4c2010 #8c3c18 #d07028 #f8b450 #fff0b8', '#141c54 #2c3c94 #5874d0 #98b8f4 #e8f4ff', '#10382c #1c6844 #48a058 #a4d870 #f4ffc0'].map(tones);

/** Lluvia de meteoritos: oleadas desde un mismo punto del cielo, algunos con roca y fragmentos. */
export function meteors(c: Scene): Draw {
  const { r, D, w, h, s } = c;
  const angle = r.range(0.35, 0.95) + (r.chance(0.5) ? Math.PI / 2 : 0);
  const seed = r.seed();
  const heat = r.pick(tones('#ffd9a0 #a8e4ff #b8ffc8 #ffb0c8'));
  const mood = phases(r, D, ['llovizna', 'oleada', 'tormenta', 'calma'] as const, 12, 30);
  const rocks = Array.from({ length: 3 }, () => rock(r, r.range(2.6, 4.4) * s));
  const [dx, dy] = [Math.cos(angle), Math.sin(angle)];
  const span = Math.hypot(w, h);
  return (t, back, front) => {
    for (let k = Math.floor((t - 6) / 0.16); k <= t / 0.16; k++) {
      const born = k * 0.16;
      if (born < 0 || born > D - 5) continue;
      const f = mood(born);
      const rate = mix(0.16, { llovizna: 0.2, oleada: 0.5, tormenta: 0.8, calma: 0.06 }[f.kind], f.k);
      if (hash(seed, k) > rate) continue;
      const depth = hash(seed, k, 1);
      const big = depth > 0.9;
      const speed = (big ? 42 : 60 + depth * 130) * s;
      const life = big ? 5 : 1.1 + hash(seed, k, 2) * 1.5;
      const u = (t - born) / life;
      if (u > 1) continue;
      const along = hash(seed, k, 3) * span * 0.9 - span * 0.25;
      const across = (hash(seed, k, 4) - 0.5) * span;
      const x = w / 2 + dx * (along - span * 0.2 + speed * (t - born)) - dy * across;
      const y = h / 2 + dy * (along - span * 0.2 + speed * (t - born)) + dx * across;
      const p = depth > 0.55 ? front : back;
      const k1 = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.6;
      const tail = big ? 34 * s : 8 + depth * 18;
      for (let i = tail; i > 0; i--) {
        const v = 1 - i / tail;
        const wob = big ? (haze(x + i * 3, y + t * 20) - 0.5) * (1 - v) * 8 : 0;
        p.mist(x - dx * i - dy * wob, y - dy * i + dx * wob, v > 0.7 ? WHITE : heat, k1 * v * v * (0.4 + depth * 0.6));
        if (big && v > 0.4) p.mist(x - dx * i - dy * (wob + 1), y - dy * i + dx * (wob + 1), [255, 140, 60], k1 * v * v * 0.8);
      }
      p.glow(x, y, (big ? 9 : 2.5 + depth * 2) * s, heat, 0.8 * k1);
      if (big) p.blit(spinOf(rocks[k % 3 < 0 ? 0 : k % 3]!, t * 2.4 + k), x, y, Math.min(1, k1 * 1.6));
      if (big && u > 0.55) for (let i = 0; i < 4; i++) p.mist(x - dx * i * 5 + (hash(k, i) - 0.5) * (u - 0.55) * 50, y - dy * i * 5 + (hash(k, i, 1) - 0.5) * (u - 0.55) * 50, heat, k1);
    }
  };
}

/** Cometa: cola de iones recta y cola de polvo curva, siempre en contra de la luz del centro. */
export function comet(c: Scene): Draw {
  const { r, D, w, h, s } = c;
  const [ion, dust] = [r.pick(tones('#7cc8ff #8cffd8 #b0a0ff')), r.pick(tones('#ffe0a8 #ffd0c0 #f4f0d8'))];
  const start = edge(c, r.int(0, 1), 34);
  const end = edge(c, start.x < 0 ? 1 : 0, 34);
  const trip = route(c, { from: start, to: end, via: [{ x: w * r.range(0.35, 0.65), y: h * r.range(0.12, 0.88) }] });
  const core = rock(r, r.range(3.4, 5) * s, rgb('#b8c4d0'));
  const seed = r.seed();
  const long = r.range(80, 130) * s;
  const mood = phases(r, D, ['sereno', 'estallido', 'chorros'] as const, 16, 36);
  return (t, back, front) => {
    const p = trip.at(t);
    const f = mood(t);
    const [ax, ay] = [p.x - w / 2, p.y - h * 0.47];
    const away = Math.atan2(ay, ax);
    const near = 1.25 - clamp(Math.hypot(ax / w, ay / h) * 1.3, 0, 0.7);
    const burst = f.kind === 'estallido' ? f.k : 0;
    const reach = long * near * (0.85 + drift(seed, t / 7) * 0.3 + burst * 0.35);
    for (let i = 0; i < reach; i++) {
      const u = i / reach;
      const wide = 1 + u * 5 * s;
      for (let v = -wide; v <= wide; v++) {
        const n = haze(i * 1.6 - t * 26, v * 5 + seed % 97);
        back.mist(p.x + Math.cos(away) * i - Math.sin(away) * v, p.y + Math.sin(away) * i + Math.cos(away) * v, ion, (1 - u) ** 1.5 * (0.25 + n * 0.75) * (1 - (Math.abs(v) / (wide + 1)) ** 2));
      }
    }
    // El polvo queda sobre el camino ya recorrido.
    for (let i = 0; i < 260; i++) {
      const age = ((t * 0.045 + hash(seed, i)) % 1) * 15;
      const q = trip.at(t - age * 0.8);
      const u = age / 15;
      const spread = (hash(seed, i, 1) - 0.5) * (3 + u * 26) * s;
      const push = u * u * reach * 0.62;
      back.mist(q.x + Math.cos(away) * push - Math.sin(away) * spread, q.y + Math.sin(away) * push + Math.cos(away) * spread, i % 7 ? dust : WHITE, (1 - u) * (0.75 + burst * 0.25) * near);
    }
    front.glow(p.x, p.y, (17 + burst * 9) * s, ion, 0.55 + burst * 0.2);
    front.glow(p.x, p.y, (9 + burst * 5) * s, WHITE, 0.75);
    if (f.kind === 'chorros') for (const k of [0, 2.1]) for (let i = 4; i < 22 * s; i++) front.mist(p.x + Math.cos(t * 0.8 + k + i * 0.07) * i, p.y + Math.sin(t * 0.8 + k + i * 0.07) * i * 0.8, WHITE, f.k * (1 - i / (22 * s)));
    front.blit(spinOf(core, t * 0.5), p.x, p.y);
  };
}

/** Campo de asteroides: rocas que giran a distintas profundidades y a veces chocan. */
export function asteroids(c: Scene): Draw {
  const { r, D, w, h, s } = c;
  const angle = r.range(-0.35, 0.35) + (r.chance(0.5) ? Math.PI : 0);
  const n = r.int(16, 26);
  const span = Math.hypot(w, h) + 60;
  const tone = tones('#8c7c6c #7c7c88 #947058 #64707c');
  const seed = r.seed();
  const plans = [1.5, 2.2, 3.2, 4.6, 6.5, 9].map((z) => rock(r, z * s * r.range(0.85, 1.15), r.pick(tone)));
  const thick = r.range(38, 70) * s;
  const pace = r.range(0.8, 1.25);
  const rocks = Array.from({ length: n }, (_, i) => {
    const z = hash(seed, i);
    return { z, plan: plans[Math.min(5, Math.floor(z ** 1.7 * 6))]!, off: r.range(0, span), lane: r.range(-1, 1) * thick, spin: r.range(0.1, 0.7) * r.sign(), lean: r.int(-2, 2), speed: (3.2 + z * 4.4) * pace };
  }).sort((a, b) => a.z - b.z);
  const crashes = Array.from({ length: Math.max(1, Math.round(D / 55)) }, (_, i) => ({ at: 14 + ((i + r()) * (D - 34)) / Math.max(1, Math.round(D / 55)), p: { x: c.spot.x + r.range(-60, 60) * s, y: c.spot.y + r.range(-24, 24) * s }, a: r.range(0, 6.28), one: plans[r.int(2, 4)]!, two: plans[r.int(2, 4)]!, seed: r.seed() }));
  return (t, back, front) => {
    // El campo entra por un lado y termina de salir por el otro.
    const flow = (u: number, z: number) => smooth((t - (1 - z) * 5) / 9) * smooth((D - t) / 9) * (u > 0 ? 1 : 1);
    for (let i = 0; i < 150; i++) {
      const u = (hash(seed, i, 5) * span + t * 4 * pace) % span - span / 2;
      const v = (hash(seed, i, 6) - 0.5) * thick * 2.6;
      back.mist(c.spot.x * 0.3 + w * 0.35 + Math.cos(angle) * u - Math.sin(angle) * v, c.spot.y * 0.6 + h * 0.2 + Math.sin(angle) * u + Math.cos(angle) * v, tone[i % 4]!, 0.55 * flow(1, 0.5));
    }
    rocks.forEach((b) => {
      const u = ((b.off + t * b.speed) % span) - span / 2;
      const x = c.spot.x * 0.3 + w * 0.35 + Math.cos(angle) * u - Math.sin(angle) * b.lane;
      const y = c.spot.y * 0.6 + h * 0.2 + Math.sin(angle) * u + Math.cos(angle) * b.lane + Math.sin(t * 0.1 + b.off) * 3;
      (b.z > 0.62 ? front : back).blit(spinOf(b.plan, t * b.spin + b.off, b.lean), x, y, flow(1, b.z), 0.6 + b.z * 0.45);
    });
    for (const k of crashes) {
      const d = t - k.at;
      if (d < -11 || d > 26) continue;
      const push = d < 0 ? -d * 5.5 : 0;
      if (d < 0) {
        const e = smooth((d + 11) / 3);
        front.blit(spinOf(k.one, t * 0.5), k.p.x - Math.cos(k.a) * (push + 3), k.p.y - Math.sin(k.a) * (push + 3), e);
        front.blit(spinOf(k.two, -t * 0.6), k.p.x + Math.cos(k.a) * (push + 3), k.p.y + Math.sin(k.a) * (push + 3), e);
        continue;
      }
      if (d < 0.5) front.glow(k.p.x, k.p.y, 22 * s, [255, 236, 190], 1 - d * 2);
      for (let i = 0; i < 9; i++) {
        const a = hash(k.seed, i) * 6.28;
        const v = (1.2 + 3.4 * hash(k.seed, i, 1)) * d * s;
        front.blit(spinOf(plans[i % 3]!, t * (0.6 + hash(k.seed, i, 2)) * (i % 2 ? 1 : -1)), k.p.x + Math.cos(a) * v, k.p.y + Math.sin(a) * v * 0.8, 1 - d / 26);
      }
      for (let i = 0; i < 70; i++) {
        const a = hash(k.seed, i, 3) * 6.28;
        const v = 34 * s * hash(k.seed, i, 4) * (1 - Math.exp(-d * 0.35));
        front.mist(k.p.x + Math.cos(a) * v, k.p.y + Math.sin(a) * v * 0.8, tone[i % 4]!, 0.8 * (1 - d / 16));
      }
    }
  };
}

/** Nebulosa pasajera: se condensa, fluye, enciende estrellas nuevas y se deshace. */
export function nebula(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const colors = r.pick(NEBULAE);
  const other = r.pick(NEBULAE.filter((n) => n !== colors));
  const [rx, ry] = [r.range(62, 92) * s, r.range(38, 56) * s];
  const seed = r.seed();
  // El dibujo de la nube se achica con ella.
  const grain = r.range(0.8, 1.3) / s;
  const twist = r.range(0, 2.6) * r.sign();
  const stars = Array.from({ length: r.int(5, 11) }, (_, i) => ({ x: spot.x + r.range(-0.62, 0.62) * rx, y: spot.y + r.range(-0.6, 0.6) * ry, at: D * r.range(0.15, 0.75), size: r.range(5, 11) * s, beat: i }));
  return (t, back) => {
    const k = fade(t, D, Math.min(18, D * 0.25), Math.min(20, D * 0.25));
    const breath = 0.92 + drift(seed, t / 21) * 0.2;
    cloud(back, spot.x + rx * 0.3, spot.y - ry * 0.2, rx * 0.8 * breath, ry * 0.85, other, k * 0.62, t, seed + 9, { cover: 0.42 + drift(seed + 1, t / 25) * 0.12, flow: 1.1, grain, twist: -twist * 0.6 });
    cloud(back, spot.x, spot.y, rx * breath, ry * breath, colors, k * 0.9, t, seed, { cover: 0.44 + drift(seed + 2, t / 18) * 0.16, flow: 0.8, grain, twist: twist * (0.7 + t / D) });
    for (const q of stars) {
      const born = smooth((t - q.at) / 6) * k;
      if (born < 0.02) continue;
      const v = born * (0.7 + 0.3 * drift(seed + q.beat, t * 0.9));
      if (t - q.at < 5) back.ring(q.x, q.y, (t - q.at) * 5 * s, 1, colors.at(-1)!, 0.7 * (1 - (t - q.at) / 5));
      back.glow(q.x, q.y, q.size * 1.6, colors[3]!, 0.7 * v);
      back.glow(q.x, q.y, q.size * 0.5, WHITE, v);
      back.line(q.x - q.size * v, q.y, q.x + q.size * v, q.y, WHITE, 0.5 * v);
      back.line(q.x, q.y - q.size * v, q.x, q.y + q.size * v, WHITE, 0.5 * v);
    }
  };
}

/** Tormenta cósmica: nubes oscuras que se desplazan y se iluminan por dentro con los rayos. */
export function storm(c: Scene): Draw {
  const { r, D, spot, w, s } = c;
  const dark = r.pick([tones('#141c30 #242c48 #384464 #50608c #7888b8'), tones('#201428 #382040 #543058 #7c4878 #b078a4'), tones('#0c2428 #143c40 #205858 #3c8078 #70b4a0')]);
  const spark = r.pick(tones('#a8d8ff #e0b8ff #b8ffe4'));
  const [rx, ry] = [r.range(70, 98) * s, r.range(34, 46) * s];
  const [seed, dir] = [r.seed(), r.sign()];
  const mood = phases(r, D, ['carga', 'furia', 'calma'] as const, 14, 32);
  const every = 0.9;
  return (t, back, front) => {
    const k = fade(t, D, 12, 14);
    const x = spot.x + dir * (t / D - 0.5) * w * 0.22;
    let flash = 0;
    let where = { x, y: spot.y };
    for (let i = Math.floor(t / every) - 1; i <= t / every; i++) {
      const f = mood(i * every);
      const at = i * every + hash(seed, i) * 0.6;
      const age = t - at;
      if (hash(seed, i, 1) > { carga: 0.3, furia: 0.85, calma: 0.1 }[f.kind] || age < 0 || age > 0.55) continue;
      const a = { x: x + (hash(seed, i, 2) - 0.5) * rx * 1.4, y: spot.y + (hash(seed, i, 3) - 0.5) * ry };
      const b = { x: a.x + (hash(seed, i, 4) - 0.5) * 110 * s, y: a.y + (0.2 + hash(seed, i, 5)) * 62 * s };
      const v = (1 - age / 0.55) * (Math.sin(age * 40) > -0.4 ? 1 : 0.3);
      flash = Math.max(flash, v);
      where = a;
      if (hash(seed, i, 6) > 0.35) lightning(hash(seed, i, 7) > 0.6 ? front : back, a, b, seed + i, spark, v * k);
    }
    cloud(back, x, spot.y - 4, rx, ry, dark, k * 0.95, t * dir, seed, { cover: 0.4, flow: 3, grain: 0.95 / s, twist: 0.7 * Math.sin(t * 0.03) });
    if (flash) {
      back.glow(where.x, where.y, 58 * s, spark, 0.75 * flash * k, 0.7);
      cloud(back, x, spot.y - 4, rx, ry, [dark[3]!, spark], k * 0.5 * flash, t * dir, seed + 1, { cover: 0.4, flow: 3, grain: 1.1 });
    }
    cloud(front, x + 30 * s * dir, spot.y + ry * 0.55, rx * 0.6, ry * 0.4, dark, k * 0.5, t * dir * 1.4, seed + 3, { cover: 0.4, flow: 4 });
  };
}

/** Aurora: cortinas de luz que ondulan sobre un planeta o en el vacío. */
export function aurora(c: Scene): Draw {
  const { r, D, s } = c;
  const planet = c.home ?? (r.chance(0.55) ? r.pick(c.planets) : null);
  const [low, high] = r.pick([tones('#58f0a0 #a060f0'), tones('#60e8e0 #f060b0'), tones('#f0d060 #f05070'), tones('#70b0ff #70ffc0')]) as [RGB, RGB];
  const at: Point = planet ? { x: planet.x, y: planet.y - 8 * s } : c.spot;
  const width = (planet ? r.range(56, 74) : r.range(90, 130)) * s;
  const bands = r.int(2, 4);
  const seed = r.seed();
  const mood = phases(r, D, ['velo', 'cortinas', 'llamarada', 'pulso'] as const, 16, 34);
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 9, 11);
    for (let b = 0; b < bands; b++) {
      const p = b === bands - 1 ? front : back;
      const power = k * (0.4 + 0.45 * drift(seed + b, t / 8) + (f.kind === 'llamarada' ? 0.35 * f.k : 0));
      for (let i = -width; i <= width; i++) {
        const u = i / width;
        const fold = Math.sin(i * 0.05 / s + t * 0.22 + b * 2) * 8 * s + Math.sin(i * 0.017 / s - t * 0.13 + b) * 12 * s;
        const x = at.x + i + Math.sin(i * 0.09 / s + t * 0.35 + b) * 5 * s;
        const y = at.y + (b - bands / 2) * 11 * s + fold + (planet ? u * u * 26 * s : 0);
        const ray = haze(i * 5 + t * 5 + b * 31, t * 3 + b * 17);
        const pulse = f.kind === 'pulso' ? 0.5 + 0.5 * Math.sin(i * 0.1 - t * 2.4) : 1;
        const tall = (18 + ray * (f.kind === 'cortinas' ? 46 : 30)) * s * (1 - u * u * 0.6);
        const glow = power * (0.35 + ray) * (1 - u * u) * mix(1, pulse, f.k);
        for (let j = 0; j < tall; j++) {
          const v = j / tall;
          p.mist(x, y - j, [mix(low[0], high[0], v), mix(low[1], high[1], v), mix(low[2], high[2], v)], glow * (1 - v) ** 1.3 * (j < 2 ? 1.3 : 0.85) * (p === front ? 0.6 : 1));
        }
      }
    }
  };
}

/** Eclipse: una luna errante cubre un planeta, con corona, anillo de diamante y sombra. */
export function eclipse(c: Scene): Draw {
  const { r, D, s, w, h } = c;
  const planet = c.home ?? r.pick(c.planets) ?? { ...c.spot, id: '', r: 19 * s };
  const size = planet.r * r.range(1.04, 1.25);
  const body = moon(r, size, r.pick(tones('#5c5c6c #6c5850 #48586c #60506c')));
  const a = r.range(-0.5, 0.5) + (r.chance(0.5) ? Math.PI : 0);
  const fire = r.pick(tones('#ffe0a0 #ffc0b0 #c8e8ff'));
  const seed = r.seed();
  const [from, to] = [clamp(D * 0.34, 14, 70), D - clamp(D * 0.34, 14, 70)];
  const far = Math.hypot(w, h) * 0.32;
  return (t, back, front) => {
    // Se acerca, permanece casi quieta delante del planeta y se aleja.
    const u = t < from ? -((1 - t / from) ** 2.2) * far - 5 : t > to ? ((t - to) / (D - to)) ** 2.2 * far + 5 : mix(-5, 5, (t - from) / (to - from));
    const [x, y] = [planet.x + Math.cos(a) * u, planet.y + Math.sin(a) * u * 0.8];
    const cover = smooth(1.15 - Math.abs(u) / (size * 1.5));
    const k = fade(t, D, 4, 4);
    if (cover > 0.02) {
      back.glow(planet.x, planet.y, size * 3.4, fire, 0.55 * cover);
      for (let i = 0; i < 150; i++) {
        const v = (i / 150) * 6.28;
        const ray = haze(i * 5.1 + t * 1.3, seed % 128 + t * 0.9);
        const long = size * (0.35 + 1.5 * ray ** 2 * (0.7 + 0.6 * drift(seed, t / 6)));
        for (let j = 0; j < long; j++) front.mist(planet.x + Math.cos(v) * (size + j), planet.y + Math.sin(v) * (size + j), j < 2 ? WHITE : fire, cover * (1 - j / long) ** 1.4 * 0.85);
      }
    }
    front.glow(x, y, size * 1.35, [8, 10, 20], 0.55 * k);
    front.blit(spinOf(body, t * 0.02), x, y, k, 1 - cover * 0.72);
    // Contacto: el borde deja escapar un último rayo.
    const contact = smooth(1 - Math.abs(Math.abs(u) - 4.2) / 1.6) * cover;
    if (contact > 0.05) {
      const e = { x: x - Math.cos(a) * Math.sign(u) * size, y: y - Math.sin(a) * Math.sign(u) * size };
      front.glow(e.x, e.y, 15 * s, WHITE, contact);
      front.line(e.x - 20 * s * contact, e.y, e.x + 20 * s * contact, e.y, WHITE, 0.8 * contact);
      front.line(e.x, e.y - 14 * s * contact, e.x, e.y + 14 * s * contact, WHITE, 0.8 * contact);
    }
    for (let i = 0; i < 3; i++) {
      // Protuberancias.
      const v = hash(seed, i) * 6.28 + t * 0.01;
      const life = drift(seed + i, t / 12);
      for (let j = 0; j < 20; j++) {
        const z = (j / 19) * Math.PI;
        front.mist(planet.x + Math.cos(v + (j / 19 - 0.5) * 0.35) * (size + Math.sin(z) * 9 * s * life), planet.y + Math.sin(v + (j / 19 - 0.5) * 0.35) * (size + Math.sin(z) * 9 * s * life), [255, 120, 90], cover * life);
      }
    }
  };
}

/** Estrellas fugaces en ramilletes, que dejan un reguero de polvo brillante. */
export function shootingStars(c: Scene): Draw {
  const { r, D, w, h, s } = c;
  const seed = r.seed();
  const every = r.range(5, 10);
  const colors = tones('#fff0c0 #a8e0ff #ffc0e0 #c0ffd0');
  const curl = r.range(-0.4, 0.4);
  return (t, back, front) => {
    for (let k = Math.max(0, Math.floor((t - 9) / every)); k <= t / every; k++) {
      const born = k * every + 1.5;
      if (born > D - 9) continue;
      const n = 2 + Math.floor(hash(seed, k) * 5);
      const o = { x: w * (0.1 + 0.8 * hash(seed, k, 1)), y: h * (0.05 + 0.45 * hash(seed, k, 2)) };
      const aim = 0.4 + hash(seed, k, 3) * 2.3;
      for (let i = 0; i < n; i++) {
        const age = t - born - i * 0.22;
        if (age < 0) continue;
        const a = aim + (i - (n - 1) / 2) * 0.17;
        const speed = (78 + 46 * hash(seed, k, i + 5)) * s;
        const life = 1.7 + hash(seed, k, i + 15);
        const color = colors[(k + i) % 4]!;
        const path = (v: number) => ({ x: o.x + Math.cos(a + curl * v) * speed * v, y: o.y + Math.sin(a + curl * v) * speed * v });
        const head = Math.min(age, life);
        // Polvo que cae y titila mucho después de que pasó la estrella.
        for (let j = 0; j < 46; j++) {
          const v = (j / 46) * head;
          const old = age - v;
          if (old > 6) continue;
          const q = path(v);
          back.mist(q.x + (hash(k + j, i) - 0.5) * old * 3, q.y + (hash(k + j, i, 1) - 0.3) * old * 2.4, j % 3 ? color : WHITE, (1 - old / 6) ** 2 * (0.45 + 0.55 * Math.sin(t * 7 + j * 2.4)));
        }
        if (age > life + 0.6) continue;
        const q = path(head);
        const dim = clamp((life + 0.6 - age) / 0.8);
        for (let j = 0; j < 40; j++) {
          const z = path(Math.max(0, head - j * 0.011));
          front.mist(z.x, z.y, j < 8 ? WHITE : color, (1 - j / 40) * dim);
          if (j < 20) front.mist(z.x, z.y + 1, color, (1 - j / 20) * 0.7 * dim);
        }
        front.glow(q.x, q.y, 7 * s, color, dim);
        front.glow(q.x, q.y, 3, WHITE, dim);
      }
    }
  };
}

/** Pozo gravitatorio: disco de acreción que gira, luz curvada, chorros y materia que cae. */
export function gravityWell(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const size = r.range(9, 13) * s;
  const squash = r.range(0.24, 0.5);
  const hot = r.pick([tones('#6c2010 #d05818 #ffb040 #fff4d0'), tones('#28206c #5848d0 #70b0ff #f0f8ff'), tones('#501058 #b030a0 #ff80a0 #fff0e0')]);
  const seed = r.seed();
  const n = 620;
  const lean = r.range(-0.5, 0.5);
  const mood = phases(r, D, ['giro', 'chorros', 'festín', 'temblor'] as const, 16, 34);
  const [cl, sl] = [Math.cos(lean), Math.sin(lean)];
  const food = Array.from({ length: 5 }, () => rock(r, r.range(1.8, 3.4) * s));
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 10, 10);
    const R = size * smooth(t / 9) * (0.6 + 0.4 * smooth((D - t) / 9)) * (1 + (f.kind === 'temblor' ? Math.sin(t * 2.2) * 0.12 * f.k : 0));
    back.glow(spot.x, spot.y, R * 7, hot[1]!, 0.34 * k, 0.75);
    const disc = (near: boolean) => {
      for (let i = 0; i < n; i++) {
        const u = (hash(seed, i) + t * (0.008 + 0.01 * hash(seed, i, 1))) % 1;
        const q = R * (1.35 + (1 - u) ** 1.2 * 3.4);
        const a = hash(seed, i, 2) * 6.28 + t * 2.6 * (R / q) ** 1.5 + u * 5;
        if (Math.sin(a) > 0 !== near) continue;
        const [x, y] = [Math.cos(a) * q, Math.sin(a) * q * squash];
        // Lo que se acerca brilla más: es el efecto que delata el giro.
        const doppler = 0.62 - 0.38 * Math.cos(a);
        const heat = clamp(1.25 - (q / R - 1.35) / 3);
        back.mist(spot.x + x * cl - y * sl, spot.y + x * sl + y * cl, hot[clamp(Math.floor(heat * 3.4), 0, 3)]!, k * doppler * (0.35 + heat * 0.8) * smooth(u * 10));
      }
    };
    if (f.kind === 'chorros') for (const d of [-1, 1]) for (let i = 0; i < 62 * s; i++) {
      const v = 1 - i / (62 * s);
      const wide = 1 + i * 0.09;
      for (let j = -wide; j <= wide; j++) back.mist(spot.x + (-sl * d) * (i + R) + cl * j, spot.y + cl * d * (i + R) + sl * j, hot[v > 0.5 ? 3 : 2]!, f.k * k * v * (0.4 + haze(i * 3 - t * 60, j * 6 + 40) * 0.8));
    }
    disc(false);
    for (let j = -Math.ceil(R); j <= R; j++) for (let i = -Math.ceil(R); i <= R; i++) if (i * i + j * j < R * R) back.put(spot.x + i, spot.y + j, [2, 2, 8], k);
    back.ring(spot.x, spot.y, R + 1, 1, hot[3]!, 0.95 * k);
    back.ring(spot.x, spot.y, R + 3, 1, hot[2]!, 0.5 * k);
    disc(true);
    food.forEach((m, i) => {
      const u = (t / 19 + i / 5) % 1;
      const q = R * 1.1 + (1 - u) ** 0.8 * 84 * s;
      const a = i * 2.2 + 9 * u ** 2.4 + Math.floor(t / 19 + i / 5) * 1.7;
      const x = spot.x + Math.cos(a) * q;
      const y = spot.y + Math.sin(a) * q * 0.7;
      const strength = f.kind === 'festín' ? 1 : 0.55;
      if (u > 0.6) for (let j = 0; j < 16; j++) {
        const b = a - j * 0.05;
        front.mist(spot.x + Math.cos(b) * (q + j), spot.y + Math.sin(b) * (q + j) * 0.7, hot[2]!, (u - 0.6) * 2 * (1 - j / 16) * k);
      }
      front.blit(spinOf(m, t + i), x, y, k * strength * smooth(u * 8) * smooth((1 - u) * 9));
    });
  };
}

/** Onda de energía: frentes que se expanden, se cruzan y hacen vibrar a los planetas. */
export function energyWave(c: Scene): Draw {
  const { r, D, s } = c;
  const first = c.home ?? c.spot;
  const sources = [first];
  const colors = r.shuffle(tones('#7ce0ff #ffc878 #b8a0ff #90ffc0 #ff98b0'));
  const every = r.range(5, 9);
  const seed = r.seed();
  const speed = r.range(20, 30) * s;
  const mood = phases(r, D, ['pulso', 'doble', 'remanso'] as const, 18, 36);
  const reach = Math.hypot(c.w, c.h) * r.range(0.13, 0.19);
  return (t, back, front) => {
    sources.forEach((o, n) => {
      const charge = ((t + n * every * 0.5) % every) / every;
      const k = fade(t, D, 4, 6);
      const color = colors[n]!;
      back.glow(o.x, o.y, (12 + charge * 20) * s, color, (0.2 + charge ** 3 * 0.75) * k);
      for (let i = 0; i < 18; i++) {
        const a = hash(seed, i, n) * 6.28;
        const q = (1 - charge) * 46 * s + 5;
        back.mist(o.x + Math.cos(a + charge) * q, o.y + Math.sin(a + charge) * q, color, charge * k);
      }
      for (let i = Math.floor((t + n * every * 0.5) / every); i >= 0; i--) {
        const age = t + n * every * 0.5 - i * every;
        const f = mood(t - age);
        for (const lag of f.kind === 'doble' ? [0, 0.7, 1.4] : [0]) {
          const q = (age - lag) * speed;
          if (q < 0 || q > reach) continue;
          const v = (1 - q / reach) ** 1.5 * k * (f.kind === 'remanso' ? 0.45 : 1) * (lag ? 0.6 : 1);
          back.ring(o.x, o.y, q, 2, color, 0.72 * v, 0.72);
          back.ring(o.x, o.y, q + 1, 0, WHITE, 0.9 * v, 0.72);
          for (const p of c.planets) {
            const d = Math.abs(Math.hypot(p.x - o.x, (p.y - o.y) / 0.72) - q);
            if (d < 9) front.ring(p.x, p.y, p.r + 3 + d * 0.3, 1, color, (1 - d / 9) * v);
          }
        }
        if (age * speed > reach) break;
      }
    });
  };
}

/** Distorsión del espacio: la trama se hace visible, se hunde y ondula. */
export function distortion(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const color = r.pick(tones('#70c8ff #a890ff #70ffc8 #ffb070'));
  const R = r.range(66, 92) * s;
  const step = 9;
  const n = Math.ceil(R / step);
  const seed = r.seed();
  const mood = phases(r, D, ['hundimiento', 'ondas', 'torsión', 'latido'] as const, 15, 32);
  return (t, back) => {
    const f = mood(t);
    const k = fade(t, D, 9, 10);
    const depth = 0.35 + 0.5 * drift(seed, t / 14);
    const bend = (i: number, j: number) => {
      const [x, y] = [i * step, j * step];
      const q = Math.hypot(x, y);
      const e = Math.max(0, 1 - q / R);
      const a = Math.atan2(y, x) + (f.kind === 'torsión' ? e * e * 2.2 * Math.sin(t * 0.4) * f.k : 0);
      const pull = q * (1 - e * depth * (f.kind === 'latido' ? 1 + 0.5 * Math.sin(t * 1.7) * f.k : 1));
      const rise = f.kind === 'ondas' ? Math.sin(q * 0.16 - t * 1.9) * 7 * e * f.k : 0;
      return { x: spot.x + Math.cos(a) * pull, y: spot.y + Math.sin(a) * pull * 0.66 + e * e * 22 * depth * s + rise, e };
    };
    back.glow(spot.x, spot.y + 14 * depth * s, R * 0.6, color, 0.3 * k * depth, 0.66);
    for (let i = -n; i <= n; i++) {
      for (let j = -n; j <= n; j++) {
        const p = bend(i, j);
        if (!p.e) continue;
        for (const q of [bend(i + 1, j), bend(i, j + 1)]) if (q.e) back.line(p.x, p.y, q.x, q.y, color, k * (0.12 + p.e * 0.62), k * (0.12 + q.e * 0.62));
        if (hash(seed, i + 50, j + 50 + Math.floor(t * 0.7) * 200) > 0.93) back.glow(p.x, p.y, 4, WHITE, k * p.e);
      }
    }
  };
}

/** Supernova: una estrella se enciende, estalla y deja una cáscara que se enfría. */
export function supernova(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const colors = r.pick(NEBULAE);
  const seed = r.seed();
  const boom = clamp(D * 0.2, 12, 45);
  const size = r.range(66, 90) * s;
  const core = r.pick(tones('#a8d8ff #ffe0a0 #ffb8d8'));
  return (t, back, front) => {
    const k = fade(t, D, 3, 16);
    const age = t - boom;
    if (age < 0) {
      const v = (t / boom) ** 2;
      const beat = 0.75 + 0.25 * Math.sin(t * (2 + v * 9));
      back.glow(spot.x, spot.y, (13 + v * 26) * s, core, (0.4 + v * 0.6) * beat * k);
      back.glow(spot.x, spot.y, (4 + v * 8) * s, WHITE, k);
      for (const d of [0, Math.PI / 2]) {
        const l = (12 + v * 40) * s * beat;
        back.line(spot.x - Math.cos(d) * l, spot.y - Math.sin(d) * l, spot.x + Math.cos(d) * l, spot.y + Math.sin(d) * l, WHITE, 0.7 * k);
      }
      return;
    }
    if (age < 3.4) {
      front.glow(spot.x, spot.y, size * 1.7 * (0.5 + age * 0.3), WHITE, 0.95 * (1 - age / 3.4) ** 2);
      front.ring(spot.x, spot.y, age * 58 * s, 2, core, 0.9 * (1 - age / 3.4), 0.8);
    }
    const q = size * (1 - Math.exp(-age / 26)) + 6 * s;
    const cool = clamp(age / (D - boom));
    field(back, seed, spot.x, spot.y, q, q * 0.86, colors, k, t, (f) => {
      for (let j = -f.h, at = 0; j <= f.h; j++) {
        for (let i = -f.w; i <= f.w; i++, at++) {
          const d = Math.hypot(i, j / 0.86) / q;
          if (d > 1) continue;
          const l = Math.hypot(i, j) || 1;
          // Filamentos que se estiran con la cáscara.
          const n = haze((i / l) * 46 + i * 0.32 + (seed % 101), (j / l) * 46 + j * 0.32 + age * 0.35);
          const fine = haze(i * 1.7, j * 1.7 + age * 0.6);
          // Crestas finas: brillan donde el ruido cruza su valor medio.
          const thread = Math.max(0, 1 - Math.abs(haze(i * 0.8 + 40 * n, j * 0.8 - age * 0.3) - 0.5) * 9);
          const rim = 0.66 + n * 0.3;
          const shell = Math.exp(-(((d - rim) / 0.13) ** 2)) * (0.15 + n * 0.95) + (d < rim ? thread * (0.2 + d * 0.45) + 0.07 : 0);
          const v = shell * (0.45 + fine * 1.05) * (1 - cool * 0.35);
          if (v <= 0.07) continue;
          f.alpha[at] = Math.min(1, v);
          f.tone[at] = clamp(Math.floor(v * 5.2 - cool * 0.8), 0, 4);
        }
      }
    });
    const beat = 0.6 + 0.4 * Math.max(0, Math.sin(age * 3.4));
    back.glow(spot.x, spot.y, 9 * s, core, beat * k);
    back.glow(spot.x, spot.y, 3, WHITE, k);
  };
}

/** Púlsar: dos haces que barren el mapa e iluminan lo que tocan. */
export function pulsar(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const color = r.pick(tones('#90d0ff #c8a8ff #a0ffe0 #ffd890'));
  const seed = r.seed();
  const pace = r.range(0.35, 0.7) * r.sign();
  const wobble = r.range(0.6, 1.6);
  const reach = r.range(110, 160) * s;
  const mood = phases(r, D, ['faro', 'ráfaga', 'nube'] as const, 16, 32);
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 7, 8);
    // El ritmo cambia sin saltos: el ángulo es función del tiempo.
    const a = t * pace + Math.sin(t * 0.07) * wobble;
    cloud(back, spot.x, spot.y, 46 * s, 34 * s, [[20, 28, 60], [40, 60, 120], color], k * (f.kind === 'nube' ? 0.5 + 0.35 * f.k : 0.42), t, seed, { cover: 0.42, flow: 2, twist: a * 0.4 });
    for (const d of [0, Math.PI]) {
      for (let i = 4; i < reach; i++) {
        const lag = a + d - (i / reach) * 0.35 * Math.sign(pace);
        const wide = 0.8 + i * 0.045;
        for (let j = -wide; j <= wide; j++) {
          const v = (1 - i / reach) ** 1.2 * (1 - Math.abs(j) / (wide + 0.8));
          back.mist(spot.x + Math.cos(lag) * i - Math.sin(lag) * j, spot.y + (Math.sin(lag) * i + Math.cos(lag) * j) * 0.72, v > 0.62 ? WHITE : color, k * v * (0.75 + 0.25 * Math.sin(i * 0.4 - t * 9)));
        }
      }
      for (const p of c.planets) {
        const b = Math.atan2((p.y - spot.y) / 0.72, p.x - spot.x);
        const off = Math.abs(Math.atan2(Math.sin(b - a - d), Math.cos(b - a - d)));
        const q = Math.hypot(p.x - spot.x, (p.y - spot.y) / 0.72);
        if (off < 0.25 && q < reach * 1.2) front.ring(p.x, p.y, p.r + 1, 1, color, (1 - off / 0.25) * 0.85 * k);
      }
    }
    if (f.kind === 'ráfaga') for (let i = 0; i < 3; i++) back.ring(spot.x, spot.y, ((t * 22 + i * 20) % 60) * s, 1, color, f.k * k * (1 - ((t * 22 + i * 20) % 60) / 60), 0.72);
    front.glow(spot.x, spot.y, 13 * s, color, (0.7 + 0.3 * Math.sin(t * 11)) * k);
    front.glow(spot.x, spot.y, 5 * s, WHITE, k);
  };
}

/** Estrellas binarias: giran una alrededor de la otra y se roban materia. */
export function binary(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const [big, small] = r.pick([['#ff8c40', '#b0dcff'], ['#ffd070', '#ff7070'], ['#ff6c58', '#fff4d8'], ['#9cc0ff', '#ffc890']] as const).map(rgb) as [RGB, RGB];
  const [ra, rb] = [r.range(9, 12) * s, r.range(4, 6) * s];
  const pace = r.range(0.16, 0.28);
  const seed = r.seed();
  const mood = phases(r, D, ['danza', 'trasvase', 'llamaradas'] as const, 16, 34);
  const star = (p: Parameters<Draw>[1], q: Point, z: number, color: RGB, t: number, k: number) => {
    p.glow(q.x, q.y, z * 2.6, color, 0.7 * k);
    for (let j = -Math.ceil(z); j <= z; j++) for (let i = -Math.ceil(z); i <= z; i++) {
      const d = Math.hypot(i, j) / z;
      if (d > 1) continue;
      const n = haze(i * 5 + t * 3, j * 5 - t * 2 + z * 9);
      const v = 0.62 + n * 0.55 - d * d * 0.42;
      p.put(q.x + i, q.y + j, v > 0.8 ? [255, 250, 225] : v > 0.52 ? color : [color[0] * 0.72, color[1] * 0.6, color[2] * 0.6], k);
    }
  };
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 7, 9);
    const gap = (30 + 12 * drift(seed, t / 16)) * s;
    const a = t * pace + Math.sin(t * 0.05);
    const A = { x: spot.x - Math.cos(a) * gap * 0.35, y: spot.y - Math.sin(a) * gap * 0.2 };
    const B = { x: spot.x + Math.cos(a) * gap, y: spot.y + Math.sin(a) * gap * 0.55 };
    const near = Math.sin(a) > 0;
    const flow = f.kind === 'trasvase' ? f.k : 0.25;
    const stream = () => {
      for (let i = 0; i < 170; i++) {
        const u = (hash(seed, i) + t * 0.16) % 1;
        const bow = Math.sin(u * Math.PI) * 11 * s;
        const q = between(A, B, u);
        const spread = (hash(seed, i, 1) - 0.5) * 6 * (1 - u) * s;
        back.mist(q.x + Math.sin(a) * (bow + spread), q.y - Math.cos(a) * (bow + spread) * 0.6, i % 4 ? big : WHITE, flow * k * (0.4 + u * 0.6));
        const w = hash(seed, i, 2) * 6.28 + t * 2.2;
        const z = rb * (1.5 + hash(seed, i, 3) * 1.3);
        back.mist(B.x + Math.cos(w) * z, B.y + Math.sin(w) * z * 0.4, big, flow * k * 0.8);
      }
    };
    if (!near) star(back, B, rb, small, t, k);
    star(back, A, ra, big, t, k);
    stream();
    if (near) star(back, B, rb, small, t, k);
    if (f.kind === 'llamaradas') for (let i = 0; i < 5; i++) {
      const v = hash(seed, i, f.index) * 6.28;
      const tall = ra * (0.5 + drift(seed + i, t / 3)) * f.k;
      for (let j = 0; j < 26; j++) {
        const z = (j / 25 - 0.5) * 0.7;
        front.mist(A.x + Math.cos(v + z) * (ra + Math.cos(z * 4.4) * tall), A.y + Math.sin(v + z) * (ra + Math.cos(z * 4.4) * tall), j % 3 ? big : WHITE, k * f.k);
      }
    }
  };
}

/** Cúmulo de cristales de hielo que refractan la luz al girar. */
export function crystals(c: Scene): Draw {
  const { r, D, spot, s, w } = c;
  const ice = Array.from({ length: 4 }, () => rock(r, r.range(2, 5) * s, r.pick(tones('#a8d8f0 #c0c8f8 #b8f0e0 #e8d8ff'))));
  const seed = r.seed();
  const n = r.int(16, 28);
  const dir = r.sign();
  const rainbow = tones('#ff8080 #ffc060 #fff080 #80f0a0 #70c0ff #b090ff');
  const mood = phases(r, D, ['deriva', 'prisma', 'escarcha'] as const, 16, 34);
  const bits = Array.from({ length: n }, (_, i) => ({ m: ice[i % 4]!, a: r.range(0, 6.28), q: r.range(0.15, 1) * 84 * s, z: r(), w: r.range(0.03, 0.09) * dir, spin: r.range(0.2, 0.9) }));
  return (t, back, front) => {
    const f = mood(t);
    const k = fade(t, D, 9, 10);
    const x = spot.x + dir * (t / D - 0.5) * w * 0.3;
    back.glow(x, spot.y, 74 * s, [150, 200, 240], 0.26 * k, 0.6);
    for (let i = 0; i < 150; i++) {
      const a = hash(seed, i) * 6.28 + t * 0.04 * dir;
      const q = Math.sqrt(hash(seed, i, 1)) * 104 * s;
      back.mist(x + Math.cos(a) * q, spot.y + Math.sin(a) * q * 0.55, WHITE, k * (0.2 + (f.kind === 'escarcha' ? 0.7 * f.k : 0.25)) * Math.max(0, Math.sin(t * 2 + i * 1.9)));
    }
    bits.forEach((b, i) => {
      const a = b.a + t * b.w;
      const at = { x: x + Math.cos(a) * b.q, y: spot.y + Math.sin(a) * b.q * 0.55 };
      const p = b.z > 0.6 ? front : back;
      p.blit(spinOf(b.m, t * b.spin + b.a, i % 3), at.x, at.y, k, 0.8 + b.z * 0.4);
      const shine = smooth(Math.sin(t * b.spin + b.a * 3) * 9 - 7.6) * k;
      if (shine > 0.05) {
        p.glow(at.x, at.y, 10 * s, WHITE, shine);
        p.line(at.x - 11 * shine * s, at.y, at.x + 11 * shine * s, at.y, WHITE, 0.8 * shine);
        if (f.kind === 'prisma') rainbow.forEach((color, j) => p.line(at.x, at.y, at.x + 46 * s, at.y + (12 + j * 3) * s, color, 0.75 * shine * f.k, 0));
      }
    });
  };
}

/** Impactos de meteoritos sobre un escudo invisible que protege un planeta. */
export function bombardment(c: Scene): Draw {
  const { r, D, s } = c;
  const planet = c.home ?? r.pick(c.planets) ?? { ...c.spot, id: '', r: 19 * s };
  const seed = r.seed();
  const every = r.range(1.6, 2.8);
  const color = r.pick(tones('#70d8ff #90ffb8 #d0a0ff'));
  const stones = Array.from({ length: 3 }, () => rock(r, r.range(1.8, 3) * s));
  const side = r.range(0, 6.28);
  const R = planet.r + 11 * s;
  const mood = phases(r, D, ['goteo', 'salva', 'pausa'] as const, 12, 28);
  return (t, back, front) => {
    for (let k = Math.max(1, Math.floor((t - 6) / every)); k <= (t + 5) / every; k++) {
      const hit = k * every;
      if (hash(seed, k) > { goteo: 0.5, salva: 1, pausa: 0.12 }[mood(hit).kind] || hit > D - 5 || hit < 5) continue;
      const a = side + (hash(seed, k, 1) - 0.5) * 2.2;
      const p = { x: planet.x + Math.cos(a) * R, y: planet.y + Math.sin(a) * R };
      const age = t - hit;
      if (age < 0) {
        if (age < -4.5) continue;
        const slant = a + (hash(seed, k, 2) - 0.5) * 0.6;
        const [x, y] = [p.x - Math.cos(slant) * age * 26 * s, p.y - Math.sin(slant) * age * 26 * s];
        for (let j = 0; j < 20; j++) front.mist(x + Math.cos(slant) * j, y + Math.sin(slant) * j, j < 6 ? [255, 230, 170] : [240, 130, 60], (1 - j / 20) * smooth((age + 4.5) * 2));
        front.blit(spinOf(stones[k % 3]!, t * 2 + k), x, y, smooth((age + 4.5) * 2));
        continue;
      }
      blast(front, p.x, p.y, age * 1.3, seed + k, 5.5 * s);
      // El escudo se enciende desde el punto de impacto.
      const wave = age * 1.5;
      for (let i = 0; i < 180 && age < 2.6; i++) {
        const b = (i / 180) * 6.28;
        const d = Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
        const v = Math.exp(-(((d - wave) / 0.35) ** 2)) + Math.exp(-d * 2.4 - age * 2);
        for (let j = 0; j < 3; j++) front.mist(planet.x + Math.cos(b) * (R - j), planet.y + Math.sin(b) * (R - j), j ? color : WHITE, v * (1 - age / 2.6) * (1 - j * 0.28));
      }
    }
    back.ring(planet.x, planet.y, R, 1, color, 0.2 * fade(t, D), 1);
  };
}

/** Mareas de plasma: ríos de luz que serpentean entre los planetas. */
export function plasma(c: Scene): Draw {
  const { r, D, h, s } = c;
  // Ocupa un tramo del mapa, con las puntas esfumadas.
  const w = c.w * r.range(0.34, 0.44);
  const west = clamp(c.spot.x - w / 2, 4, c.w - w - 4);
  const ends = (x: number) => smooth(x / (w * 0.3)) * smooth((w - x) / (w * 0.3));
  const seed = r.seed();
  const colors = r.shuffle(tones('#60b8ff #ff80c0 #80ffc0 #ffc060 #b080ff'));
  const n = r.int(3, 6);
  const base = clamp(c.spot.y, h * 0.3, h * 0.7);
  const slope = r.range(-0.3, 0.3);
  const mood = phases(r, D, ['corriente', 'trenza', 'crecida'] as const, 16, 34);
  return (t, back) => {
    const f = mood(t);
    const front = smooth(t / 14) * (w + 40);
    const tail = smooth((t - D + 14) / 14) * (w + 40);
    for (let b = 0; b < n; b++) {
      const color = colors[b % 5]!;
      const wide = (2.6 + 2 * drift(seed + b, t / 9) + (f.kind === 'crecida' ? 3 * f.k : 0)) * s;
      for (let x = Math.max(0, tail - 20); x < Math.min(w, front); x++) {
        const k = smooth((front - x) / 40) * smooth((x - tail + 20) / 40 + (tail ? 0 : 1)) * ends(x);
        const braid = f.kind === 'trenza' ? Math.sin(x * 0.05 + t * 0.5 + (b / n) * 6.28) * 16 * s * f.k : 0;
        const y = base + (x - w / 2) * slope + Math.sin(x * 0.021 + t * 0.16 + b * 1.1) * 20 * s + Math.sin(x * 0.047 - t * 0.21 + b * 2.3) * 8 * s + (b - n / 2) * 8 * s + braid;
        const lit = 0.3 + haze(x * 1.6 - t * 24, b * 23 + 5) * 0.8;
        for (let j = -Math.ceil(wide); j <= wide; j++) {
          const v = 1 - Math.abs(j) / (wide + 0.5);
          back.mist(west + x, y + j, v > 0.75 && lit > 0.75 ? WHITE : color, k * lit * v * 0.85);
        }
      }
      for (let i = 0; i < 9; i++) {
        const x = (hash(seed, i, b) * w + t * 26) % w;
        if (x < tail || x > front - 20) continue;
        back.glow(west + x, base + (x - w / 2) * slope + Math.sin(x * 0.021 + t * 0.16 + b * 1.1) * 20 * s + Math.sin(x * 0.047 - t * 0.21 + b * 2.3) * 8 * s + (b - n / 2) * 8 * s, 5 * s, WHITE, 0.6 * ends(x) * fade(t, D, 14, 14));
      }
    }
  };
}
