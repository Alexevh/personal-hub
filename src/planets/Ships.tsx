import { useEffect, useRef } from 'react';
import { animate, stillness } from './clock';
import { tripsAt, type Partner, type Trip } from './trade';

/** Cada píxel del dibujo ocupa dos de pantalla, igual que en los planetas. */
const PIXEL = 2;
const TRAIL = 26;
const COLORS: Record<string, string> = { w: '#e2eaf0', g: '#8a98a4', y: '#ffce6e' };
const EAST = ['w...', 'wwgy', 'w...'];
const SOUTH = ['www', '.w.', '.g.', '.y.'];
const SOUTHEAST = ['ww.', 'wg.', '..y'];

interface Point {
  x: number;
  y: number;
}

/** Curva que se abre hacia afuera, para no cruzar el nivel global del centro. */
export function flightPath(a: Point, b: Point, center: Point): (t: number) => Point {
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  let out = { x: mid.x - center.x, y: mid.y - center.y };
  let away = Math.hypot(out.x, out.y);
  // Planetas enfrentados: el punto medio cae en el centro y hay que elegir un lado.
  if (away < 12) {
    out = { x: b.y - a.y, y: a.x - b.x };
    away = length;
  }
  // El control de una curva cuadrática la mueve la mitad de lo que se corre.
  const push = Math.max(length * 0.18, 2 * (95 - away));
  const c = { x: mid.x + (out.x / away) * push, y: mid.y + (out.y / away) * push };
  return (t) => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * c.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * c.y + t * t * b.y });
}

function drawShip(g: CanvasRenderingContext2D, trip: Trip, path: (t: number) => Point) {
  const here = path(trip.at);
  const ahead = path(trip.at + 0.01 * trip.heading);
  const dx = ahead.x - here.x;
  const dy = ahead.y - here.y;
  const step = 0.006 * trip.heading;
  for (let i = TRAIL; i > 0; i--) {
    const t = trip.at - step * i;
    if (t < 0 || t > 1) continue;
    const p = path(t);
    g.fillStyle = `rgba(255,206,140,${0.34 * (1 - i / TRAIL)})`;
    g.fillRect(Math.round(p.x / PIXEL), Math.round(p.y / PIXEL), 1, 1);
  }
  const slope = Math.abs(dy) / (Math.abs(dx) || 1e-6);
  const rows = slope < 0.41 ? EAST : slope > 2.41 ? SOUTH : SOUTHEAST;
  const x0 = Math.round(here.x / PIXEL) - (rows[0]!.length >> 1);
  const y0 = Math.round(here.y / PIXEL) - (rows.length >> 1);
  rows.forEach((row, y) =>
    [...row].forEach((c, x) => {
      if (!COLORS[c]) return;
      g.fillStyle = COLORS[c];
      g.fillRect(x0 + (dx < 0 ? row.length - 1 - x : x), y0 + (dy < 0 ? rows.length - 1 - y : y), 1, 1);
    }),
  );
}

/** Naves mercantes entre planetas. Va detrás de ellos: salen y llegan ocultas por el disco. */
export function Ships({ routes, places, center, size }: { routes: Map<string, Partner[]>; places: Map<string, Point>; center: Point; size: { w: number; h: number } }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const latest = useRef({ places, center });
  latest.current = { places, center };
  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (!g || !routes.size || stillness()) return;
    const stop = animate((time) => {
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
      for (const trip of tripsAt(routes, time)) {
        const a = latest.current.places.get(trip.from);
        const b = latest.current.places.get(trip.to);
        if (a && b && trip.heading) drawShip(g, trip, flightPath(a, b, latest.current.center));
      }
    });
    return () => {
      stop();
      g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    };
  }, [routes, size]);
  return <canvas ref={canvas} width={Math.ceil(size.w / PIXEL)} height={Math.ceil(size.h / PIXEL)} aria-hidden className="pointer-events-none absolute top-0 left-0 [image-rendering:pixelated]" style={{ width: Math.ceil(size.w / PIXEL) * PIXEL, height: Math.ceil(size.h / PIXEL) * PIXEL }} />;
}
