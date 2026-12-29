import { beam, bolt, cone, jump, WHITE } from '../effects';
import { LIGHTS, ship, spriteOf, TILT, type Model } from '../models';
import { between, edge, fade, fly, heading, orbit, phases, route, squad, weave, type Draw, type Motion, type Point, type Scene } from '../motion';
import { clamp, drift, hash, smooth } from '../random';

/** Los hitos salen de su planeta; el resto entra desde el borde. */
const entry = (c: Scene) => (c.home ? { x: c.home.x, y: c.home.y } : edge(c));
const nearest = (c: Scene, p: Point) => c.planets.reduce<Point | null>((best, q) => (!best || Math.hypot(q.x - p.x, q.y - p.y) < Math.hypot(best.x - p.x, best.y - p.y) ? q : best), null);
const fleet = (c: Scene, kind: Parameters<typeof ship>[0], n: number): Model[] => {
  const seed = c.r.seed();
  // Misma serie, pocos planos: una flota se reconoce y comparte imágenes.
  const plans = Array.from({ length: Math.min(3, n) }, () => ship(kind, c.r, c.s));
  return Array.from({ length: n }, (_, i) => plans[Math.floor(hash(seed, i) * plans.length)]!);
};

/** Recorre, se detiene y barre la zona con su sensor. */
export function explorer(c: Scene): Draw {
  const { r } = c;
  const model = ship('scout', r, c.s * r.range(0.95, 1.3));
  const trip = route(c, { from: entry(c), stops: r.range(0.5, 0.9), speed: r.range(6, 11) });
  const light = r.pick(LIGHTS);
  const wake = r.range(1.6, 4);
  const sweep = r.range(0.5, 1.1) * r.sign();
  const reach = r.range(26, 46) * c.s;
  const near = r.chance(0.4);
  return (t, back, front) => {
    const p = near ? front : back;
    const at = trip.at(t);
    const rest = trip.resting(t);
    const a = at.a + Math.sin(t * sweep) * 1.5;
    cone(back, at.x, at.y, a, 0.22, reach, light, 0.5 * rest);
    if (rest > 0.5) back.ring(at.x, at.y, ((t * 9) % reach) + 4, 0, light, 0.5 * (1 - ((t * 9) % reach) / reach), TILT);
    fly(p, model, trip.at, t, { light, wake });
  };
}

/** Dos naves que se trenzan, se separan y vuelven a encontrarse. */
export function pair(c: Scene): Draw {
  const { r, D } = c;
  const trip = route(c, { from: entry(c), speed: r.range(6, 10), stops: 0.2 });
  const kinds = r.pick([['scout', 'scout'], ['fighter', 'fighter'], ['scout', 'racer'], ['research', 'fighter']] as const);
  const models = kinds.map((k) => ship(k, r, c.s));
  const lights = [r.pick(LIGHTS), r.pick(LIGHTS)];
  const mood = phases(r, D, ['trenza', 'paralelo', 'lejos', 'espejo'] as const);
  const pace = r.range(0.35, 0.6);
  const gap = r.range(9, 15) * c.s;
  const motions = [1, -1].map((side) =>
    heading((t) => {
      const m = mood(t);
      const p = trip.at(t);
      const wave = Math.sin(t * pace);
      const wide = { trenza: wave, paralelo: 1, lejos: 1 + 1.9 * m.k, espejo: Math.abs(wave) * 1.6 + 0.4 }[m.kind];
      const off = side * gap * (0.9 + (wide - 0.9) * m.k);
      const along = m.kind === 'trenza' ? Math.cos(t * pace) * side * gap * 0.5 * m.k : 0;
      return { x: p.x - Math.sin(p.a) * off + Math.cos(p.a) * along, y: p.y + (Math.cos(p.a) * off + Math.sin(p.a) * along) * TILT };
    }),
  );
  return (t, back, front) => {
    const m = mood(t);
    const over = Math.cos(t * pace) > 0;
    motions.forEach((motion, i) => fly((i === 0) === over ? front : back, models[i]!, motion, t, { light: lights[i]!, beat: i * 0.5, shade: (i === 0) === over ? 1 : 0.82 }));
    if (m.kind === 'espejo') beam(back, motions[0]!(t), motions[1]!(t), t, lights[0]!, m.k * 0.8);
  };
}

/** Escuadrilla: maniobra, se divide en dos y se reagrupa. */
export function squadron(c: Scene): Draw {
  const { r, D } = c;
  const n = r.int(3, 5);
  const lead = route(c, { from: entry(c), speed: r.range(7, 11), stops: 0.25 });
  const models = fleet(c, r.pick(['scout', 'fighter', 'racer'] as const), n);
  const light = r.pick(LIGHTS);
  const base = squad(c, lead.at, n, r.range(12, 17) * c.s);
  const mood = phases(r, D, ['juntas', 'división', 'señales', 'ola'] as const);
  const far = r.range(34, 60) * c.s;
  const motions = base.map((m, i) =>
    heading((t) => {
      const p = m(t);
      const f = mood(t);
      const off = f.kind === 'división' ? (i % 2 ? 1 : -1) * far * smooth(Math.sin(f.u * Math.PI) * 1.4) : f.kind === 'ola' ? Math.sin(t * 0.8 - i * 0.7) * 9 * f.k : 0;
      return { x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off * TILT };
    }),
  );
  return (t, back, front) => {
    const f = mood(t);
    motions.forEach((m, i) => {
      const at = fly(i % 3 === 0 ? front : back, models[i]!, m, t, { light, beat: i * 0.13 });
      if (f.kind === 'señales') back.glow(at.x, at.y, 9, i % 2 ? WHITE : light, f.k * smooth(Math.sin(t * 2.4 - i * 0.8) * 3 - 1.4));
    });
  };
}

/** Cargueros en fila con escoltas que patrullan los costados. */
export function convoy(c: Scene): Draw {
  const { r, D } = c;
  const n = r.int(2, 4);
  const speed = 5.5;
  const lead = route(c, { from: entry(c), speed, stops: 0.15, tail: n * 40 * c.s + 30 });
  const haulers = fleet(c, 'cargo', n);
  const gap = r.range(36, 44) * c.s;
  const escorts = fleet(c, 'fighter', r.int(1, 2));
  const lights = [r.pick(LIGHTS), r.pick(LIGHTS)];
  const alarm = phases(r, D, ['marcha', 'alerta', 'marcha '] as const, 25, 60);
  const spots = escorts.map((_, i) => [r.range(0, 6.28), r.range(0.25, 0.4), i] as const);
  return (t, back, front) => {
    const f = alarm(t);
    const alert = f.kind === 'alerta' ? f.k : 0;
    haulers.forEach((m, i) => fly(back, m, (q) => {
      const p = lead.at(q - (i * gap) / speed);
      return { ...p, x: p.x - Math.sin(p.a) * Math.sin(i * 2.4) * 5, y: p.y + Math.cos(p.a) * Math.sin(i * 2.4) * 4 };
    }, t, { light: lights[0]!, wake: 1.8, beat: i * 0.2 }));
    spots.forEach(([phase, pace, i]) => {
      const ring = orbit((q) => lead.at(q - (gap * n) / speed / 2.4), gap * n * (0.42 + alert * 0.12), pace * (1 + (i % 2) * 0.3), phase, 0.45);
      const p = ring(t).front ? front : back;
      const at = fly(p, escorts[i]!, heading(ring), t, { light: lights[1]!, beat: i * 0.4 });
      if (alert) cone(back, at.x, at.y, t * 1.4 + phase, 0.16, 30 * c.s, lights[1]!, 0.5 * alert);
    });
  };
}

/** Carguero que se detiene junto a los planetas y transborda con lanzaderas. */
export function freighter(c: Scene): Draw {
  const { r } = c;
  const model = ship('cargo', r, c.s * r.range(1.35, 1.8));
  const ports = r.shuffle(c.planets).slice(0, r.int(1, 3)).map((p) => ({ x: p.x + r.sign() * (p.r + r.range(14, 24)), y: p.y + r.range(-20, 8) * c.s }));
  const trip = route(c, { from: entry(c), via: ports.length ? ports : [c.spot], stops: 1, speed: 6 });
  const light = r.pick(LIGHTS);
  const pods = Array.from({ length: r.int(2, 4) }, () => [ship('capsule', r, c.s * 1.1), r.range(7, 11), r.range(0, 1)] as const);
  return (t, back, front) => {
    const rest = trip.resting(t);
    const at = fly(back, model, trip.at, t, { light, wake: 2.6 });
    const port = nearest(c, at);
    if (!port || rest < 0.05) return;
    for (const [pod, span, phase] of pods) {
      const path = (q: number) => {
        const u = (((q / span + phase) % 1) + 1) % 1;
        const k = smooth(u < 0.5 ? u * 2 : 2 - u * 2);
        const p = between(at, port, k);
        return { x: p.x, y: p.y - Math.sin(k * Math.PI) * (u < 0.5 ? 13 : -9) };
      };
      fly(front, pod, heading(path), t, { light, wake: 1.1, a: rest, beat: phase });
    }
  };
}

/** Nave científica: elige un objetivo, lo rodea y lo mide con una retícula de luz. */
export function research(c: Scene): Draw {
  const { r } = c;
  const model = ship('research', r, c.s * r.range(1, 1.35));
  const targets = r.shuffle(c.planets).slice(0, r.int(2, 4));
  const reach = c.planets[0]?.r ?? 14;
  const via = targets.map((p) => ({ x: p.x + r.sign() * (p.r + r.range(11, 20)), y: p.y - r.range(8, 26) * c.s }));
  const trip = route(c, { from: entry(c), via: via.length ? via : [c.spot], stops: 1 });
  const light = r.pick(LIGHTS);
  const drones = Array.from({ length: r.int(1, 3) }, (_, i) => [ship('drone', r, c.s * 1.1), r.range(0.4, 0.8), i * 2.1] as const);
  return (t, back, front) => {
    const rest = trip.resting(t);
    const at = trip.at(t);
    const goal = nearest(c, at);
    if (goal && rest > 0.03) {
      const size = reach + 2;
      const y = goal.y + Math.sin(t * 0.7) * size;
      const half = Math.sqrt(Math.max(0, size * size - (y - goal.y) ** 2));
      front.line(goal.x - half, y, goal.x + half, y, light, 0.75 * rest);
      front.line(at.x, at.y, goal.x - half, y, light, 0.05, 0.3 * rest);
      front.line(at.x, at.y, goal.x + half, y, light, 0.05, 0.3 * rest);
      const m = goal.x + Math.sin(t * 0.43) * size;
      const tall = Math.sqrt(Math.max(0, size * size - (m - goal.x) ** 2));
      front.line(m, goal.y - tall, m, goal.y + tall, light, 0.35 * rest);
      for (const [d, pace, phase] of drones) {
        const ring = orbit(() => goal, reach + 10, pace, phase, 0.45);
        fly(ring(t).front ? front : back, d, heading(ring), t, { light, wake: 1.4, a: rest, beat: phase });
      }
    }
    fly(front, model, trip.at, t, { light, wake: 2.4 });
  };
}

/** Patrulla que va de planeta en planeta y a veces sale disparada hacia una alarma. */
export function patrol(c: Scene): Draw {
  const { r, D } = c;
  const stops = r.shuffle(c.planets).map((p) => ({ x: p.x + r.range(-34, 34) * c.s, y: p.y - r.range(26, 36) * c.s }));
  const trip = route(c, { from: entry(c), via: stops.length ? stops.slice(0, Math.max(2, Math.ceil(D / 50))) : [c.spot], stops: 0.5 });
  const n = r.int(2, 3);
  const models = fleet(c, 'fighter', n);
  const base = squad(c, trip.at, n, 15 * c.s, ['cuña', 'línea']);
  const mood = phases(r, D, ['ronda', 'alarma', 'inspección'] as const, 18, 40);
  const [red, blue] = [LIGHTS[3]!, LIGHTS[0]!];
  return (t, back, front) => {
    const f = mood(t);
    base.forEach((m, i) => {
      const at = fly(front, models[i]!, m, t, { light: blue, wake: f.kind === 'alarma' ? 3.4 : 2, beat: i * 0.3 });
      if (f.kind === 'alarma') front.glow(at.x, at.y - 2, 10 * c.s, (Math.floor(t * 4) + i) % 2 ? red : blue, 0.75 * f.k);
      if (f.kind === 'inspección') cone(back, at.x, at.y, at.a + Math.sin(t * 0.9 + i * 2) * 1.1, 0.13, 52 * c.s, WHITE, 0.55 * f.k);
    });
  };
}

/** Enjambre de naves chicas que dibuja figuras cambiantes, como un cardumen. */
export function swarm(c: Scene): Draw {
  const { r, D } = c;
  const n = r.int(8, 13);
  const models = fleet(c, r.pick(['drone', 'capsule', 'fighter'] as const), n);
  const trip = route(c, { from: entry(c), speed: r.range(5, 8), tail: 60 * c.s });
  const light = r.pick(LIGHTS);
  const mood = phases(r, D, ['esfera', 'río', 'anillo', 'hélice', 'dispersión'] as const, 14, 30);
  const size = r.range(24, 38) * c.s;
  const bits = models.map((_, i) => ({ u: i / n, a: r.range(0, 6.28), q: r.range(0.3, 1), w: r.range(0.35, 0.65) }));
  const shape = (kind: string, b: (typeof bits)[number], t: number): Point => {
    const g = t * b.w + b.a;
    if (kind === 'río') return { x: (b.u - 0.5) * size * 4 + Math.sin(g) * 4, y: Math.sin(b.u * 9 - t * 0.9) * size * 0.35 + Math.cos(g) * 3 };
    if (kind === 'anillo') return { x: Math.cos(t * 0.45 + b.u * 6.28) * size * 1.3, y: Math.sin(t * 0.45 + b.u * 6.28) * size * 0.6 };
    if (kind === 'hélice') return { x: (b.u - 0.5) * size * 3, y: Math.sin(b.u * 12 + t * 1.1 + (b.a > 3.14 ? Math.PI : 0)) * size * 0.45 };
    const k = kind === 'dispersión' ? 2.4 : 1;
    return { x: Math.cos(g) * size * b.q * k, y: Math.sin(g * 1.3) * size * b.q * 0.65 * k };
  };
  const motions = bits.map((b) =>
    heading((t) => {
      const f = mood(t);
      const p = trip.at(t);
      const home = shape('esfera', b, t);
      const q = between(home, shape(f.kind, b, t), smooth(f.t / 6) * smooth((1 - f.u) * 5));
      return { x: p.x + q.x, y: p.y + q.y };
    }),
  );
  return (t, back, front) => motions.forEach((m, i) => fly(i % 2 ? front : back, models[i]!, m, t, { light, wake: 1, beat: i * 0.09, shade: i % 2 ? 1 : 0.75 }));
}

/** Nave nodriza: llega con un salto, despliega sus cazas, los recoge y se va. */
export function mothership(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const model = ship('mother', r, s * r.range(0.95, 1.2));
  const light = r.pick(LIGHTS);
  const a0 = r.range(-0.4, 0.4) + (r.chance(0.5) ? Math.PI : 0);
  const pace = r.range(0.25, 0.5);
  const body: Motion = (t) => ({ x: spot.x + Math.cos(a0) * (t - D / 2) * pace * Math.min(1, 200 / D), y: spot.y + Math.sin(t * 0.09) * 4, a: a0 + Math.sin(t * 0.021) * 0.35 });
  const kids = fleet(c, 'fighter', r.int(3, 5)).map((m, i, all) => {
    const [out, home] = [9 + i * 1.8, D - 16 - (all.length - i) * 1.4];
    const free = weave(r, body, r.range(60, 120) * s, r.range(34, 62) * s, r.range(0.8, 1.2));
    const ring = orbit(body, (52 + (i % 3) * 13) * s, 0.4 + (i % 3) * 0.08, (i / all.length) * 6.28, 0.5);
    return { m, out, home, move: (mode: number) => heading((t) => between(body(t), between(free(t), ring(t), mode), smooth((t - out) / 7) * smooth((home - t) / 7))) };
  });
  const mood = phases(r, D, ['guardia', 'exploración', 'maniobras'] as const, 20, 45);
  const cargo = Array.from({ length: 2 }, () => [ship('capsule', r, s * 1.2), r.pick(c.planets) ?? null, r.range(0, 30)] as const);
  return (t, back, front) => {
    const at = body(t);
    const come = smooth((t - 1) / 1.5);
    const go = smooth((D - 1.5 - t) / 1.2);
    jump(front, at.x, at.y, at.a, t / 2.6, light, 34 * s);
    jump(front, at.x, at.y, at.a, (t - D + 3) / 2.8, light, 34 * s);
    const f = mood(t);
    const mode = f.kind === 'guardia' ? f.k : 0;
    const ships = kids.map((k) => ({ ...k, motion: k.move(mode) }));
    const draw = (p: typeof back, near: boolean) => ships.forEach((k, i) => {
      if (t < k.out || t > k.home || k.motion(t).y > at.y !== near) return;
      fly(p, k.m, k.motion, t, { light, beat: i * 0.17, wake: f.kind === 'maniobras' ? 3 : 1.8 });
    });
    draw(back, false);
    back.glow(at.x, at.y, 62 * s, light, 0.16 * come * go, 0.5);
    fly(back, model, body, t, { light, a: Math.min(come, go), wake: 0.5 });
    for (const [pod, goal, delay] of cargo) {
      if (!goal || t < 25 + delay || t > D - 20) continue;
      const u = ((t - 25 - delay) % 34) / 17;
      if (u < 2) fly(front, pod, heading((q) => between(body(q), goal, smooth(1 - Math.abs(1 - ((q - 25 - delay) % 34) / 17)))), t, { light, wake: 1.4 });
    }
    draw(front, true);
  };
}

/** Arca generacional: enorme, lejana y lenta. Cruza todo el mapa por detrás de los planetas. */
export function ark(c: Scene): Draw {
  const { r, D, w, h, s } = c;
  const model = ship('ark', r, s * r.range(0.95, 1.25));
  const side = r.sign();
  const reach = w / 2 + model.radius + 6;
  const slope = r.range(-0.16, 0.16);
  const y0 = clamp(c.spot.y, h * 0.25, h * 0.75);
  const a = Math.atan2(slope, side);
  const body: Motion = (t) => ({ x: w / 2 + side * reach * (t / (D / 2) - 1), y: y0 + (t / D - 0.5) * slope * w + Math.sin(t * 0.05) * 3, a });
  const light = r.pick(LIGHTS);
  const guides = fleet(c, 'tug', r.int(1, 3)).map((m, i) => ({ m, ring: orbit(body, model.radius * r.range(0.5, 1), r.range(0.12, 0.24), i * 1.9, 0.35) }));
  const mood = phases(r, D, ['viaje', 'faros', 'mantenimiento'] as const, 20, 50);
  return (t, back) => {
    const at = body(t);
    const f = mood(t);
    const far = guides.map((g, i) => ({ ...g, i, front: g.ring(t).front }));
    for (const g of far) if (!g.front) fly(back, g.m, heading(g.ring), t, { light, shade: 0.7, beat: g.i });
    fly(back, model, body, t, { light, wake: 3.5, shade: 0.88 });
    if (f.kind === 'faros') for (const k of [0, 1]) cone(back, at.x + Math.cos(a) * model.radius * 0.8, at.y, a + Math.sin(t * 0.5 + k * 3) * 0.7, 0.09, 90 * s, WHITE, 0.6 * f.k);
    for (const g of far) {
      if (!g.front) continue;
      const q = fly(back, g.m, heading(g.ring), t, { light, beat: g.i });
      if (f.kind === 'mantenimiento' && hash(g.i, Math.floor(t * 9)) > 0.5) back.glow(q.x, q.y + 5, 5, WHITE, 0.9 * f.k);
    }
  };
}

/** Velero solar: sin motores, orienta la vela y reluce cuando enfrenta la luz. */
export function sailer(c: Scene): Draw {
  const { r, D } = c;
  const n = r.pick([1, 1, 2, 3]);
  const lead = route(c, { from: entry(c), speed: r.range(4, 6) });
  const boats = Array.from({ length: n }, () => ship('sail', r, c.s * r.range(1, 1.35)));
  const motions = squad(c, lead.at, n, 32 * c.s, ['cuña', 'columna', 'abierta']);
  const seeds = boats.map(() => r.seed());
  const wind = r.seed();
  return (t, back, front) => {
    const gust = drift(wind, t / 13);
    for (let i = 0; i < 30; i++) {
      // Viento solar: motas que nacen en el centro de la galaxia.
      const u = (t * (0.03 + gust * 0.03) + hash(wind, i)) % 1;
      const a = hash(wind, i, 1) * 6.28;
      back.mist(c.w / 2 + Math.cos(a) * u * c.w * 0.5, c.h * 0.47 + Math.sin(a) * u * c.h * 0.5, [255, 226, 160], Math.sin(u * Math.PI) * 0.5 * fade(t, D));
    }
    boats.forEach((m, i) => {
      const at = motions[i]!(t);
      const lean = (drift(seeds[i]!, t / 11) - 0.5) * 1.6;
      const shine = smooth(1 - Math.abs(lean + 0.25) * 3);
      const p = i % 2 ? back : front;
      p.glow(at.x, at.y, 22 * c.s, [255, 236, 180], shine * 0.55);
      p.blit(spriteOf(m, at.a + lean * 0.5, lean * 0.6), at.x, at.y);
      if (shine > 0.6) p.line(at.x - 14 * shine, at.y - 6, at.x + 14 * shine, at.y - 6, WHITE, 0.7 * shine);
    });
  };
}

/** Carrera por un circuito de puertas, con cambios de puntero y vuelta final. */
export function race(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const n = r.int(3, 4);
  const [rx, ry] = [Math.min(c.w * 0.36, r.range(95, 130) * s), Math.min(c.h * 0.34, r.range(52, 74) * s)];
  const at = { x: clamp(spot.x, rx + 14, Math.max(rx + 14, c.w - rx - 14)), y: clamp(spot.y, ry + 14, Math.max(ry + 14, c.h - ry - 14)) };
  const [k, bend] = [r.int(2, 3), r.range(0.12, 0.26)];
  const track = (u: number): Point => ({ x: at.x + Math.cos(u) * rx * (1 + bend * Math.sin(u * k)), y: at.y + Math.sin(u) * ry * (1 + bend * Math.cos(u * k)) });
  const count = r.int(4, 6);
  const gates = Array.from({ length: count }, (_, i) => (i / count) * 6.28);
  const pace = r.range(0.15, 0.21);
  const crew = Array.from({ length: n }, (_, i) => ({ m: ship('racer', r, s), seed: r.seed(), lane: (i - (n - 1) / 2) * 3.4, light: LIGHTS[i % LIGHTS.length]! }));
  const start = 8;
  return (t, back, front) => {
    const k0 = fade(t, D);
    gates.forEach((g, i) => {
      const [q, z] = [track(g), track(g + 0.02)];
      const a = Math.atan2(z.y - q.y, z.x - q.x);
      const hot = crew.some((b) => Math.abs((((lap(b, t) - g) % 6.28) + 9.42) % 6.28 - 3.14) < 0.12);
      for (let j = 0; j < 40; j++) {
        const v = (j / 40) * 6.28;
        const [side, up] = [Math.cos(v) * 14 * s, Math.sin(v) * 11 * s];
        (Math.cos(v) > 0 ? front : back).mist(q.x - Math.sin(a) * side, q.y + Math.cos(a) * side * TILT - up, hot ? WHITE : LIGHTS[i % 2 ? 0 : 1]!, k0 * (hot ? 1 : 0.7));
      }
    });
    crew.forEach((b, i) => fly(i % 2 ? front : back, b.m, heading((q) => {
      const u = lap(b, q);
      const [p, z] = [track(u), track(u + 0.03)];
      const a = Math.atan2(z.y - p.y, z.x - p.x);
      return { x: p.x - Math.sin(a) * b.lane, y: p.y + Math.cos(a) * b.lane * TILT };
    }), t, { light: b.light, wake: 2.6, a: k0, beat: i * 0.2 }));
  };
  function lap(b: { seed: number }, t: number) {
    const go = Math.max(0, t - start);
    // Cada piloto tiene su ritmo, y varía: hay adelantamientos.
    return go * pace * smooth(go / 6) + (drift(b.seed, t / 17) - 0.5) * 1.1 * smooth(go / 20) - hash(b.seed) * 0.25;
  }
}

/** Remolcadores en faena: arman una estación por partes, con chispas de soldadura. */
export function shipyard(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const result = ship(r.pick(['cruiser', 'mother', 'research'] as const), r, s * 0.9);
  const a = r.range(-0.4, 0.4);
  const crew = fleet(c, 'tug', r.int(2, 3)).map((m, i) => ({ m, ring: weave(r, () => spot, result.radius * 1.5, result.radius * 0.8, r.range(0.7, 1.1)), i }));
  const light = r.pick(LIGHTS);
  const sprite = spriteOf(result, a);
  const leave = D - 22;
  const exit = edge(c, Math.cos(a) > 0 ? 1 : 0, result.radius + 10);
  const hull: Motion = (t) => ({ ...between(spot, exit, smooth((t - leave) / 22) ** 1.4), a: Math.atan2(exit.y - spot.y, exit.x - spot.x) * smooth((t - leave) / 8) + a * (1 - smooth((t - leave) / 8)) });
  return (t, back, front) => {
    const built = smooth(t / (D * 0.72));
    const k = fade(t, leave + 8, 5, 8);
    // Andamio y casco que se completa de popa a proa.
    if (t < leave) {
      const half = result.radius;
      for (const v of [-1, 0, 1]) back.line(spot.x - half, spot.y + v * half * 0.42, spot.x + half, spot.y + v * half * 0.42, light, 0.35 * k);
      for (let i = -3; i <= 3; i++) back.line(spot.x + (i / 3) * half, spot.y - half * 0.42, spot.x + (i / 3) * half, spot.y + half * 0.42, light, 0.22 * k);
      back.blit(sprite, spot.x, spot.y, Math.min(k, 0.06 + built * 0.96));
      const y = spot.y - half * 0.42 + ((t * 7) % (half * 0.84));
      back.line(spot.x - half, y, spot.x + half, y, light, 0.6 * k * (1 - built * 0.5));
    } else fly(back, result, hull, t, { light, wake: 3 });
    for (const b of crew) {
      const at = fly(b.i % 2 ? front : back, b.m, heading(b.ring), t, { light, wake: 1.2, a: k, beat: b.i * 0.3 });
      const job = Math.floor(t / 5 + b.i * 0.4);
      const mark = { x: spot.x + (hash(job, b.i) - 0.5) * result.radius * 1.3, y: spot.y + (hash(job, b.i, 1) - 0.5) * result.radius * 0.5 };
      if (hash(job, b.i, 2) > 0.35 && t < leave - 4) {
        front.line(at.x, at.y, mark.x, mark.y, light, 0.3 * k);
        if (hash(Math.floor(t * 12), b.i) > 0.35) front.glow(mark.x, mark.y, 6, WHITE, k);
        for (let i = 0; i < 5; i++) {
          const u = (t * 1.6 + hash(b.i, i)) % 1;
          front.mist(mark.x + (hash(job, i, 3) - 0.5) * 18 * u, mark.y + u * u * 12, [255, 200, 90], (1 - u) * k);
        }
      }
    }
  };
}

/** Salva de honor: naves grandes en línea que disparan bengalas de colores. */
export function parade(c: Scene): Draw {
  const { r, D, s } = c;
  const n = r.int(3, 4);
  const lead = route(c, { from: entry(c), speed: 5, stops: 0.6, tail: n * 34 * s });
  const models = fleet(c, 'cruiser', n);
  const motions = squad(c, lead.at, n, 34 * s, ['columna', 'cuña']);
  const seed = r.seed();
  const every = r.range(2.2, 3.6);
  const light = r.pick(LIGHTS);
  return (t, back, front) => {
    motions.forEach((m, i) => fly(back, models[i]!, m, t, { light, wake: 2.6, beat: i * 0.2 }));
    for (let k = Math.floor(t / every) - 2; k <= t / every; k++) {
      const from = motions[Math.floor(hash(seed, k) * n)]!(k * every);
      const age = t - k * every;
      if (k < 2 || k * every > D - 10) continue;
      const to = { x: from.x + (hash(seed, k, 1) - 0.5) * 60 * s, y: from.y - (24 + 26 * hash(seed, k, 2)) * s };
      const color = LIGHTS[Math.floor(hash(seed, k, 3) * LIGHTS.length)]!;
      bolt(front, from, to, age / 1.2, color, 14);
      const u = (age - 1.2) / 4;
      if (u <= 0 || u >= 1) continue;
      front.glow(to.x, to.y, 16 * s, color, (1 - u) ** 4);
      for (let i = 0; i < 34; i++) {
        const [a, v] = [(i / 34) * 6.28, (10 + 16 * hash(seed, k, i + 9)) * s];
        const d = 1 - Math.exp(-u * 4);
        front.mist(to.x + Math.cos(a) * v * d, to.y + Math.sin(a) * v * d * 0.8 + u * u * 12, i % 4 ? color : WHITE, 1 - u);
      }
    }
  };
}
