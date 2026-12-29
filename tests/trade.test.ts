import { describe, expect, it } from 'vitest';
import { toActivity } from '../src/events/activity';
import { shiftDay } from '../src/events/days';
import { flightPath } from '../src/planets/Ships';
import { STAGES } from '../src/planets/colony';
import { CYCLE, MAX_SHIPS, tradeRoutes, TRADE_STAGE, tripsAt, type Partner, type Trader } from '../src/planets/trade';

const TODAY = '2026-12-29';
const days = (appId: string, ...ago: number[]) => ago.map((n) => toActivity({ appId, id: `${n}`, date: shiftDay(TODAY, -n), description: 'x' }));
const trader = (appId: string, stage = TRADE_STAGE, active = true): Trader => ({ appId, stage, active });

describe('rutas comerciales', () => {
  it('unen planetas con actividad los mismos días, los más afines primero', () => {
    const activity = [...days('fit', 0, 1, 2, 40), ...days('lib', 1, 2, 5), ...days('fin', 0, 40), ...days('art', 9)];
    const routes = tradeRoutes([trader('fit'), trader('lib', 2), trader('fin', 1), trader('art')], activity, TODAY);
    expect([...routes]).toEqual([['fit', [{ appId: 'lib', days: 2 }, { appId: 'fin', days: 1 }]]]);
  });

  it('un planeta sin señales no manda ni recibe naves', () => {
    const activity = [...days('fit', 1), ...days('lib', 1)];
    expect(tradeRoutes([trader('fit'), trader('lib', 6, false)], activity, TODAY).size).toBe(0);
    expect(tradeRoutes([trader('fit', 6, false), trader('lib', 1)], activity, TODAY).size).toBe(0);
  });

  it('la etapa con naves es la misma que muestra la ficha', () => {
    expect(STAGES[TRADE_STAGE]!.improvement).toBe('Naves mercantes');
  });

  it('nunca hay más de tres viajes ni dos del mismo planeta, y el movimiento es continuo', () => {
    const ids = ['a', 'b', 'c', 'd', 'e'];
    const routes = new Map<string, Partner[]>(ids.map((id) => [id, ids.filter((o) => o !== id).map((appId, i) => ({ appId, days: i + 1 }))]));
    const seen = new Set<string>();
    let before = tripsAt(routes, 0);
    for (let t = 0.5; t < CYCLE * 8; t += 0.5) {
      const now = tripsAt(routes, t);
      expect(now.length).toBeLessThanOrEqual(MAX_SHIPS);
      expect(new Set(now.map((x) => x.from)).size).toBe(now.length);
      for (const trip of now) {
        seen.add(trip.from);
        const last = before.find((x) => x.from === trip.from);
        if (last) expect(Math.abs(last.at - trip.at)).toBeLessThan(0.02);
        else expect(trip.at).toBeLessThan(0.02);
      }
      before = now;
    }
    expect([...seen].sort()).toEqual(ids);
  });

  it('elige más seguido el destino con más días en común', () => {
    const routes = new Map([['a', [{ appId: 'mucho', days: 18 }, { appId: 'poco', days: 2 }]]]);
    const picks = Array.from({ length: 200 }, (_, n) => tripsAt(routes, n * CYCLE)[0]!.to);
    const often = picks.filter((p) => p === 'mucho').length;
    expect(often).toBeGreaterThan(150);
    expect(often).toBeLessThan(200);
  });

  it.each([[{ x: 0, y: 300 }, { x: 800, y: 300 }], [{ x: 200, y: 80 }, { x: 640, y: 500 }], [{ x: 100, y: 200 }, { x: 700, y: 260 }]])('la curva no pasa sobre el nivel global (%#)', (a, b) => {
    const center = { x: 400, y: 300 };
    const path = flightPath(a, b, center);
    expect(path(0)).toEqual(a);
    expect(path(1)).toEqual(b);
    for (let t = 0; t <= 1; t += 0.02) expect(Math.hypot(path(t).x - center.x, path(t).y - center.y)).toBeGreaterThan(60);
  });
});
