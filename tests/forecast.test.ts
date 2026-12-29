import { describe, expect, it } from 'vitest';
import { toActivity } from '../src/events/activity';
import { dayRange, shiftDay } from '../src/events/days';
import { activityCurve, missionForecast, roundedPercent } from '../src/forecast/forecast';
import type { Activity, Mission } from '../src/models/types';
import { newMission } from '../src/services/demo';

const TODAY = '2026-12-29'; // martes
const none = new Set<string>();
const every = (step: number, back = 56): Activity[] =>
  dayRange(shiftDay(TODAY, -back), shiftDay(TODAY, -1))
    .filter((_, i) => i % step === 0)
    .map((date) => toActivity({ appId: 'fit', id: date, date, description: 'x' }));
const chance = (patch: Partial<Mission>, events: Activity[]) => missionForecast(newMission({ id: 'm', ...patch }), events, [], none, TODAY);

describe('predicción', () => {
  it('no contesta sin historial suficiente ni sin fecha de cierre', () => {
    expect(chance({ target: 3 }, [])).toBeNull();
    expect(chance({ target: 3 }, every(1, 20))).toBeNull();
    expect(chance({ target: 90, period: 'range', startDate: '2026-12-01', endDate: '' }, every(1))).toBeNull();
    expect(activityCurve(every(1, 20), TODAY).projected).toBe(false);
  });

  it('acierta los casos seguros', () => {
    expect(chance({ target: 6 }, every(1))).toBe(1); // Todos los días: llega siempre.
    expect(chance({ target: 9 }, every(1))).toBe(0); // Más de lo que entra en la semana.
    expect(chance({ target: 1 }, every(1))).toBe(1); // El lunes ya la cumplió.
  });

  it('una meta más alta nunca es más probable', () => {
    const p = [2, 3, 4, 5].map((target) => chance({ target, condition: 'active_days' }, every(2))!);
    expect([...p].sort((a, b) => b - a)).toEqual(p);
    expect(p[0]).toBeGreaterThan(p[3]!);
  });

  it('respeta el ritmo semanal: si solo entrenás los domingos, el sábado no alcanza', () => {
    const sundays = every(1).filter((e) => new Date(`${e.day}T12:00`).getDay() === 0);
    const range = { period: 'range', startDate: TODAY, target: 1 } as const;
    expect(chance({ ...range, endDate: '2027-01-02' }, sundays)).toBe(0);
    expect(chance({ ...range, endDate: '2027-01-03' }, sundays)).toBe(1);
  });

  it('es reproducible y la curva continúa desde el valor de hoy', () => {
    const events = every(3);
    expect(chance({ target: 3 }, events)).toBe(chance({ target: 3 }, events));
    const { points } = activityCurve(events, TODAY);
    const today = points.find((p) => p.day === TODAY)!;
    expect(points).toHaveLength(28 + 1 + 14);
    expect(today.mean).toBe(today.value);
    for (const p of points.slice(29)) {
      expect(p.range![0]).toBeLessThanOrEqual(p.mean!);
      expect(p.range![1]).toBeGreaterThanOrEqual(p.mean!);
    }
  });

  it('redondea sin prometer certezas', () => {
    expect([0, 0.52, 0.81, 1].map(roundedPercent)).toEqual([5, 50, 80, 95]);
  });
});
