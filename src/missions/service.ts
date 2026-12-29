import { core } from '../db/core';
import { toDay } from '../events/days';
import type { Mission, Reward } from '../models/types';
import { missionSchema } from '../validation/schemas';

/** Asienta recompensas. La transacción y la clave única evitan duplicados aunque haya dos pestañas abiertas. */
export async function grantRewards(candidates: Reward[]): Promise<Reward[]> {
  if (!candidates.length) return [];
  return core.transaction('rw', core.rewards, async () => {
    const existing = await core.rewards.bulkGet(candidates.map((c) => c.key));
    const fresh = candidates.filter((_, i) => !existing[i]);
    await core.rewards.bulkAdd(fresh);
    return fresh;
  });
}

const RULES = ['condition', 'target', 'category', 'period', 'startDate', 'endDate'] as const;

/** Cambiar las reglas o reactivar una misión no cobra períodos pasados: vuelve a contar desde hoy. */
export async function saveMission(draft: Mission): Promise<void> {
  const mission = missionSchema.parse(draft);
  await core.transaction('rw', core.missions, core.rewards, async () => {
    const previous = await core.missions.get(mission.id);
    if (previous) {
      if (previous.period !== mission.period && (await core.rewards.where('missionId').equals(mission.id).count())) {
        throw new Error('Esta misión ya dio recompensas: para usar otro período, creá una misión nueva.');
      }
      const changed =
        RULES.some((k) => previous[k] !== mission[k]) ||
        [...previous.appIds].sort().join() !== [...mission.appIds].sort().join() ||
        (mission.enabled && !previous.enabled);
      mission.activeFrom = changed ? toDay(new Date()) : previous.activeFrom;
      mission.createdAt = previous.createdAt;
    }
    mission.updatedAt = new Date().toISOString();
    await core.missions.put(mission);
  });
}

/** El XP ya ganado queda en el libro. */
export const deleteMission = (id: string) => core.missions.delete(id);
