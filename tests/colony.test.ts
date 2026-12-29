import { describe, expect, it } from 'vitest';
import { toActivity } from '../src/events/activity';
import { dayRange } from '../src/events/days';
import { colonyOf, STAGES } from '../src/planets/colony';
import { createPlanet, WORLD_TYPES } from '../src/planets/render';

const TODAY = '2026-12-29';
const ev = (id: string, date: string, appId = 'fit', category = 'general') => toActivity({ appId, id, date, description: `Evento ${id}`, category });
const daily = (from: string, to: string) => dayRange(from, to).map((d) => ev(d, d));
const weekly = (from: string, to: string) => daily(from, to).filter((_, i) => i % 7 === 0);

describe('desarrollo de los planetas', () => {
  it('empieza vacío y crece solo con la actividad de esa app', () => {
    expect(colonyOf('fit', [], TODAY)).toMatchObject({ points: 0, stage: 0, population: 0, improvements: [], monuments: [], finished: false, next: { improvement: 'Primeras luces', into: 0, needed: 20 } });
    expect(colonyOf('fit', [ev('a', TODAY), ev('b', TODAY, 'otra'), ev('c', '2027-01-05')], TODAY)).toMatchObject({ points: 20, stage: 1 });
  });

  it('cuenta días de la semana y no registros: 20, 10, 5 y nada más', () => {
    // Del lunes 14 al domingo 20 de diciembre de 2026.
    const week = daily('2026-12-14', '2026-12-20');
    expect([1, 2, 3, 4, 7].map((n) => colonyOf('fit', week.slice(0, n), TODAY).points)).toEqual([20, 30, 35, 35, 35]);
    expect(colonyOf('fit', Array.from({ length: 300 }, (_, i) => ev(String(i), TODAY)), TODAY).points).toBe(20);
  });

  it('crece tranquilo: registrando todos los días, el nivel completo no llega en el primer año', () => {
    const at = (today: string) => colonyOf('fit', daily('2027-01-01', today), today).name;
    expect([at('2027-03-31'), at('2027-07-31'), at('2027-12-31'), at('2028-03-31'), at('2028-06-30')]).toEqual(['Mundo habitado', 'Puerto espacial', 'Potencia comercial', 'Potencia comercial', 'Capital del sector']);
    const once = colonyOf('fit', weekly('2027-01-01', '2027-12-31'), '2027-12-31');
    expect(once.name).toBe('Puerto espacial');
  });

  it('cada etapa conserva las mejoras anteriores hasta completar el desarrollo', () => {
    const full = colonyOf('fit', daily('2024-01-01', TODAY), TODAY);
    expect(full).toMatchObject({ name: 'Capital del sector', next: null });
    expect(full.improvements).toEqual(STAGES.slice(1).map((s) => s.improvement));
  });

  it('cada año cerrado deja un monumento según la constancia, igual para una app diaria que para una semanal', () => {
    for (const use of [daily, weekly]) {
      const { monuments } = colonyOf('fit', [...use('2025-01-01', '2025-12-31'), ...use('2026-01-01', '2026-08-01'), ...use('2027-01-05', '2027-05-01')], '2028-01-10');
      expect(monuments.map((m) => [m.year, m.kind])).toEqual([[2025, 'oro'], [2026, 'plata'], [2027, 'bronce']]);
    }
  });

  it('el año en curso no da monumento; el primero cuenta desde que se empezó, si hubo ocho semanas', () => {
    const since = (from: string, today: string) => colonyOf('fit', weekly(from, '2026-12-30'), today);
    expect(since('2026-09-01', '2026-12-30').monuments).toEqual([]);
    expect(since('2026-09-01', '2027-01-04').monuments).toMatchObject([{ year: 2026, kind: 'oro' }]);
    expect(since('2026-12-01', '2027-01-04').monuments).toEqual([]);
    expect(since('2026-12-01', '2026-12-30').year).toEqual({ active: 5, weeks: 5 });
  });

  it('un logro suma un monumento por año como máximo y no da puntos extra', () => {
    const events = [ev('a', '2026-03-02'), ev('b', '2026-03-02', 'fit', 'hito'), ev('c', '2026-05-04', 'fit', 'hito')];
    const colony = colonyOf('fit', events, TODAY);
    expect(colony.monuments).toEqual([{ year: 2026, kind: 'logro', title: 'Evento b' }]);
    expect(colony).toMatchObject({ points: 40, finished: false });
    expect(colonyOf('fit', [ev('d', TODAY, 'fit', 'proyecto')], TODAY)).toMatchObject({ finished: true, monuments: [{ kind: 'logro' }] });
  });

  it('cada app tiene su propio mundo, siempre igual', () => {
    const a = createPlanet('fit', 3);
    expect(createPlanet('fit', 3).surface).toEqual(a.surface);
    expect(createPlanet('lib', 3).surface).not.toEqual(a.surface);
    for (let slot = 1; slot <= 8; slot++) {
      const { surface, lights, world } = createPlanet('fit', slot);
      expect(world).toBe(WORLD_TYPES[slot - 1]);
      expect(new Set(surface).size).toBe(world.ramp.length);
      expect(lights.some(Boolean)).toBe(true);
    }
  });
});
