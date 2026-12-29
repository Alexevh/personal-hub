import { Plus, Swords } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { CONDITIONS, MissionCard, PERIODS } from '../components/MissionCard';
import { Button, EmptyState, Field, Meter, Modal, PageHeader, Panel } from '../components/ui';
import { relativeDay, toDay } from '../events/days';
import { missionStatus } from '../missions/engine';
import { globalLevel } from '../missions/level';
import { deleteMission, saveMission } from '../missions/service';
import type { Mission, MissionCondition, MissionPeriod } from '../models/types';
import { newMission } from '../services/demo';
import { errorMessage, useFeedback } from '../state/Feedback';
import { useHub } from '../state/HubProvider';
import { missionSchema } from '../validation/schemas';

const TEMPLATES: { name: string; description: string; appId?: string; patch: Partial<Mission> }[] = [
  { name: 'Entrenar tres veces', description: 'Pesas o karate en tres días distintos de la semana.', appId: 'fitness-tracker', patch: { condition: 'active_days', category: 'entrenamiento, karate', target: 3 } },
  { name: 'Leer cinco días', description: 'Leer en cinco días distintos de la semana.', appId: 'reading-tracker', patch: { condition: 'active_days', target: 5 } },
  { name: 'Pesaje semanal', description: 'Registrar el peso una vez por semana.', appId: 'fitness-tracker', patch: { category: 'peso', target: 1, rewardXp: 20 } },
  { name: 'Tres frentes', description: 'Tener actividad en tres aplicaciones diferentes.', patch: { condition: 'distinct_apps', target: 3 } },
  { name: 'Siete días en marcha', description: 'Mantener la actividad siete días seguidos en el mes.', patch: { condition: 'streak_days', period: 'monthly', target: 7, rewardXp: 150 } },
];

function MissionForm({ initial, isNew, onClose }: { initial: Mission; isNew: boolean; onClose: () => void }) {
  const { apps, activity, rewards } = useHub();
  const { toast } = useFeedback();
  const [m, setM] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<Mission>) => setM((v) => ({ ...v, ...patch }));
  const locked = !isNew && rewards.some((r) => r.missionId === m.id);
  const categories = [...new Set(activity.map((a) => a.category).filter(Boolean))].sort();
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const result = missionSchema.safeParse(m);
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((i) => [String(i.path[0]), i.message])));
      return;
    }
    try {
      await saveMission(result.data);
      toast(isNew ? 'Misión creada.' : 'Misión guardada.');
      onClose();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };
  const number = (v: string) => (v === '' ? Number.NaN : Number(v));
  const shown = (v: number) => (Number.isNaN(v) ? '' : v);
  return (
    <Modal title={isNew ? 'Nueva misión' : 'Editar misión'} onClose={onClose} footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="mission-form">Guardar</Button></>}>
      <form id="mission-form" noValidate onSubmit={submit} className="space-y-4">
        <Field label="Nombre" error={errors.name}>{(p) => <input {...p} className="input" value={m.name} maxLength={80} onChange={(e) => set({ name: e.target.value })} />}</Field>
        <Field label="Descripción" error={errors.description}>{(p) => <input {...p} className="input" value={m.description} maxLength={300} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Condición">{(p) => <select {...p} className="input" value={m.condition} onChange={(e) => set({ condition: e.target.value as MissionCondition })}>{Object.entries(CONDITIONS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}</select>}</Field>
          <Field label="Meta" error={errors.target}>{(p) => <input {...p} type="number" min={1} className="input" value={shown(m.target)} onChange={(e) => set({ target: number(e.target.value) })} />}</Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <Field label="Período" hint={locked ? 'No se puede cambiar porque ya dio recompensas. Duplicala para usar otro.' : m.period === 'weekly' ? 'De lunes a domingo. Se renueva sola.' : undefined}>{(p) => <select {...p} className="input" disabled={locked} value={m.period} onChange={(e) => { const period = e.target.value as MissionPeriod; set({ period, startDate: period === 'range' ? m.startDate || toDay(new Date()) : '', endDate: period === 'range' ? m.endDate : '' }); }}>{Object.entries(PERIODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</Field>
          <Field label="Recompensa (XP)" error={errors.rewardXp}>{(p) => <input {...p} type="number" min={0} className="input" value={shown(m.rewardXp)} onChange={(e) => set({ rewardXp: number(e.target.value) })} />}</Field>
        </div>
        {m.period === 'range' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Desde" error={errors.startDate}>{(p) => <input {...p} type="date" className="input" value={m.startDate} onChange={(e) => set({ startDate: e.target.value })} />}</Field>
            <Field label="Hasta" hint="Vacío: sin fecha límite." error={errors.endDate}>{(p) => <input {...p} type="date" className="input" value={m.endDate} onChange={(e) => set({ endDate: e.target.value })} />}</Field>
          </div>
        )}
        <fieldset>
          <legend className="mb-1 font-medium">Aplicaciones</legend>
          <p className="mb-2 text-sm text-muted">Sin marcar ninguna, cuentan todas las activas.</p>
          <div className="grid gap-1 sm:grid-cols-2">
            {apps.map((a) => (
              <label key={a.appId} className="flex min-h-9 items-center gap-2">
                <input type="checkbox" className="size-4 accent-(--brass)" checked={m.appIds.includes(a.appId)} onChange={(e) => set({ appIds: e.target.checked ? [...m.appIds, a.appId] : m.appIds.filter((x) => x !== a.appId) })} />
                {a.name}
              </label>
            ))}
          </div>
        </fieldset>
        <Field label="Categoría" hint="Opcional. Cuenta solo los eventos de esa categoría, por ejemplo «peso». Podés poner varias separadas por comas." error={errors.category}>{(p) => <input {...p} className="input" list="categories" value={m.category} maxLength={40} onChange={(e) => set({ category: e.target.value })} />}</Field>
        <datalist id="categories">{categories.map((c) => <option key={c} value={c} />)}</datalist>
        {!isNew && <p className="text-sm text-muted">Si cambiás las reglas, los períodos ya cerrados no se recalculan y el XP ganado se conserva.</p>}
      </form>
    </Modal>
  );
}

export function MissionsPage() {
  const { apps, missions, activity, rewards, demoApps, xp, today } = useHub();
  const { confirm, run } = useFeedback();
  const [editing, setEditing] = useState<{ mission: Mission; isNew: boolean } | null>(null);
  const [allRewards, setAllRewards] = useState(false);
  const level = globalLevel(xp);
  const ids = new Set(apps.map((a) => a.appId));
  const create = (patch: Partial<Mission> = {}) => setEditing({ mission: newMission(patch), isNew: true });
  const templates = TEMPLATES.filter((t) => !missions.some((m) => m.name === t.name));
  const remove = async (m: Mission) => {
    if (await confirm({ title: 'Eliminar misión', body: `Se elimina «${m.name}». El XP que ya ganaste con ella se conserva.`, action: 'Eliminar', danger: true })) await run(() => deleteMission(m.id), 'Misión eliminada.');
  };
  return (
    <>
      <PageHeader title="Misiones" actions={<Button variant="primary" icon={Plus} onClick={() => create()}>Nueva misión</Button>}>Desafíos que cruzan tus aplicaciones. El XP global es del hub y no depende del de cada app.</PageHeader>
      <div className="grid items-start gap-6 lg:grid-cols-[1.7fr_1fr]">
        <Panel>
          {missions.length ? (
            <div className="-my-4 divide-y divide-line">
              {missions.map((m) => (
                <MissionCard
                  key={m.id}
                  mission={m}
                  status={missionStatus(m, activity, rewards, demoApps, today)}
                  actions={{
                    onEdit: () => setEditing({ mission: m, isNew: false }),
                    onToggle: () => void run(() => saveMission({ ...m, enabled: !m.enabled }), m.enabled ? 'Misión en pausa.' : 'Misión reactivada.'),
                    onDuplicate: () => create({ ...m, ...newMissionIdentity(), name: `${m.name} (copia)`.slice(0, 80) }),
                    onDelete: () => void remove(m),
                  }}
                />
              ))}
            </div>
          ) : (
            <EmptyState icon={Swords} title="Elegí tu primera misión">Empezá con una de las sugeridas o creá la tuya. El progreso sale de los eventos que publican tus aplicaciones.</EmptyState>
          )}
        </Panel>
        <div className="space-y-6">
          <Panel title={`Nivel ${level.level}, ${level.rank}`}>
            <Meter value={level.into} max={level.needed} label="Experiencia global" />
            <p className="mt-2 text-muted">{xp.toLocaleString('es')} XP en total. Faltan {level.needed - level.into} para el nivel {level.level + 1}.</p>
          </Panel>
          {templates.length > 0 && (
            <Panel title="Misiones sugeridas">
              <ul className="-my-2 divide-y divide-line">
                {templates.map((t) => (
                  <li key={t.name}>
                    <button type="button" className="flex w-full items-center justify-between gap-3 py-2.5 text-left hover:text-brass" onClick={() => create({ name: t.name, description: t.description, ...t.patch, appIds: t.appId && ids.has(t.appId) ? [t.appId] : [] })}>
                      <span><span className="font-medium">{t.name}</span><span className="block text-sm text-muted">{t.description}</span></span>
                      <Plus size={18} className="shrink-0" aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </Panel>
          )}
          <Panel title="Recompensas">
            {rewards.length ? (
              <ul className="-my-2 divide-y divide-line">
                {(allRewards ? rewards : rewards.slice(0, 6)).map((r) => (
                  <li key={r.key} className="flex justify-between gap-3 py-2"><span className="min-w-0"><span className="wrap-anywhere">{r.missionName}</span><span className="block text-sm text-muted">{relativeDay(toDay(new Date(r.awardedAt)), today)}</span></span><span className="shrink-0 font-bold text-brass">+{r.xp} XP</span></li>
                ))}
              </ul>
            ) : <p className="text-muted">Al cumplir una misión, la recompensa queda registrada acá una sola vez por período.</p>}
            {rewards.length > 6 && <Button variant="ghost" className="mt-3 w-full" onClick={() => setAllRewards(!allRewards)}>{allRewards ? 'Mostrar menos' : `Ver las ${rewards.length}`}</Button>}
          </Panel>
        </div>
      </div>
      {editing && <MissionForm key={editing.mission.id} initial={editing.mission} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </>
  );
}

/** Una copia es una misión nueva: identidad y fecha de inicio propias. */
function newMissionIdentity(): Pick<Mission, 'id' | 'activeFrom' | 'createdAt' | 'updatedAt' | 'enabled'> {
  const { id, activeFrom, createdAt, updatedAt, enabled } = newMission();
  return { id, activeFrom, createdAt, updatedAt, enabled };
}
