import { addMonths, endOfMonth, endOfWeek, parseISO, startOfMonth, startOfWeek } from 'date-fns';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { AppFilter } from '../components/AppFilter';
import { EventRow } from '../components/Timeline';
import { Button, IconButton, PageHeader, Panel, Segmented } from '../components/ui';
import { bucketByDay, currentStreak, longestStreak, type DayBucket } from '../events/activity';
import { dayRange, formatDay, shiftDay, toDay } from '../events/days';
import { useHub } from '../state/HubProvider';

const WEEK = { weekStartsOn: 1 } as const;

export function CalendarPage() {
  const { activeApps, activity, today } = useHub();
  const [view, setView] = useState<'month' | 'week'>('month');
  const [day, setDay] = useState(today);
  const [selected, setSelected] = useState<string[] | null>(null);

  const date = parseISO(day);
  const first = view === 'month' ? startOfMonth(date) : startOfWeek(date, WEEK);
  const last = view === 'month' ? endOfMonth(date) : endOfWeek(date, WEEK);
  const [from, to] = [toDay(first), toDay(last)];
  const events = activity.filter((a) => !selected || selected.includes(a.appId));
  const cells = bucketByDay(events, dayRange(toDay(startOfWeek(first, WEEK)), toDay(endOfWeek(last, WEEK))));
  const elapsed = cells.filter((c) => c.day >= from && c.day <= to && c.day <= today);
  const active = elapsed.filter((c) => c.total).length;
  const past = events.filter((e) => e.day <= today).map((e) => e.day);
  const ofDay = events.filter((e) => e.day === day);
  const move = (step: -1 | 1) => setDay(view === 'month' ? toDay(addMonths(date, step)) : shiftDay(day, 7 * step));
  const title = view === 'month' ? formatDay(day, 'MMMM yyyy') : `${formatDay(from, 'd MMM')} al ${formatDay(to, 'd MMM yyyy')}`;

  const cell = (c: DayBucket) => {
    const outside = view === 'month' && (c.day < from || c.day > to);
    const present = activeApps.filter((a) => c.byApp[a.appId]);
    const label = `${formatDay(c.day)}: ${c.total ? `${c.total === 1 ? '1 evento' : `${c.total} eventos`}, ${present.map((a) => a.name).join(', ')}` : 'sin actividad'}`;
    return (
      <button
        key={c.day}
        type="button"
        aria-label={label}
        aria-pressed={c.day === day}
        onClick={() => setDay(c.day)}
        className={`flex min-w-0 flex-col gap-1 rounded-sm border p-1.5 text-left transition sm:p-2 ${view === 'week' ? 'min-h-32 sm:min-h-56' : 'min-h-16 sm:min-h-20'} ${c.day === day ? 'border-brass' : 'border-transparent hover:border-line'} ${c.total ? 'bg-raised' : 'bg-bg/60'} ${outside ? 'opacity-40' : ''}`}
      >
        <span className="flex w-full justify-between text-sm">
          <span className={c.day === today ? 'rounded bg-brass-fill px-1 font-bold text-on-brass' : c.total ? 'font-bold' : 'text-muted'}>{Number(c.day.slice(8))}</span>
          {c.total > 1 && <span className="hidden text-muted tabular-nums sm:inline">{c.total}</span>}
        </span>
        {view === 'month' ? (
          <span className="flex flex-wrap gap-1">{present.map((a) => <span key={a.appId} className="h-1.5 w-3 rounded-full sm:w-5" style={{ background: `var(--c${a.color})` }} />)}</span>
        ) : (
          present.map((a) => (
            <span key={a.appId} className="flex min-w-0 items-center gap-1.5 text-sm">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: `var(--c${a.color})` }} />
              <span className="hidden truncate sm:inline">{a.name}</span>
              <span className="text-muted">{c.byApp[a.appId]}</span>
            </span>
          ))
        )}
      </button>
    );
  };

  return (
    <>
      <PageHeader title="Calendario" actions={<Segmented label="Vista" value={view} onChange={setView} options={[{ value: 'month', label: 'Mes' }, { value: 'week', label: 'Semana' }]} />}>Tu constancia, día por día. Cada color es una aplicación.</PageHeader>
      <div className="mb-5"><AppFilter apps={activeApps} selected={selected} onChange={setSelected} /></div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.9fr_1fr]">
        <Panel>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-xl first-letter:uppercase">{title}</h2>
            <div className="flex items-center">
              <IconButton label={view === 'month' ? 'Mes anterior' : 'Semana anterior'} icon={ChevronLeft} onClick={() => move(-1)} />
              <Button variant="ghost" onClick={() => setDay(today)}>Hoy</Button>
              <IconButton label={view === 'month' ? 'Mes siguiente' : 'Semana siguiente'} icon={ChevronRight} onClick={() => move(1)} />
            </div>
          </div>
          <div className="grid grid-cols-7 gap-1" aria-hidden>{cells.slice(0, 7).map((c) => <span key={c.day} className="px-1.5 text-sm text-muted">{formatDay(c.day, 'EEE')}</span>)}</div>
          <div className="mt-1 grid grid-cols-7 gap-1">{cells.map(cell)}</div>
        </Panel>
        <div className="space-y-6">
          <Panel title={view === 'month' ? 'Constancia del mes' : 'Constancia de la semana'}>
            <dl className="grid grid-cols-2 gap-4">
              {([['Días activos', active], ['Sin actividad', elapsed.length - active], ['Racha actual', currentStreak(past, today)], ['Mejor racha', longestStreak(past)]] as const).map(([k, v]) => (
                <div key={k}><dt className="text-sm text-muted">{k}</dt><dd className="font-display text-2xl font-bold">{v}</dd></div>
              ))}
            </dl>
          </Panel>
          <Panel>
            <h2 className="mb-2 text-xl first-letter:uppercase">{formatDay(day)}</h2>
            {ofDay.length ? <ul className="divide-y divide-line/60">{ofDay.map((e) => <EventRow key={e.key} event={e} />)}</ul> : <p className="text-muted">{day > today ? 'Todavía no llegó.' : 'Sin actividad registrada.'}</p>}
          </Panel>
        </div>
      </div>
    </>
  );
}
