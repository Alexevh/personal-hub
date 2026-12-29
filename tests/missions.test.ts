import { beforeEach, describe, expect, it } from 'vitest';
import { core } from '../src/db/core';
import { currentStreak, longestStreak, toActivity } from '../src/events/activity';
import { missionStatus, pendingRewards } from '../src/missions/engine';
import { globalLevel } from '../src/missions/level';
import { grantRewards, saveMission } from '../src/missions/service';
import type { Activity, Mission, Reward } from '../src/models/types';
import { newMission } from '../src/services/demo';

// Martes 29/12/2026: semana ISO 53, del lunes 28/12 al domingo 3/1.
const TODAY = '2026-12-29';
const none = new Set<string>();
const ev = (id: string, date: string, appId = 'fit', category?: string): Activity =>
  toActivity({ appId, id, date, description: id, category });
const mission = (patch: Partial<Mission> = {}) => newMission({ id: 'm', name: 'M', activeFrom: '2026-12-01', ...patch });
const pending = (m: Mission, events: Activity[], rewards: Reward[] = [], today = TODAY) =>
  pendingRewards([m], events, rewards, none, today, `${today}T12:00:00Z`);

describe('misiones', () => {
  it('cuenta eventos por semana, también a través de fin de año', () => {
    const m = mission({ target: 3 });
    const events = [ev('a', '2026-12-28'), ev('b', '2027-01-01'), ev('c', '2027-01-03'), ev('d', '2027-01-04')];
    expect(missionStatus(m, events, [], none, '2027-01-03')).toMatchObject({ current: 3, state: 'active' });
    expect(pending(m, events, [], '2027-01-04').map((r) => r.periodKey)).toEqual(['2026-S53']);
  });

  it('recompensa semanas cumplidas con el hub cerrado, pero no las previas a la misión', () => {
    const m = mission({ target: 1, activeFrom: '2026-12-16' });
    const events = [ev('a', '2026-12-08'), ev('b', '2026-12-15'), ev('c', '2026-12-22')];
    expect(pending(m, events).map((r) => r.periodKey)).toEqual(['2026-S51', '2026-S52']);
  });

  it('ignora eventos futuros, otras categorías y apps de demostración', () => {
    const m = mission({ target: 1, category: 'karate' });
    expect(pending(m, [ev('a', '2026-12-30', 'fit', 'karate'), ev('b', TODAY, 'fit', 'peso')])).toEqual([]);
    expect(pending(mission({ target: 2, category: 'entrenamiento, karate' }), [ev('a', TODAY, 'fit', 'karate'), ev('b', TODAY, 'fit', 'entrenamiento')])).toHaveLength(1);
    expect(pendingRewards([mission({ target: 1 })], [ev('a', TODAY, 'demo')], [], new Set(['demo']), TODAY, 'x')).toEqual([]);
  });

  it('mide días activos, apps distintas y racha', () => {
    const events = [ev('a', '2026-12-26'), ev('b', '2026-12-26', 'lib'), ev('c', '2026-12-27'), ev('d', '2026-12-29')];
    const current = (condition: Mission['condition']) =>
      missionStatus(mission({ condition, period: 'monthly' }), events, [], none, TODAY).current;
    expect([current('active_days'), current('distinct_apps'), current('streak_days'), current('event_count')]).toEqual([3, 2, 2, 4]);
  });

  it('no paga dos veces al republicar, editar o mover un evento a otra semana', () => {
    const m = mission({ target: 1 });
    const rewards = pending(m, [ev('a', '2026-12-22')]);
    expect(rewards).toHaveLength(1);
    expect(pending(m, [ev('a', '2026-12-22')], rewards)).toEqual([]);
    expect(pending(m, [ev('a', '2026-12-28')], rewards)).toEqual([]);
    expect(missionStatus(m, [ev('a', '2026-12-28')], rewards, none, TODAY).current).toBe(0);
    expect(pending(m, [ev('a', '2026-12-28'), ev('b', '2026-12-28')], rewards)).toHaveLength(1);
  });

  it('una misión única se cobra una sola vez aunque cambien sus fechas', () => {
    const m = mission({ period: 'range', startDate: '2026-12-01', endDate: '2026-12-10', target: 1 });
    const rewards = pending(m, [ev('a', '2026-12-05')]);
    expect(pending({ ...m, startDate: '2026-12-11', endDate: '' }, [ev('b', '2026-12-20')], rewards)).toEqual([]);
    expect(missionStatus(m, [], [], none, TODAY).state).toBe('expired');
    expect(missionStatus({ ...m, startDate: '2027-01-05', endDate: '' }, [], [], none, TODAY).state).toBe('upcoming');
  });

  it('rachas', () => {
    expect(longestStreak(['2026-12-31', '2027-01-01', '2027-01-01', '2027-01-03'])).toBe(2);
    expect(currentStreak(['2026-12-28', '2026-12-27'], TODAY)).toBe(2);
    expect(currentStreak(['2026-12-27'], TODAY)).toBe(0);
  });

  it('niveles globales', () => {
    expect(globalLevel(0)).toMatchObject({ level: 1, into: 0, needed: 100 });
    expect(globalLevel(100)).toMatchObject({ level: 2, into: 0, needed: 200 });
    expect(globalLevel(299).level).toBe(2);
    expect(globalLevel(300).level).toBe(3);
  });
});

describe('libro de recompensas', () => {
  beforeEach(() => Promise.all([core.rewards.clear(), core.missions.clear()]));

  it('dos pestañas a la vez otorgan una sola vez', async () => {
    const r = pending(mission({ target: 1 }), [ev('a', TODAY)]);
    const granted = await Promise.all([grantRewards(r), grantRewards(r)]);
    expect(granted.flat()).toHaveLength(1);
    expect(await core.rewards.count()).toBe(1);
  });

  it('cambiar reglas vuelve a contar desde hoy y el período queda fijo tras una recompensa', async () => {
    const m = mission({ target: 5 });
    await saveMission(m);
    await saveMission({ ...m, name: 'Otro nombre' });
    expect((await core.missions.get('m'))?.activeFrom).toBe('2026-12-01');
    await saveMission({ ...m, target: 1 });
    expect((await core.missions.get('m'))?.activeFrom).not.toBe('2026-12-01');
    await grantRewards(pending(mission({ target: 1 }), [ev('a', TODAY)]));
    await expect(saveMission({ ...m, period: 'daily' })).rejects.toThrow('misión nueva');
  });
});
