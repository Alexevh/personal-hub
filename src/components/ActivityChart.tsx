import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { DayBucket } from '../events/activity';
import type { AppView } from '../state/HubProvider';

export interface ChartRow extends DayBucket {
  label: string;
}

interface TipProps {
  active?: boolean;
  payload?: readonly { payload?: ChartRow }[];
  apps: AppView[];
}
function ChartTip({ active, payload, apps }: TipProps) {
  const row = payload?.[0]?.payload;
  if (!active || !row) return null;
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 text-sm shadow-lg">
      <p className="font-bold">{row.label}</p>
      {apps.filter((a) => row.byApp[a.appId]).map((a) => (
        <p key={a.appId} className="flex items-center gap-2">
          <span className="size-2.5 rounded-sm" style={{ background: `var(--c${a.color})` }} aria-hidden />
          {a.name}: {row.byApp[a.appId]}
        </p>
      ))}
      <p className="text-muted">{row.total === 1 ? '1 evento' : `${row.total} eventos`}</p>
    </div>
  );
}

/** Eventos por período, apilados por app. El color es el de la app en todo el hub. */
export default function ActivityChart({ rows, apps, height = 220 }: { rows: ChartRow[]; apps: AppView[]; height?: number }) {
  // El orden de la paleta mantiene distinguibles los colores contiguos.
  const present = apps.filter((a) => rows.some((r) => r.byApp[a.appId])).sort((a, b) => a.color - b.color);
  return (
    <div>
      <ul className="mb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Referencias">
        {present.map((a) => (
          <li key={a.appId} className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm" style={{ background: `var(--c${a.color})` }} aria-hidden />{a.name}</li>
        ))}
      </ul>
      <div style={{ height }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="label" tickLine={false} axisLine={{ stroke: 'var(--line)' }} tick={{ fill: 'var(--muted)', fontSize: 13 }} minTickGap={12} />
            <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
            <Tooltip cursor={{ fill: 'var(--raised)' }} content={<ChartTip apps={present} />} />
            {present.map((a) => (
              <Bar key={a.appId} dataKey={(r: ChartRow) => r.byApp[a.appId] ?? 0} name={a.name} stackId="a" fill={`var(--c${a.color})`} stroke="var(--surface)" strokeWidth={2} maxBarSize={30} radius={3} isAnimationActive={false} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="text-muted hover:text-ink">Ver como tabla</summary>
        <div className="mt-2 max-h-64 overflow-auto">
          <table className="w-full text-left">
            <thead><tr><th className="pr-3">Período</th>{present.map((a) => <th key={a.appId} className="pr-3">{a.name}</th>)}<th>Total</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.day} className="border-t border-line tabular-nums"><td className="pr-3">{r.label}</td>{present.map((a) => <td key={a.appId}>{r.byApp[a.appId] ?? 0}</td>)}<td>{r.total}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
