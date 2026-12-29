import { formatDay, relativeDay } from '../events/days';
import type { Activity } from '../models/types';
import { useHub } from '../state/HubProvider';
import { AppBadge } from './icons';

export function EventRow({ event }: { event: Activity }) {
  const { apps } = useHub();
  const app = apps.find((a) => a.appId === event.appId);
  return (
    <li className="flex items-center gap-3 py-2">
      <AppBadge icon={app?.icon ?? ''} color={app?.color ?? 1} size={34} />
      <div className="min-w-0 flex-1">
        <p className="wrap-anywhere">{event.description}</p>
        <p className="text-sm text-muted">{[app?.name ?? event.appId, event.category, event.time].filter(Boolean).join(' · ')}</p>
      </div>
    </li>
  );
}

export function Timeline({ events }: { events: Activity[] }) {
  const { today } = useHub();
  const days = [...Map.groupBy(events, (e) => e.day)];
  return (
    <div className="space-y-4">
      {days.map(([day, list]) => (
        <section key={day}>
          <h3 className="flex items-baseline gap-2 border-b border-line pb-1 text-[0.95rem]">
            <span className="first-letter:uppercase">{formatDay(day)}</span>
            <span className="font-sans text-sm font-normal text-muted">{day > today ? 'programado' : relativeDay(day, today)}</span>
          </h3>
          <ul className="divide-y divide-line/60">{list.map((e) => <EventRow key={e.key} event={e} />)}</ul>
        </section>
      ))}
    </div>
  );
}
