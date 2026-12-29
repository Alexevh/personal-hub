import type { AppView } from '../state/HubProvider';

/** `null` = todas. */
export function AppFilter({ apps, selected, onChange }: { apps: AppView[]; selected: string[] | null; onChange: (value: string[] | null) => void }) {
  if (apps.length < 2) return null;
  const toggle = (id: string) => {
    const next = selected?.includes(id) ? selected.filter((x) => x !== id) : [...(selected ?? []), id];
    onChange(next.length ? next : null);
  };
  const chip = (on: boolean) => `inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-[0.95rem] ${on ? 'border-brass bg-raised text-ink' : 'border-line text-muted hover:text-ink'}`;
  return (
    <div role="group" aria-label="Filtrar por aplicación" className="flex flex-wrap gap-1.5">
      <button type="button" aria-pressed={!selected} onClick={() => onChange(null)} className={chip(!selected)}>Todas</button>
      {apps.map((a) => (
        <button key={a.appId} type="button" aria-pressed={!!selected?.includes(a.appId)} onClick={() => toggle(a.appId)} className={chip(!!selected?.includes(a.appId))}>
          <span className="size-2.5 rounded-full" style={{ background: `var(--c${a.color})` }} aria-hidden />
          {a.name}
        </button>
      ))}
    </div>
  );
}
