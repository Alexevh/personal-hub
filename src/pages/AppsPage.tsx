import { ArrowDown, ArrowUp, LayoutGrid, Moon as MoonIcon, Pencil, Plus, Power, Radar, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import type { StoredManifest } from '../../packages/hub-client/src/schema';
import { ConnectionTag, DemoTag } from '../components/AppCard';
import { AppBadge, AppGlyph, ICONS } from '../components/icons';
import { Button, EmptyState, Field, IconButton, Modal, PageHeader, Panel } from '../components/ui';
import type { ColorSlot, HubApp, Moon } from '../models/types';
import { deleteApp, freeColor, moveApp, newApp, saveApp, slugify, SUGGESTED_APPS } from '../services/apps';
import { errorMessage, useFeedback } from '../state/Feedback';
import { useHub, type AppView } from '../state/HubProvider';
import { appSchema, MAX_MOONS } from '../validation/schemas';

const COLORS = ['Azul', 'Naranja', 'Esmeralda', 'Ámbar', 'Rosa', 'Verde', 'Violeta', 'Rojo'];

function AppForm({ initial, isNew, onClose }: { initial: HubApp; isNew: boolean; onClose: () => void }) {
  const { toast } = useFeedback();
  const [app, setApp] = useState(initial);
  const [ownId, setOwnId] = useState(Boolean(initial.appId));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = (patch: Partial<HubApp>) => setApp((v) => ({ ...v, ...patch }));
  const moons = app.moons ?? [];
  const setMoon = (at: number, patch: Partial<Moon>) => set({ moons: moons.map((m, i) => (i === at ? { ...m, ...patch } : m)) });
  const isEmoji = !ICONS[app.icon] && !/^[\w-]*$/.test(app.icon);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const result = appSchema.safeParse({ ...app, moons: moons.length ? moons : undefined });
    if (!result.success) {
      setErrors(Object.fromEntries(result.error.issues.map((i) => [i.path.join('.'), i.message])));
      return;
    }
    try {
      await saveApp(result.data, isNew);
      toast(isNew ? 'Aplicación agregada.' : 'Cambios guardados.');
      onClose();
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };
  return (
    <Modal title={isNew ? 'Agregar aplicación' : `Editar ${initial.name}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="app-form">Guardar</Button></>}>
      <form id="app-form" noValidate onSubmit={submit} className="space-y-4">
        <Field label="Nombre" error={errors.name}>{(p) => <input {...p} className="input" value={app.name} maxLength={80} onChange={(e) => set({ name: e.target.value, ...(isNew && !ownId ? { appId: slugify(e.target.value) } : {}) })} />}</Field>
        <Field label="Dirección" hint="Se abre en una pestaña nueva." error={errors.url}>{(p) => <input {...p} type="url" className="input" placeholder="https://usuario.github.io/mi-app/" value={app.url} onChange={(e) => set({ url: e.target.value.trim() })} />}</Field>
        <Field label="Descripción" error={errors.description}>{(p) => <textarea {...p} rows={2} className="input" maxLength={300} value={app.description} onChange={(e) => set({ description: e.target.value })} />}</Field>
        <Field label="Identificador" hint={isNew ? 'Tiene que ser igual al appId que publica la aplicación. Después no se puede cambiar.' : 'Vincula esta ficha con lo que publica la aplicación. No se puede cambiar.'} error={errors.appId}>{(p) => <input {...p} className="input" disabled={!isNew} value={app.appId} onChange={(e) => { setOwnId(true); set({ appId: e.target.value }); }} />}</Field>
        <fieldset>
          <legend className="font-medium">Lunas</legend>
          <p className="mb-2 text-sm text-muted">Páginas asociadas a esta aplicación. Son enlaces: no suman puntos ni actividad.</p>
          {moons.map((m, i) => (
            <div key={i} className="mb-3 flex items-start gap-2">
              <div className="grid min-w-0 flex-1 gap-2 sm:grid-cols-[9rem_1fr]">
                <Field label={`Luna ${i + 1}`} error={errors[`moons.${i}.name`]}>{(p) => <input {...p} className="input" placeholder="Galería" maxLength={24} value={m.name} onChange={(e) => setMoon(i, { name: e.target.value })} />}</Field>
                <Field label={`Enlace de la luna ${i + 1}`} error={errors[`moons.${i}.url`]}>{(p) => <input {...p} type="url" className="input" placeholder="https://" value={m.url} onChange={(e) => setMoon(i, { url: e.target.value.trim() })} />}</Field>
              </div>
              <IconButton label={`Quitar la luna ${i + 1}`} icon={Trash2} className="mt-7" onClick={() => set({ moons: moons.filter((_, at) => at !== i) })} />
            </div>
          ))}
          {moons.length < MAX_MOONS && <Button icon={MoonIcon} onClick={() => set({ moons: [...moons, { name: '', url: '' }] })}>Agregar luna</Button>}
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-medium">Icono</legend>
          <div className="grid grid-cols-7 gap-1 sm:grid-cols-12">
            {Object.keys(ICONS).map((name) => (
              <button key={name} type="button" aria-label={name} aria-pressed={app.icon === name} onClick={() => set({ icon: name })} className={`grid aspect-square place-items-center rounded-lg border ${app.icon === name ? 'border-brass bg-raised' : 'border-transparent text-muted hover:text-ink'}`}><AppGlyph icon={name} /></button>
            ))}
          </div>
          <label className="mt-2 flex items-center gap-2 text-sm text-muted">O un emoji <input className="input w-20 text-center" value={isEmoji ? app.icon : ''} maxLength={8} onChange={(e) => set({ icon: e.target.value || 'compass' })} /></label>
        </fieldset>
        <fieldset>
          <legend className="mb-2 font-medium">Color</legend>
          <div className="flex flex-wrap gap-2">
            {COLORS.map((name, i) => <button key={name} type="button" aria-label={name} aria-pressed={app.color === i + 1} onClick={() => set({ color: (i + 1) as ColorSlot })} className={`size-9 rounded-full border-4 ${app.color === i + 1 ? 'border-ink' : 'border-surface'}`} style={{ background: `var(--c${i + 1})` }} />)}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

export function AppsPage() {
  const { apps, detected } = useHub();
  const { confirm, run } = useFeedback();
  const [editing, setEditing] = useState<{ app: HubApp; isNew: boolean } | null>(null);
  const missing = SUGGESTED_APPS.filter((s) => !apps.some((a) => a.appId === s.appId));
  const add = (app: HubApp) => setEditing({ app: { ...app, order: Date.now() }, isNew: true });
  const fromManifest = (m: StoredManifest) => newApp({ appId: m.appId, name: m.appName, description: m.appDescription, url: m.appUrl, icon: m.icon, color: freeColor(apps) });
  // El formulario trabaja sobre la ficha guardada, sin los datos calculados de la vista.
  const record = ({ connection: _c, manifest: _m, ...app }: AppView): HubApp => app;
  const remove = async (app: AppView) => {
    const body = <><p>«{app.name}» deja de aparecer en el hub.</p><p className="mt-2 text-muted">Sus datos no se tocan: la aplicación sigue funcionando igual en su dirección, y podés volver a agregarla cuando quieras.</p></>;
    if (await confirm({ title: 'Quitar del hub', body, action: 'Quitar', danger: true })) await run(() => deleteApp(app.appId), 'Aplicación quitada del hub.');
  };
  return (
    <>
      <PageHeader title="Aplicaciones" actions={<Button variant="primary" icon={Plus} onClick={() => add(newApp({ appId: '', color: freeColor(apps) }))}>Agregar aplicación</Button>}>Qué aparece en tu centro de control y cómo. Nada de lo que hagas acá modifica los datos de las aplicaciones.</PageHeader>
      <div className="space-y-6">
        {detected.length > 0 && (
          <Panel title="Detectadas en este navegador">
            <ul className="-my-2 divide-y divide-line">
              {detected.map((m) => (
                <li key={m.appId} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <span className="flex min-w-0 items-center gap-3"><Radar size={20} className="shrink-0 text-verdigris" aria-hidden /><span className="min-w-0"><span className="font-medium">{m.appName}</span><span className="block text-sm text-muted wrap-anywhere">{m.appUrl}</span></span></span>
                  <Button icon={Plus} onClick={() => add(fromManifest(m))}>Agregar</Button>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        <Panel>
          {apps.length ? (
            <ul className="-my-3 divide-y divide-line">
              {apps.map((a, i) => (
                <li key={a.appId} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-3">
                  <div className={`flex min-w-60 flex-1 items-center gap-3 ${a.enabled ? '' : 'opacity-60'}`}>
                    <AppBadge icon={a.icon} color={a.color} />
                    <div className="min-w-0"><p className="font-medium wrap-anywhere">{a.name} {a.isDemo && <DemoTag />}</p><p className="text-sm text-muted wrap-anywhere">{a.url}</p><ConnectionTag state={a.connection} /></div>
                  </div>
                  <div className="flex">
                    <IconButton label="Subir" icon={ArrowUp} disabled={i === 0} onClick={() => void run(() => moveApp(apps, a.appId, -1))} />
                    <IconButton label="Bajar" icon={ArrowDown} disabled={i === apps.length - 1} onClick={() => void run(() => moveApp(apps, a.appId, 1))} />
                    <IconButton label={a.enabled ? 'Desactivar' : 'Activar'} icon={Power} className={a.enabled ? 'text-verdigris' : ''} onClick={() => void run(() => saveApp({ ...record(a), enabled: !a.enabled }, false), a.enabled ? `${a.name} desactivada.` : `${a.name} activada.`)} />
                    <IconButton label="Editar" icon={Pencil} onClick={() => setEditing({ app: record(a), isNew: false })} />
                    <IconButton label="Quitar" icon={Trash2} onClick={() => void remove(a)} />
                  </div>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={LayoutGrid} title="No hay aplicaciones registradas">Agregá una con su dirección. No necesita estar integrada para funcionar como acceso directo.</EmptyState>}
        </Panel>
        {missing.length > 0 && (
          <Panel title="Tus otras aplicaciones publicadas">
            <div className="flex flex-wrap gap-2">{missing.map((s) => <Button key={s.appId} icon={Plus} onClick={() => add(s)}>{s.name}</Button>)}</div>
          </Panel>
        )}
      </div>
      {editing && <AppForm initial={editing.app} isNew={editing.isNew} onClose={() => setEditing(null)} />}
    </>
  );
}
