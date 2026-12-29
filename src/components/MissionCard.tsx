import { Check, Copy, Pause, Pencil, Play, Trash2 } from 'lucide-react';
import { daysBetween, formatDay } from '../events/days';
import type { MissionState, MissionStatus } from '../missions/engine';
import type { Mission, MissionCondition } from '../models/types';
import { useHub } from '../state/HubProvider';
import { DemoTag } from './AppCard';
import { IconButton, Meter } from './ui';

export const CONDITIONS: Record<MissionCondition, { label: string; unit: string }> = {
  event_count: { label: 'Cantidad de eventos', unit: 'eventos' },
  active_days: { label: 'Días con actividad', unit: 'días' },
  distinct_apps: { label: 'Aplicaciones diferentes', unit: 'aplicaciones' },
  streak_days: { label: 'Días seguidos', unit: 'días seguidos' },
};
export const PERIODS = { daily: 'Cada día', weekly: 'Cada semana', monthly: 'Cada mes', range: 'Una sola vez' };
const STATES: Record<MissionState, string> = { active: 'En curso', completed: 'Cumplida', paused: 'En pausa', upcoming: 'Por empezar', expired: 'Vencida' };

function deadline(status: MissionStatus, today: string): string {
  if (status.state === 'upcoming') return `empieza el ${formatDay(status.span.start, 'd MMM')}`;
  if (status.state !== 'active' || status.span.end.startsWith('9999')) return '';
  const left = daysBetween(today, status.span.end);
  return left === 0 ? 'termina hoy' : left === 1 ? 'queda 1 día' : `quedan ${left} días`;
}

interface Actions {
  onEdit: () => void;
  onToggle: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

export function MissionCard({ mission, status, actions }: { mission: Mission; status: MissionStatus; actions?: Actions }) {
  const { apps, today } = useHub();
  const names = mission.appIds.map((id) => apps.find((a) => a.appId === id)?.name ?? id);
  const done = status.state === 'completed';
  const shown = Math.min(status.current, status.target);
  return (
    <article className={`flex flex-col py-4 ${status.state === 'paused' || status.state === 'expired' ? 'opacity-70' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-lg leading-tight wrap-anywhere">{mission.name} {mission.isDemo && <DemoTag />}</h3>
          {mission.description && <p className="text-muted">{mission.description}</p>}
        </div>
        <span className="shrink-0 font-bold text-brass">+{mission.rewardXp} XP</span>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex-1"><Meter value={shown} max={status.target} label={`Progreso de ${mission.name}`} color={done ? 'var(--verdigris)' : undefined} /></div>
        <span className="text-sm tabular-nums">{shown} de {status.target} {CONDITIONS[mission.condition].unit}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          <span className={done ? 'font-bold text-verdigris' : 'text-ink'}>{done && <Check size={14} className="mr-0.5 inline" aria-hidden />}{STATES[status.state]}</span>
          {' · '}
          {[PERIODS[mission.period], deadline(status, today), names.length ? names.join(', ') : 'Todas las apps', mission.category && `categoría «${mission.category}»`, actions && status.timesCompleted > 1 && `cumplida ${status.timesCompleted} veces`].filter(Boolean).join(' · ')}
        </p>
        {actions && (
          <div className="ml-auto flex">
            <IconButton label={mission.enabled ? 'Pausar' : 'Reactivar'} icon={mission.enabled ? Pause : Play} onClick={actions.onToggle} />
            <IconButton label="Editar" icon={Pencil} onClick={actions.onEdit} />
            <IconButton label="Duplicar" icon={Copy} onClick={actions.onDuplicate} />
            <IconButton label="Eliminar" icon={Trash2} onClick={actions.onDelete} />
          </div>
        )}
      </div>
    </article>
  );
}
