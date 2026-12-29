import { getISODay, parseISO, startOfWeek } from 'date-fns';
import { ChartColumn } from 'lucide-react';
import { useState } from 'react';
import ActivityChart, { type ChartRow } from '../components/ActivityChart';
import { AppBadge } from '../components/icons';
import { EmptyState, Meter, PageHeader, Panel, Segmented } from '../components/ui';
import { bucketByDay } from '../events/activity';
import { dayRange, formatDay, relativeDay, shiftDay, toDay } from '../events/days';
import { useHub } from '../state/HubProvider';

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];
const mondayOf = (day: string) => toDay(startOfWeek(parseISO(day), { weekStartsOn: 1 }));

/** Junta los días en semanas cuando el período es largo, para que las barras sigan siendo legibles. */
function chartRows(buckets: ReturnType<typeof bucketByDay>, weekly: boolean): ChartRow[] {
  if (!weekly) return buckets.map((b) => ({ ...b, label: formatDay(b.day, 'd MMM') }));
  const weeks = new Map<string, ChartRow>();
  for (const b of buckets) {
    const day = mondayOf(b.day);
    const row = weeks.get(day) ?? { day, total: 0, byApp: {}, label: `Sem. ${formatDay(day, 'd MMM')}` };
    row.total += b.total;
    for (const [id, n] of Object.entries(b.byApp)) row.byApp[id] = (row.byApp[id] ?? 0) + n;
    weeks.set(day, row);
  }
  return [...weeks.values()];
}

export default function StatsPage() {
  const { activeApps, activity, rewards, today } = useHub();
  const [days, setDays] = useState(30);
  const from = shiftDay(today, 1 - days);
  const events = activity.filter((a) => a.day >= from && a.day <= today);
  const buckets = bucketByDay(events, dayRange(from, today));
  const activeDays = buckets.filter((b) => b.total).length;
  const xp = rewards.filter((r) => toDay(parseISO(r.awardedAt)) >= from).reduce((s, r) => s + r.xp, 0);
  const byWeekday = WEEKDAYS.map((name, i) => ({ name, total: events.filter((e) => getISODay(parseISO(e.day)) === i + 1).length }));
  const topWeekday = Math.max(1, ...byWeekday.map((w) => w.total));
  const heat = bucketByDay(activity, dayRange(shiftDay(mondayOf(today), -25 * 7), today));
  const published = activeApps.filter((a) => Object.keys(a.manifest?.stats ?? {}).length || a.manifest?.goals?.length);
  const figures = [['Eventos', events.length], ['Días activos', `${activeDays} de ${days}`], ['Apps con actividad', new Set(events.map((e) => e.appId)).size], ['XP global ganado', xp]] as const;

  return (
    <>
      <PageHeader title="Estadísticas" actions={<Segmented label="Período" value={days} onChange={setDays} options={[{ value: 30, label: '30 días' }, { value: 90, label: '90 días' }, { value: 365, label: 'Un año' }]} />}>Cuenta eventos, no niveles: cada app tiene su propia escala y no se comparan entre sí.</PageHeader>
      {!activity.length ? (
        <Panel><EmptyState icon={ChartColumn} title="Todavía no hay datos para medir">Las estadísticas se arman con los eventos que publican tus aplicaciones integradas.</EmptyState></Panel>
      ) : (
        <div className="space-y-6">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            {figures.map(([k, v]) => <div key={k} className="border-t border-line pt-2"><dt className="text-sm text-muted">{k}</dt><dd className="font-display text-3xl font-bold">{v}</dd></div>)}
          </dl>
          <Panel title={days > 31 ? 'Eventos por semana' : 'Eventos por día'}><ActivityChart rows={chartRows(buckets, days > 31)} apps={activeApps} height={260} /></Panel>
          <div className="grid items-start gap-6 lg:grid-cols-2">
            <Panel title="Últimas 26 semanas">
              <div className="overflow-x-auto">
                <div className="grid w-max grid-flow-col grid-rows-7 gap-[3px]" role="img" aria-label={`Mapa de constancia: ${heat.filter((b) => b.total).length} días activos en 26 semanas`}>
                  {heat.map((b) => <span key={b.day} title={`${formatDay(b.day, 'd MMM yyyy')}: ${b.total}`} className="size-3.5 rounded-[3px]" style={{ background: b.total ? `color-mix(in srgb, var(--verdigris) ${Math.min(4, b.total) * 25}%, var(--line))` : 'var(--line)' }} />)}
                </div>
              </div>
              <p className="mt-3 text-sm text-muted">Una columna por semana, de lunes a domingo. Más intenso significa más eventos.</p>
            </Panel>
            <Panel title="Por día de la semana">
              <ul className="space-y-2">
                {byWeekday.map((w) => <li key={w.name} className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3"><span>{w.name}</span><Meter value={w.total} max={topWeekday} label={w.name} color="var(--verdigris)" /><span className="text-right tabular-nums">{w.total}</span></li>)}
              </ul>
            </Panel>
          </div>
          {published.length > 0 && (
            <Panel title="Lo que informa cada aplicación">
              <div className="grid gap-x-8 gap-y-6 md:grid-cols-2">
                {published.map((a) => (
                  <section key={a.appId}>
                    <h3 className="mb-2 flex items-center gap-2 text-lg"><AppBadge icon={a.icon} color={a.color} size={30} />{a.name}</h3>
                    <dl>{Object.entries(a.manifest?.stats ?? {}).map(([k, v]) => <div key={k} className="flex justify-between gap-4 border-t border-line py-1.5"><dt className="text-muted">{k}</dt><dd className="text-right font-medium wrap-anywhere">{typeof v === 'number' ? v.toLocaleString('es') : v}</dd></div>)}</dl>
                    {a.manifest?.goals?.map((g) => (
                      <div key={g.id} className="border-t border-line py-2">
                        <div className="mb-1 flex justify-between gap-3"><span>{g.name}{g.completed && <span className="text-verdigris"> (completado)</span>}</span><span className="shrink-0 text-muted tabular-nums">{g.current.toLocaleString('es')} de {g.target.toLocaleString('es')} {g.unit}</span></div>
                        <Meter value={g.completed ? 1 : g.current} max={g.completed ? 1 : g.target} label={g.name} color={`var(--c${a.color})`} />
                      </div>
                    ))}
                    <p className="border-t border-line pt-1.5 text-sm text-muted">Publicado {relativeDay(toDay(parseISO(a.manifest!.lastUpdated)), today)}</p>
                  </section>
                ))}
              </div>
            </Panel>
          )}
        </div>
      )}
    </>
  );
}
