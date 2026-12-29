import { beam, blast, bolt, cone, haze, jump, WHITE } from '../effects';
import { gate, LIGHTS, ship, spinOf, TILT, type Model, type ShipClass } from '../models';
import { between, edge, fade, fly, heading, orbit, phases, route, squad, weave, type Draw, type Motion, type Point, type Scene } from '../motion';
import { clamp, drift, hash, mix, smooth } from '../random';

const series = (c: Scene, kind: ShipClass, n: number, scale = 1): Model[] => {
  const plan = ship(kind, c.r, c.s * scale);
  return Array.from({ length: n }, () => plan);
};
const facing = (c: Scene): [Point, Point] => {
  const left = { x: -30, y: c.r.range(0.2, 0.8) * c.h };
  const right = { x: c.w + 30, y: c.r.range(0.2, 0.8) * c.h };
  return c.r.chance(0.5) ? [left, right] : [right, left];
};

/** Dos bandos que se acercan, combaten y resuelven: gana uno, se retiran o empatan. */
export function skirmish(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const sides = facing(c);
  const colors = r.shuffle(LIGHTS).slice(0, 2);
  const counts = [r.int(1, 3), r.int(1, 3)];
  const flagship = r.chance(0.35);
  const outcome = r.pick(['gana', 'gana', 'retirada', 'empate'] as const);
  const winner = r.int(0, 1);
  const [close, end] = [Math.min(14, D * 0.18), D - Math.min(22, D * 0.25)];
  const center = weave(r, () => spot, 26 * s, 16 * s, 0.3);
  const crew = counts.flatMap((n, team) => {
    const wings = series(c, r.pick(['fighter', 'scout'] as const), n);
    if (flagship) wings[0] = ship('cruiser', r, s * 0.95);
    return wings.map((m, i) => {
      const big = flagship && i === 0;
      const base = weave(r, center, (big ? 60 : r.range(58, 92)) * s, (big ? 30 : r.range(32, 54)) * s, big ? 0.35 : r.range(0.9, 1.25));
      const lost = outcome === 'gana' ? team !== winner : outcome === 'empate' && r.chance(0.4);
      const dies = lost && r.chance(big ? 0.6 : 0.8) ? mix(close + 10, end, r.range(0.25, 1)) : Infinity;
      const from = { x: sides[team]!.x, y: sides[team]!.y + (i - n / 2) * 15 * s };
      const away = outcome === 'gana' && team === winner ? { x: sides[1 - team]!.x, y: sides[1 - team]!.y + (i - n / 2) * 15 * s } : { x: from.x, y: from.y };
      const motion = heading((t) => between(between(from, base(t), smooth(t / close)), away, smooth((t - end) / (D - end)) ** 1.2));
      return { m, team, big, dies, motion, seed: r.seed(), beat: r() };
    });
  });
  const heat = phases(r, D, ['tanteo', 'choque', 'tregua', 'asalto'] as const, 12, 30);
  const rate = r.range(0.45, 0.8);
  const seed = r.seed();
  return (t, back, front) => {
    crew.forEach((b, i) => {
      if (t < b.dies) fly(i % 2 ? front : back, b.m, b.motion, t, { light: colors[b.team]!, wake: b.big ? 2.4 : 1.8, beat: b.beat });
      else {
        const at = b.motion(b.dies);
        blast(front, at.x, at.y, t - b.dies, b.seed, (b.big ? 20 : 9) * s);
        if (b.big) blast(front, at.x + 9 * s, at.y - 5, t - b.dies - 0.7, b.seed + 1, 13 * s);
        // Restos a la deriva.
        for (let k = 0; k < 7; k++) {
          const age = t - b.dies;
          const a = hash(b.seed, k) * 6.28;
          if (age < 40) back.put(at.x + Math.cos(a) * age * hash(b.seed, k, 1) * 0.9, at.y + Math.sin(a) * age * 0.5, [120, 128, 138], (1 - age / 40) * (0.5 + 0.5 * Math.sin(age * 2 + k)));
        }
      }
    });
    for (let k = Math.floor((t - 2.4) / rate); k <= t / rate; k++) {
      const at = k * rate;
      if (at < close * 0.8 || at > end + 3) continue;
      const fierce = { tanteo: 0.35, choque: 0.85, tregua: 0.06, asalto: 1 }[heat(at).kind];
      if (hash(seed, k) > fierce) continue;
      const alive = crew.filter((b) => b.dies > at);
      const a = alive[Math.floor(hash(seed, k, 1) * alive.length)];
      const foes = alive.filter((b) => b.team !== a?.team);
      const b = foes[Math.floor(hash(seed, k, 2) * foes.length)];
      if (!a || !b) continue;
      const hits = hash(seed, k, 3) < 0.45;
      const age = t - at;
      const from = a.motion(at);
      const span = clamp(Math.hypot(from.x - b.motion(at).x, from.y - b.motion(at).y) / 95, 0.3, 1.7);
      const goal = b.motion(at + span);
      const to = hits ? goal : { x: goal.x + (hash(seed, k, 4) - 0.5) * 34, y: goal.y + (hash(seed, k, 5) - 0.5) * 26 };
      for (const lane of a.big ? [-3, 3] : [0]) bolt(front, { x: from.x, y: from.y + lane }, { x: to.x, y: to.y + lane }, age / span, colors[a.team]!, a.big ? 13 : 8);
      const hit = age - span;
      if (hits && hit > 0 && hit < 0.6) {
        const now = b.motion(t);
        front.ring(now.x, now.y, b.m.radius * 0.8 + hit * 5, 1, colors[b.team]!, 0.9 - hit * 1.5, 0.8);
        front.glow(goal.x, goal.y, 7, WHITE, 0.9 - hit * 1.5);
      }
    }
  };
}

/** Persecución con quiebres, disparos que erran y un final distinto cada vez. */
export function pursuit(c: Scene): Draw {
  const { r, D, s } = c;
  const lead = route(c, { speed: r.range(13, 18) });
  const prey = ship(r.pick(['racer', 'scout', 'sail', 'cargo'] as const), r, s);
  const hunters = series(c, 'fighter', r.int(1, 3));
  const [seed, rate] = [r.seed(), r.range(0.6, 1)];
  const [light, hot] = [r.pick(LIGHTS), LIGHTS[3]!];
  const end = r.pick(['salto', 'captura', 'fuga'] as const);
  const over = D - (end === 'fuga' ? 0 : 14);
  const mood = phases(r, D, ['recta', 'quiebres', 'rizo'] as const, 9, 20);
  const dodge = (t: number) => {
    const f = mood(t);
    return f.kind === 'quiebres' ? Math.sin(t * 1.9) * 13 * f.k : f.kind === 'rizo' ? Math.sin(f.u * 6.28) * 24 * f.k : 0;
  };
  const run: Motion = heading((t) => {
    const p = lead.at(Math.min(t, over));
    const off = dodge(Math.min(t, over)) * s;
    return { x: p.x - Math.sin(p.a) * off, y: p.y + Math.cos(p.a) * off * TILT };
  });
  const gaps = hunters.map((_, i) => 2.6 + i * 0.9);
  const chase = hunters.map((_, i): Motion => {
    const side = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 9 * s;
    return (t) => {
      const near = gaps[i]! * (0.75 + 0.6 * drift(seed + i, t / 9));
      const p = run(t - near);
      if (end !== 'captura' || t < over) return { ...p, x: p.x - Math.sin(p.a) * side, y: p.y + Math.cos(p.a) * side };
      const ring = heading(orbit(() => run(over), 20 * s, 0.7, (i / hunters.length) * 6.28, 0.6))(t);
      const k = smooth((t - over) / 3);
      return { ...between(p, ring, k), a: k > 0.5 ? ring.a : p.a };
    };
  });
  return (t, back, front) => {
    const gone = end === 'salto' ? smooth((over + 1.4 - t) / 0.8) : end === 'captura' ? smooth((D - t) / 3) : 1;
    const at = fly(front, prey, run, t, { light, wake: 3.4, a: gone });
    if (end === 'salto') jump(front, at.x, at.y, at.a, (t - over + 0.4) / 2.2, light, 15 * s);
    chase.forEach((m, i) => {
      const q = fly(i % 2 ? back : front, hunters[i]!, m, t, { light: hot, wake: 2.6, beat: i * 0.3, a: smooth((D - t) / 3) });
      if (end === 'captura' && t > over) beam(back, q, at, t, LIGHTS[2]!, smooth((t - over) / 2) * smooth((D - t) / 3));
    });
    for (let k = Math.floor((t - 2) / rate); k <= t / rate; k++) {
      const when = k * rate;
      if (when < 5 || when > over || hash(seed, k) > 0.55) continue;
      const from = chase[Math.floor(hash(seed, k, 1) * chase.length)]!(when);
      const goal = run(when + 0.8);
      const miss = { x: goal.x + (hash(seed, k, 2) - 0.5) * 30 + Math.cos(from.a) * 26, y: goal.y + (hash(seed, k, 3) - 0.5) * 24 + Math.sin(from.a) * 26 };
      bolt(front, from, miss, (t - when) / 1.2, hot, 8);
    }
  };
}

/** Una nave solitaria es interceptada, rodeada, inspeccionada y escoltada (o liberada). */
export function intercept(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const target = ship(r.pick(['cargo', 'cruiser', 'research', 'sail'] as const), r, s * 1.1);
  const n = r.int(3, 4);
  const guards = series(c, r.pick(['fighter', 'scout'] as const), n);
  const [light, law] = r.shuffle(LIGHTS);
  const start = edge(c);
  const [stop, go] = [D * r.range(0.2, 0.3), D * r.range(0.68, 0.8)];
  const freed = r.chance(0.5);
  const exit = freed ? edge(c) : start;
  const a0 = Math.atan2(spot.y - start.y, spot.x - start.x);
  const a1 = Math.atan2(exit.y - spot.y, exit.x - spot.x);
  const turn = Math.atan2(Math.sin(a1 - a0), Math.cos(a1 - a0));
  const body: Motion = (t) => ({ ...(t < go ? between(start, spot, 1 - (1 - clamp(t / stop)) ** 1.7) : between(spot, exit, clamp((t - go) / (D - go)) ** 1.6)), a: a0 + turn * smooth((t - go + 5) / 9) });
  const bases = guards.map(() => edge(c));
  const mood = phases(r, D, ['cerco', 'inspección', 'señales'] as const, 12, 24);
  const moves = guards.map((_, i) => {
    const ring = orbit(body, (30 + target.radius * 0.6) * s, 0.24, (i / n) * 6.28, 0.6);
    const late = stop * 0.55 + i * 1.3;
    const leave = { x: bases[i]!.x, y: bases[i]!.y };
    return heading((t) => {
      const p = between(bases[i]!, ring(t), smooth((t - late) / (stop * 0.6)));
      return freed ? between(p, leave, smooth((t - go) / (D - go))) : p;
    });
  });
  return (t, back, front) => {
    const f = mood(t);
    const hold = smooth((t - stop) / 4) * smooth((go - t) / 4);
    const at = body(t);
    if (f.kind === 'inspección') {
      const u = ((t * 0.3) % 2) - 1;
      const x = at.x + (Math.abs(u) * 2 - 1) * target.radius;
      front.line(x, at.y - 14 * s, x, at.y + 12 * s, law!, 0.8 * hold * f.k);
    }
    const near = moves.map((m) => m(t).y > at.y);
    moves.forEach((m, i) => !near[i] && fly(back, guards[i]!, m, t, { light: law!, beat: i * 0.2 }));
    fly(back, target, body, t, { light: light!, wake: 2.6 });
    moves.forEach((m, i) => {
      const q = near[i] ? fly(front, guards[i]!, m, t, { light: law!, beat: i * 0.2 }) : m(t);
      if (f.kind === 'cerco' && i === Math.floor(t / 2.5) % n) cone(back, q.x, q.y, Math.atan2(at.y - q.y, at.x - q.x), 0.18, 40 * s, WHITE, 0.6 * hold * f.k);
      if (f.kind === 'señales' && Math.sin(t * 5 + i * 1.7) > 0.4) front.glow(q.x, q.y, 8, law!, hold * f.k);
    });
  };
}

/** Acrobacia aérea: estelas de color que quedan flotando y dibujan figuras. */
export function aerobatics(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const n = r.int(2, 4);
  const jets = series(c, r.pick(['racer', 'fighter'] as const), n);
  const inks = r.shuffle(LIGHTS);
  const size = r.range(58, 84) * s;
  const figure = phases(r, D, ['ocho', 'rosa', 'cruce', 'espiral', 'corazón'] as const, 20, 34);
  const petals = r.pick([3, 5]);
  const draw = (kind: string, u: number, i: number): Point => {
    const o = (i / n) * 6.28;
    const v = u + (kind === 'ocho' || kind === 'corazón' ? i * 0.32 : 0);
    if (kind === 'ocho') return { x: Math.sin(v) * 1.35, y: Math.sin(v * 2) * 0.55 };
    if (kind === 'rosa') return { x: Math.cos(v * petals + o) * Math.cos(v) * 1.2, y: Math.cos(v * petals + o) * Math.sin(v) * 0.8 };
    if (kind === 'cruce') return { x: Math.sin(v + o) * 1.4, y: Math.sin(v * 1.5 + o * 2) * 0.6 };
    if (kind === 'espiral') return { x: Math.cos(v * 1.6 + o) * (0.35 + 0.85 * Math.abs(Math.sin(v * 0.22))), y: Math.sin(v * 1.6 + o) * (0.2 + 0.5 * Math.abs(Math.sin(v * 0.22))) };
    return { x: Math.sin(v) ** 3 * 1.15, y: -(13 * Math.cos(v) - 5 * Math.cos(2 * v) - 2 * Math.cos(3 * v) - Math.cos(4 * v)) / 19 };
  };
  const doors = jets.map(() => edge(c));
  const moves = jets.map((_, i) =>
    heading((t) => {
      const f = figure(t);
      const before = figure(Math.max(0, t - f.t - 0.01));
      const [p, q] = [draw(before.kind, t * 0.36, i), draw(f.kind, t * 0.36, i)];
      const g = f.index ? between(p, q, smooth(f.t / 5)) : q;
      const at = { x: spot.x + g.x * size, y: spot.y + g.y * size };
      return between(between(doors[i]!, at, smooth(t / 7)), doors[(i + 1) % n]!, smooth((t - D + 7) / 7));
    }),
  );
  const last = r.range(7, 12);
  return (t, back, front) => {
    moves.forEach((m, i) => {
      for (let k = 0; k < last * 14; k++) {
        const age = k / 14;
        const q = m(t - age);
        const grow = 0.5 + age * 0.22;
        const puff = haze(q.x * 3 + i * 40, q.y * 3) - 0.5;
        if (t - age > 4) for (const e of [-grow, 0, grow]) back.mist(q.x + e, q.y + puff * grow * 2 + e * 0.4, inks[i % inks.length]!, (1 - age / last) ** 1.4 * 0.72);
      }
    });
    moves.forEach((m, i) => fly(front, jets[i]!, m, t, { light: inks[i % inks.length]!, wake: 0.8, beat: i * 0.2 }));
  };
}

/** Dos flotas se encuentran, se saludan con luces, intercambian enviados y siguen viaje. */
export function summit(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const [west, east] = facing(c);
  const colors = r.shuffle(LIGHTS);
  const gap = r.range(44, 60) * s;
  const cross = r.chance(0.6);
  const [meet, part] = [D * 0.24, D * 0.78];
  const dir = west.x < east.x ? 1 : -1;
  const fleets = [west, east].map((from, team) => {
    const side = team ? dir : -dir;
    const n = r.int(2, 3);
    const flag = ship(r.pick(['cruiser', 'cargo', 'research'] as const), r, s * 1.1);
    const wing = ship(r.pick(['scout', 'fighter'] as const), r, s);
    const out = cross ? (team ? west : east) : from;
    return Array.from({ length: n }, (_, i) => {
      const seat = { x: spot.x + side * (gap + (i ? 16 + Math.ceil(i / 2) * 9 : 0) * s), y: spot.y + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 20 * s };
      const face = side > 0 ? Math.PI : 0;
      const leave = side * (cross ? -1 : 1) > 0 ? 0 : Math.PI;
      const lane = cross ? (team ? -26 : 26) * s : 0;
      const motion: Motion = (t) => {
        const p = t < part ? between({ x: from.x + side * i * 14, y: from.y + (seat.y - spot.y) }, seat, 1 - (1 - clamp(t / meet)) ** 1.8) : between(seat, { x: out.x + (out.x < 0 ? -40 : 40), y: out.y + (seat.y - spot.y) }, clamp((t - part) / (D - part)) ** 1.6);
        const pass = Math.sin(clamp((t - part) / (D - part)) * Math.PI);
        return { x: p.x, y: p.y + lane * pass + Math.sin(t * 0.5 + i) * 0.8, a: face + (leave - face) * smooth((t - part + 4) / 8) };
      };
      return { m: i ? wing : flag, motion, color: colors[team]!, i };
    });
  });
  const envoy = [0, 1].map((team) => [ship('capsule', r, s * 1.4), team] as const);
  const mood = phases(r, part - meet, ['saludo', 'enviados', 'dorado'] as const, 12, 26);
  const seed = r.seed();
  return (t, back, front) => {
    const talk = smooth((t - meet) / 3) * smooth((part - t) / 3);
    const f = mood(clamp(t - meet, 0, part - meet));
    const heads = fleets.map((x) => x[0]!.motion(t));
    if (talk > 0.02) {
      if (f.kind === 'dorado') {
        back.glow(spot.x, spot.y, 40 * s, [255, 220, 140], 0.6 * talk * f.k);
        for (const q of heads) beam(back, q, spot, t, [255, 220, 140], talk * f.k);
        back.ring(spot.x, spot.y, 10 * s + 3 * Math.sin(t), 1, WHITE, 0.8 * talk * f.k, TILT);
      }
      if (f.kind === 'enviados') for (const [pod, team] of envoy) {
        const path = (q: number) => {
          const u = smooth((mood(clamp(q - meet, 0, part - meet)).u - 0.08) / 0.84);
          const p = between(heads[team]!, heads[1 - team]!, u);
          return { x: p.x, y: p.y + (team ? 1 : -1) * Math.sin(u * Math.PI) * 14 * s };
        };
        fly(front, pod, heading(path), t, { light: colors[team]!, wake: 1.6, a: talk * smooth(f.k * 2) });
      }
    }
    fleets.flat().forEach((b) => {
      const at = fly(b.i % 2 ? front : back, b.m, b.motion, t, { light: b.color, beat: b.i * 0.21 });
      if (f.kind === 'saludo' && hash(seed + b.i, Math.floor(t * 3)) > 0.55) front.glow(at.x, at.y - 3, 10 * s, b.color, 0.9 * talk * f.k);
    });
  };
}

/** Naves dispersas que conversan con destellos y trazan una constelación. */
export function signals(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const n = r.int(3, 4);
  const colors = r.shuffle(LIGHTS);
  const crew = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 6.28 + r.range(-0.3, 0.3);
    const q = r.range(0.6, 1);
    const seat = { x: clamp(spot.x + Math.cos(a) * 92 * s * q, 16, c.w - 16), y: clamp(spot.y + Math.sin(a) * 62 * s * q, 16, c.h - 16) };
    const [from, to] = [edge(c), edge(c)];
    const face = r.range(0, 6.28);
    const fly0 = heading((t) => between(between(from, seat, smooth(t / 12)), to, smooth((t - D + 13) / 13)));
    const motion: Motion = (t) => {
      const p = fly0(t);
      const still = smooth((t - 9) / 4) * smooth((D - 10 - t) / 4);
      return { x: p.x + Math.sin(t * 0.3 + i) * 1.4 * still, y: p.y + Math.cos(t * 0.24 + i) * still, a: still > 0.5 ? face + Math.sin(t * 0.05 + i) * 0.5 : p.a };
    };
    return { m: ship(r.pick(['scout', 'research', 'fighter', 'cruiser'] as const), r, s * 0.95), motion, color: colors[i % 3]! };
  });
  const mood = phases(r, D, ['código', 'ronda', 'red', 'coro'] as const, 14, 30);
  const seed = r.seed();
  return (t, back, front) => {
    const f = mood(t);
    const k = f.k * fade(t, D, 14, 14);
    const at = crew.map((b) => b.motion(t));
    if (f.kind === 'red') at.forEach((p, i) => at.forEach((q, j) => j > i && hash(seed + f.index, i, j) > 0.45 && beam(back, p, q, t + i, crew[i]!.color, k)));
    if (f.kind === 'ronda') {
      const i = Math.floor(t / 1.6) % n;
      const u = (t / 1.6) % 1;
      const q = between(at[i]!, at[(i + 1) % n]!, smooth(u));
      if (k > 0.1) front.glow(q.x, q.y, 7, WHITE, k);
      back.line(at[i]!.x, at[i]!.y, q.x, q.y, crew[i]!.color, 0, 0.8 * k);
    }
    crew.forEach((b, i) => {
      fly(i % 2 ? front : back, b.m, b.motion, t, { light: b.color, beat: i * 0.2 });
      const p = at[i]!;
      const on = f.kind === 'código' ? (i === Math.floor(t / 4) % n && hash(seed, Math.floor(t * 3.4)) > 0.45 ? 1 : 0) : f.kind === 'coro' ? smooth(Math.sin(t * 1.6) * 2) : 0;
      if (on) {
        front.glow(p.x, p.y, 15 * s, b.color, on * k);
        front.line(p.x - 12 * s, p.y, p.x + 12 * s, p.y, WHITE, 0.6 * on * k);
      }
    });
  };
}

/** Cápsulas que salen de un planeta o de una nave, abren sus pétalos de luz y se reparten. */
export function capsules(c: Scene): Draw {
  const { r, D, s } = c;
  const from = c.home ?? (r.chance(0.6) ? r.pick(c.planets) : null);
  const carrier = from ? null : ship('cruiser', r, s);
  const base: Motion = from ? () => ({ x: from.x, y: from.y, a: 0 }) : route(c, { speed: 5 }).at;
  const light = r.pick(LIGHTS);
  const every = r.range(5, 9);
  const batch = r.int(2, 5);
  const seed = r.seed();
  const pods = [ship('capsule', r, s * 1.3), ship('capsule', r, s * 1.3)];
  const life = r.range(18, 28);
  const far = r.range(70, 130) * s;
  return (t, back, front) => {
    for (let k = Math.max(0, Math.floor((t - life) / every)); k <= t / every; k++) {
      const born = k * every;
      if (born > D - life) continue;
      const age = t - born;
      const o = base(born);
      if (age < 1.4) {
        back.glow(o.x, o.y, 34 * s, light, 0.8 * (1 - age / 1.4));
        back.ring(o.x, o.y, (18 + age * 16) * s, 1, light, 0.7 * (1 - age / 1.4));
      }
      for (let i = 0; i < batch; i++) {
        const a = hash(seed, k) * 6.28 + (i / batch) * 6.28;
        const d = far * (0.7 + 0.5 * hash(seed, k, i));
        const spin = (hash(seed, k, i + 20) - 0.5) * 2.4;
        const path = (q: number) => {
          const u = clamp((q - born) / life);
          const e = 1 - (1 - u) ** 2.2;
          return { x: o.x + Math.cos(a + spin * u) * d * e, y: o.y + Math.sin(a + spin * u) * d * e * 0.75 };
        };
        const u = age / life;
        const at = fly(front, pods[i % 2]!, heading(path), t, { light, wake: 2.4 * (1 - u), a: smooth((1 - u) * 6), beat: i * 0.2 });
        const open = smooth((u - 0.45) * 5) * smooth((1 - u) * 6);
        for (let j = 0; j < 5 && open > 0.05; j++) {
          const z = j * 1.257 + t * 0.7;
          front.line(at.x, at.y, at.x + Math.cos(z) * 8 * s * open, at.y + Math.sin(z) * 6 * s * open, light, 0.9 * open, 0.2 * open);
        }
      }
    }
    if (carrier) fly(back, carrier, base, t, { light });
  };
}

/** Portadrones que despliega una malla: cambia de figura y escanea la zona. */
export function drones(c: Scene): Draw {
  const { r, D, s } = c;
  const side = r.sign();
  const spot = c.home ? { x: c.home.x, y: c.home.y } : c.spot;
  const host = ship(r.pick(['cruiser', 'research'] as const), r, s);
  const n = r.pick([16, 20, 25]);
  const bug = ship('drone', r, s * 1.15);
  const light = r.pick(LIGHTS);
  const size = r.range(44, 60) * s;
  const door = edge(c, side > 0 ? 1 : 0);
  const seat = { x: spot.x + side * (size + 32 * s), y: spot.y - 6 };
  const body: Motion = (t) => ({ ...between(between(door, seat, 1 - (1 - clamp(t / 14)) ** 2), door, smooth((t - D + 14) / 14)), a: t < D - 14 ? (side > 0 ? Math.PI : 0) : side > 0 ? 0 : Math.PI });
  const mood = phases(r, D, ['cuadrícula', 'esfera', 'espiral', 'onda', 'estrella'] as const, 14, 28);
  const w = Math.ceil(Math.sqrt(n));
  const shape = (kind: string, i: number, t: number): Point => {
    const u = i / n;
    if (kind === 'cuadrícula') return { x: ((i % w) / (w - 1) - 0.5) * 1.7, y: (Math.floor(i / w) / (w - 1) - 0.5) * 1.1 };
    if (kind === 'onda') return { x: ((i % w) / (w - 1) - 0.5) * 1.9, y: (Math.floor(i / w) / (w - 1) - 0.5) * 0.8 + Math.sin((i % w) + t * 0.9) * 0.18 };
    if (kind === 'espiral') return { x: Math.cos(u * 15 + t * 0.2) * Math.sqrt(u), y: Math.sin(u * 15 + t * 0.2) * Math.sqrt(u) * 0.7 };
    if (kind === 'estrella') return { x: Math.cos(u * 6.28 + t * 0.1) * (i % 2 ? 1 : 0.48), y: Math.sin(u * 6.28 + t * 0.1) * (i % 2 ? 0.75 : 0.36) };
    const z = 1 - 2 * ((i + 0.5) / n);
    const a = i * 2.4 + t * 0.35;
    return { x: Math.cos(a) * Math.sqrt(1 - z * z), y: z * 0.75 + Math.sin(a) * Math.sqrt(1 - z * z) * 0.28 };
  };
  const place = (i: number, t: number): Point => {
    const f = mood(t);
    const was = mood(Math.max(0, t - f.t - 0.01)).kind;
    const g = between(shape(was, i, t), shape(f.kind, i, t), smooth((f.t - i * 0.12) / 4));
    const out = smooth((t - 12 - i * 0.35) / 5) * smooth((D - 15 - (n - i) * 0.2 - t) / 5);
    return between(body(t), { x: spot.x + g.x * size, y: spot.y + g.y * size }, out);
  };
  return (t, back, front) => {
    fly(back, host, body, t, { light, wake: 2.4 });
    if (t < 12 || t > D - 13) return;
    const f = mood(t);
    const at = Array.from({ length: n }, (_, i) => place(i, t));
    if (f.t > 6) at.forEach((p, i) => {
      const j = f.kind === 'cuadrícula' || f.kind === 'onda' ? (i % w < w - 1 ? i + 1 : -1) : (i + 1) % n;
      if (at[j]) back.line(p.x, p.y, at[j]!.x, at[j]!.y, light, 0.34 * f.k);
    });
    at.forEach((p, i) => {
      const lit = smooth(Math.sin(t * 1.2 - (p.x + p.y) * 0.05) * 4 - 2.6);
      front.blit(spinOf(bug, t * 0.3 + i), p.x, p.y);
      front.glow(p.x, p.y, 4 + lit * 4, light, 0.35 + 0.6 * lit);
    });
  };
}

/** Nave averiada que pierde humo; llegan remolcadores, la estabilizan y se la llevan. */
export function rescue(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const wreck = ship(r.pick(['cargo', 'cruiser', 'research'] as const), r, s * 1.15);
  const helpers = series(c, 'tug', r.int(2, 3), 1.1);
  const light = r.pick(LIGHTS);
  const [arrive, tow] = [D * 0.3, D * 0.62];
  const from = edge(c);
  const exit = edge(c);
  const [spin, seed, a0] = [r.range(0.12, 0.25) * r.sign(), r.seed(), r.range(0, 6.28)];
  const goal = Math.atan2(exit.y - spot.y, exit.x - spot.x);
  const tumble = (t: number) => a0 + spin * (Math.min(t, arrive) + (1 - Math.exp(-Math.max(0, t - arrive) / 8)) * 8);
  const body: Motion = (t) => {
    const p = t < tow ? between(from, spot, 1 - (1 - clamp(t / arrive)) ** 1.5) : between(spot, exit, clamp((t - tow) / (D - tow)) ** 1.5);
    const a = tumble(t);
    return { ...p, a: a + Math.atan2(Math.sin(goal - a), Math.cos(goal - a)) * smooth((t - tow + 10) / 12) };
  };
  const moves = helpers.map((_, i) => {
    const door = edge(c);
    return heading((t) => {
      const b = body(t);
      const seat = { x: b.x + Math.cos(goal) * (wreck.radius + 15 * s) - Math.sin(goal) * (i - (helpers.length - 1) / 2) * 17 * s, y: b.y + Math.sin(goal) * (wreck.radius + 12 * s) + Math.cos(goal) * (i - (helpers.length - 1) / 2) * 13 * s };
      const ring = orbit(body, wreck.radius + 14 * s, 0.35, i * 2.1, 0.6)(t);
      return between(between(door, ring, smooth((t - arrive * 0.6 - i * 2) / 12)), seat, smooth((t - tow + 12) / 9));
    });
  });
  return (t, back, front) => {
    const at = body(t);
    const hurt = 1 - smooth((t - arrive - 6) / (tow - arrive));
    for (let i = 0; i < 46; i++) {
      const u = (t * 0.13 + hash(seed, i)) % 1;
      const q = body(t - u * 7);
      const n = hash(seed, i, 1) - 0.5;
      back.glow(q.x + n * 16 * u, q.y - u * 13 + n * 5, 2 + u * 5, u < 0.18 ? [255, 160, 70] : [104, 104, 116], (1 - u) * 0.6 * hurt);
    }
    fly(back, wreck, body, t, { light, wake: 0, shade: 0.55 + 0.45 * (1 - hurt) });
    if (hash(seed, Math.floor(t * 7)) > 0.6) front.glow(at.x + (hash(seed, Math.floor(t * 7), 2) - 0.5) * wreck.radius, at.y, 7, [255, 220, 130], hurt);
    if (Math.sin(t * 3) > 0.5) front.glow(at.x, at.y - 6, 8, LIGHTS[3]!, 0.9 * hurt);
    moves.forEach((m, i) => {
      const q = fly(front, helpers[i]!, m, t, { light, beat: i * 0.3, wake: 2 });
      beam(back, q, at, t, LIGHTS[2]!, smooth((t - arrive - 6) / 4) * smooth((D - t) / 4));
      if (t > arrive + 4 && t < tow && hash(i, Math.floor(t * 11)) > 0.6) front.glow(mix(q.x, at.x, 0.75), mix(q.y, at.y, 0.75), 5, WHITE, 0.9);
    });
  };
}

/** Puerta de salto: se enciende por turnos y deja pasar naves en los dos sentidos. */
export function jumpgate(c: Scene): Draw {
  const { r, D, spot, s } = c;
  const model = gate(r, r.range(24, 32) * s);
  const lean = r.range(-0.35, 0.35);
  const light = r.pick(LIGHTS);
  const seed = r.seed();
  const every = r.range(8, 13);
  const stock = (['scout', 'cargo', 'fighter', 'cruiser', 'racer'] as const).map((k) => ship(k, r, s * (k === 'cruiser' || k === 'cargo' ? 0.8 : 1)));
  const doors = Array.from({ length: 5 }, () => edge(c));
  const R = 24 * s;
  return (t, back, front) => {
    const k = fade(t, D, 5, 7);
    let power = 0;
    const traffic: [number, number, boolean][] = [];
    for (let i = Math.max(0, Math.floor((t - 18) / every)); i <= t / every + 1; i++) {
      const at = 9 + i * every;
      const out = hash(seed, i) > 0.45;
      if (at > D - 22) continue;
      power = Math.max(power, smooth(1 - Math.abs(t - at) / 3.4));
      traffic.push([i, at, out]);
    }
    back.glow(spot.x, spot.y, R * 2, light, (0.18 + 0.5 * power) * k);
    for (let i = 0; i < 260; i++) {
      const d = Math.sqrt(hash(seed, i, 1));
      const a = hash(seed, i, 2) * 6.28 + t * (1.5 - d) * (0.5 + power);
      back.mist(spot.x + Math.cos(a) * d * R * (0.28 + Math.abs(Math.sin(lean)) * 0.5), spot.y + Math.sin(a) * d * R, i % 5 ? light : WHITE, (0.16 + 0.8 * power) * k * (0.4 + 0.6 * d));
    }
    back.blit(spinOf(model, lean, 0), spot.x, spot.y, k);
    for (const [i, at, out] of traffic) {
      const door = doors[i % doors.length]!;
      const trip = 13;
      const path = (q: number) => {
        const u = clamp((out ? q - at : at - q) / trip);
        return between(spot, door, u ** 1.5);
      };
      const age = out ? t - at : at - t;
      if (age > 0 && age < trip) fly(out ? front : back, stock[Math.floor(hash(seed, i, 3) * stock.length)]!, heading(path), t, { light, a: smooth(age / 0.8), wake: 2.4 });
      if (Math.abs(t - at) < 1.1) jump(front, spot.x, spot.y, Math.atan2(door.y - spot.y, door.x - spot.x), (t - at + 1.1) / 2.2, light, 16 * s);
    }
  };
}

/** Simulacro: una formación abre fuego contra blancos que suelta y persigue. */
export function drill(c: Scene): Draw {
  const { r, D, s } = c;
  const n = r.int(2, 3);
  const lead = route(c, { speed: r.range(8, 11) });
  const jets = series(c, 'fighter', n);
  const moves = squad(c, lead.at, n, 15 * s, ['línea', 'cuña', 'columna']);
  const light = r.pick(LIGHTS);
  const seed = r.seed();
  const every = r.range(4, 6.5);
  return (t, back, front) => {
    moves.forEach((m, i) => fly(i % 2 ? back : front, jets[i]!, m, t, { light, wake: 2.4, beat: i * 0.2 }));
    for (let k = Math.max(1, Math.floor((t - 10) / every)); k <= t / every; k++) {
      const born = k * every;
      const p = lead.at(born);
      const mark = { x: p.x + Math.cos(p.a) * 64 * s + (hash(seed, k) - 0.5) * 40, y: p.y + Math.sin(p.a) * 48 * s + (hash(seed, k, 1) - 0.5) * 34 };
      const dead = born + 2.6 + hash(seed, k, 2) * 1.4;
      if (born > D - 8) continue;
      if (t < dead) {
        const pop = smooth((t - born) / 0.8);
        front.ring(mark.x, mark.y, 6 * pop * s, 0, LIGHTS[1]!, 0.95, 0.8);
        front.ring(mark.x, mark.y, 3 * pop * s, 0, WHITE, 0.8, 0.8);
        front.glow(mark.x, mark.y, 9 * s, LIGHTS[1]!, 0.35 * pop);
      }
      const gun = Math.floor(hash(seed, k, 3) * n);
      for (let j = 0; j < 3; j++) bolt(front, moves[(gun + j) % n]!(dead - 0.75 + j * 0.08), mark, (t - dead + 0.75 - j * 0.08) / 0.7, light, 8);
      blast(front, mark.x, mark.y, (t - dead) * 1.4, seed + k, 6 * s);
    }
  };
}
