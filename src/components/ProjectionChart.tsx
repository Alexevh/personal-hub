import { Area, CartesianGrid, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDay } from '../events/days';
import type { CurvePoint } from '../forecast/forecast';

function Tip({ active, payload }: { active?: boolean; payload?: readonly { payload?: CurvePoint }[] }) {
  const p = payload?.[0]?.payload;
  if (!active || !p) return null;
  return (
    <div className="rounded-sm border border-line bg-raised px-3 py-2 text-sm shadow-lg">
      <p className="font-bold">{formatDay(p.day, "EEEE d 'de' MMMM")}</p>
      {p.value !== null ? <p>{p.value} eventos en los 7 días previos</p> : <p>Se esperan cerca de {Math.round(p.mean!)}, entre {p.range![0]} y {p.range![1]}</p>}
    </div>
  );
}

/** Actividad real (línea continua) y proyectada (línea cortada con su rango). */
export default function ProjectionChart({ points, today, height = 170 }: { points: CurvePoint[]; today: string; height?: number }) {
  return (
    <div style={{ height }} role="img" aria-label={`Eventos por semana. Hoy: ${points.find((p) => p.day === today)?.value ?? 0}. ${points.at(-1)?.mean != null ? `Proyección a dos semanas: cerca de ${Math.round(points.at(-1)!.mean!)}.` : ''}`}>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={points} margin={{ top: 18, right: 14, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeOpacity={0.5} />
          <XAxis dataKey="day" tickFormatter={(d: string) => formatDay(d, 'd MMM')} tickLine={false} axisLine={{ stroke: 'var(--line)' }} tick={{ fill: 'var(--muted)', fontSize: 13 }} minTickGap={36} />
          <YAxis allowDecimals={false} width={28} tickLine={false} axisLine={false} tick={{ fill: 'var(--muted)', fontSize: 13 }} />
          <Tooltip cursor={{ stroke: 'var(--muted)' }} content={<Tip />} />
          <Area dataKey="range" stroke="none" fill="var(--brass)" fillOpacity={0.16} isAnimationActive={false} activeDot={false} />
          <Line dataKey="value" stroke="var(--ink)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <Line dataKey="mean" stroke="var(--brass)" strokeWidth={2} strokeDasharray="6 5" dot={false} isAnimationActive={false} />
          <ReferenceLine x={today} stroke="var(--brass)" strokeOpacity={0.6} label={{ value: 'hoy', position: 'top', fill: 'var(--brass)', fontSize: 13 }} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
