import { describe, expect, it } from 'vitest';
import { toActivity } from '../src/events/activity';
import { dayRange, shiftDay } from '../src/events/days';
import type { Reward } from '../src/models/types';
import { colonyOf, STAGES } from '../src/planets/colony';
import { createPlanet, WORLD_TYPES } from '../src/planets/render';

const TODAY = '2026-12-29';
const ev = (id: string, date: string, appId = 'fit') => toActivity({ appId, id, date, description: 'x' });
const reward = (eventKeys: string[], xp = 60): Reward => ({ key: 'm:1', missionId: 'm', periodKey: '1', missionName: 'M', xp, awardedAt: TODAY, eventKeys, isDemo: false });

describe('desarrollo de los planetas', () => {
  it('empieza vacío y crece con eventos y misiones de esa app', () => {
    expect(colonyOf('fit', [], [], TODAY)).toMatchObject({ points: 0, stage: 0, population: 0, improvements: [], next: { improvement: 'Primeras luces', into: 0, needed: 10 } });
    const events = [ev('a', TODAY), ev('b', TODAY, 'otra'), ev('c', '2027-01-05')];
    expect(colonyOf('fit', events, [], TODAY)).toMatchObject({ points: 10, stage: 1 });
    expect(colonyOf('fit', events, [reward(['fit/a', 'otra/b'])], TODAY).points).toBe(70);
    expect(colonyOf('fit', events, [reward(['fit-2/a'])], TODAY).points).toBe(10);
  });

  it('un día con muchos eventos tiene tope', () => {
    const many = Array.from({ length: 300 }, (_, i) => ev(String(i), TODAY));
    expect(colonyOf('fit', many, [], TODAY).points).toBe(50);
  });

  it('cada etapa conserva las mejoras anteriores hasta completar el desarrollo', () => {
    const events = dayRange(shiftDay(TODAY, -299), TODAY).map((d) => ev(d, d));
    const full = colonyOf('fit', events, [], TODAY);
    expect(full).toMatchObject({ points: 3000, name: 'Capital del sector', next: null });
    expect(full.improvements).toEqual(STAGES.slice(1).map((s) => s.improvement));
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
