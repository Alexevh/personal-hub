import { Scroll } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AppFilter } from '../components/AppFilter';
import { Timeline } from '../components/Timeline';
import { Button, EmptyState, PageHeader, Panel, Segmented } from '../components/ui';
import { shiftDay } from '../events/days';
import { useHub } from '../state/HubProvider';

const PAGE = 50;

export function ActivityPage() {
  const { activeApps, activity, discarded, today } = useHub();
  const wanted = useSearchParams()[0].get('app');
  const [selected, setSelected] = useState<string[] | null>(() => (activeApps.some((a) => a.appId === wanted) ? [wanted!] : null));
  const [days, setDays] = useState(30);
  const [limit, setLimit] = useState(PAGE);
  const from = days ? shiftDay(today, 1 - days) : '';
  const events = activity.filter((a) => a.day >= from && (!selected || selected.includes(a.appId)));
  return (
    <>
      <PageHeader title="Actividad">Todo lo que publicaron tus aplicaciones, en una sola línea de tiempo.</PageHeader>
      <div className="mb-5 flex flex-wrap items-center gap-3">
        <Segmented label="Período" value={days} onChange={(v) => { setDays(v); setLimit(PAGE); }} options={[{ value: 1, label: 'Hoy' }, { value: 7, label: '7 días' }, { value: 30, label: '30 días' }, { value: 365, label: 'Un año' }, { value: 0, label: 'Todo' }]} />
        <AppFilter apps={activeApps} selected={selected} onChange={(v) => { setSelected(v); setLimit(PAGE); }} />
      </div>
      <Panel>
        {events.length ? <Timeline events={events.slice(0, limit)} /> : (
          <EmptyState icon={Scroll} title="No hay eventos con estos filtros">
            {activity.length ? 'Probá con un período más largo u otra aplicación.' : 'Los eventos aparecen cuando una aplicación integrada los publica en este navegador.'}
          </EmptyState>
        )}
        {events.length > limit && <div className="mt-5 text-center"><Button onClick={() => setLimit(limit + PAGE)}>Mostrar más ({events.length - limit})</Button></div>}
      </Panel>
      {discarded > 0 && <p className="mt-3 text-sm text-muted">Se ignoraron {discarded} registros que no cumplen el protocolo.</p>}
    </>
  );
}
