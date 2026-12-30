import { useLiveQuery } from 'dexie-react-hooks';
import { format, parseISO } from 'date-fns';
import { Download, FlaskConical, RotateCcw, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Button, Modal, PageHeader, Panel, Segmented } from '../components/ui';
import { core, patchSettings } from '../db/core';
import type { Snapshot } from '../models/types';
import { loadDemo, removeDemo } from '../services/demo';
import { exportHub } from '../services/exportHub';
import { applyBackup, parseBackup, resetHub, restoreSnapshot, type HubFile, type ImportMode } from '../services/transfer';
import { errorMessage, useFeedback } from '../state/Feedback';
import { useHub } from '../state/HubProvider';

const MAX_FILE = 25 * 1024 * 1024;

function ImportModal({ file, onClose }: { file: HubFile; onClose: () => void }) {
  const { run } = useFeedback();
  const [mode, setMode] = useState<ImportMode>('merge');
  const [shared, setShared] = useState(false);
  const [busy, setBusy] = useState(false);
  const { apps, missions, rewards, backups } = file.data;
  const when = Number.isNaN(Date.parse(file.exportedAt)) ? 'fecha desconocida' : format(parseISO(file.exportedAt), 'dd/MM/yyyy HH:mm');
  const go = async () => {
    setBusy(true);
    if (await run(() => applyBackup(file, mode, shared), mode === 'replace' ? 'Datos reemplazados.' : 'Datos combinados.')) onClose();
    else setBusy(false);
  };
  const option = (value: ImportMode, title: string, text: string) => (
    <label className={`flex cursor-pointer gap-3 rounded-xl border p-3 ${mode === value ? 'border-brass bg-raised' : 'border-line'}`}>
      <input type="radio" name="mode" className="mt-1 size-4 accent-(--brass)" checked={mode === value} onChange={() => setMode(value)} />
      <span><span className="font-bold">{title}</span><span className="block text-muted">{text}</span></span>
    </label>
  );
  return (
    <Modal title="Importar respaldo" onClose={onClose} footer={<><Button onClick={onClose}>Cancelar</Button><Button variant={mode === 'replace' ? 'danger' : 'primary'} disabled={busy} onClick={() => void go()}>{busy ? 'Importando…' : mode === 'replace' ? 'Reemplazar mis datos' : 'Combinar'}</Button></>}>
      <p>Archivo del {when}: {apps.length} aplicaciones, {missions.length} misiones, {rewards.length} recompensas y {backups.length} registros de respaldo.</p>
      <div className="mt-4 space-y-2">
        {option('merge', 'Combinar con lo que tengo', 'Agrega lo que falta sin duplicar. Si algo está en los dos lados, queda la edición más reciente.')}
        {option('replace', 'Reemplazar todo', 'Borra los datos actuales del hub y deja los del archivo.')}
      </div>
      {file.shared && (
        <label className="mt-4 flex gap-3">
          <input type="checkbox" className="mt-1 size-4 accent-(--brass)" checked={shared} onChange={(e) => setShared(e.target.checked)} />
          <span>Restaurar también la actividad publicada ({file.shared.events.length} eventos)<span className="block text-sm text-muted">Agrega solo lo que falte en este navegador. No modifica los datos de las aplicaciones.</span></span>
        </label>
      )}
      <p className="mt-4 text-sm text-muted">Antes de aplicar los cambios, el hub guarda una copia interna que podés restaurar desde esta pantalla.</p>
    </Modal>
  );
}

export function SettingsPage() {
  const { settings, apps } = useHub();
  const { confirm, run, toast } = useFeedback();
  const input = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<HubFile | null>(null);
  const [shared, setShared] = useState(true);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const snapshots = useLiveQuery(() => core.snapshots.reverse().toArray(), []) ?? [];
  const hasDemo = apps.some((a) => a.isDemo);

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted);
  }, []);

  const pick = async (chosen: File | undefined) => {
    if (!chosen) return;
    try {
      if (chosen.size > MAX_FILE) throw new Error('El archivo es demasiado grande para ser un respaldo del hub.');
      setFile(parseBackup(await chosen.text()));
    } catch (error) {
      toast(errorMessage(error), 'error');
    }
  };
  const demo = async (work: () => Promise<void>, message: string) => {
    setBusy(true);
    await run(work, message);
    setBusy(false);
  };
  const restore = async (s: Snapshot) => {
    if (await confirm({ title: 'Restaurar copia', body: `Los datos del hub vuelven a como estaban el ${format(parseISO(s.createdAt), 'dd/MM/yyyy HH:mm')}. El estado actual también se guarda como copia.`, action: 'Restaurar' })) await run(() => restoreSnapshot(s.json), 'Copia restaurada.');
  };
  const reset = async () => {
    if (await confirm({ title: 'Vaciar el hub', body: 'Se borran las fichas, misiones, XP y registros de respaldo del hub. Tus aplicaciones y lo que publicaron no se tocan. Queda una copia interna por si te arrepentís.', action: 'Vaciar', danger: true })) await run(resetHub, 'El hub quedó vacío.');
  };
  const persist = async () => {
    const granted = await navigator.storage.persist();
    setPersisted(granted);
    toast(granted ? 'Almacenamiento protegido.' : 'El navegador no lo concedió. Suele aceptarlo si instalás el hub como aplicación o lo usás seguido.', granted ? 'ok' : 'error');
  };

  return (
    <>
      <PageHeader title="Configuración" />
      <div className="max-w-3xl space-y-6">
        <Panel title="Consola"><Segmented label="Consola" value={settings.theme} onChange={(theme) => void run(() => patchSettings({ theme }))} options={[{ value: 'dark', label: 'Primer Radiante' }, { value: 'light', label: 'Multivac' }, { value: 'system', label: 'Según el sistema' }]} /><p className="mt-2 text-sm text-muted">«Según el sistema» usa Multivac si tu dispositivo está en modo claro y el Primer Radiante si está en modo oscuro.</p></Panel>
        <Panel title="Acontecimientos del mapa"><Segmented label="Acontecimientos" value={settings.spaceEvents ?? 'all'} onChange={(spaceEvents) => void run(() => patchSettings({ spaceEvents }))} options={[{ value: 'all', label: 'Todos' }, { value: 'ambient', label: 'Sin hitos' }, { value: 'off', label: 'Ninguno' }]} /><p className="mt-2 text-sm text-muted">Naves, cometas y fenómenos que pasan por el Primer Radiante y duran entre 1 y 15 minutos. Algunos celebran una misión cumplida o un logro; «Sin hitos» deja solo los casuales. Con «reducir movimiento» no aparecen.</p></Panel>
        <Panel title="Exportar e importar">
          <p className="text-muted">El archivo contiene los datos del hub. Los de cada aplicación se exportan desde la propia aplicación.</p>
          <label className="mt-3 flex items-center gap-2"><input type="checkbox" className="size-4 accent-(--brass)" checked={shared} onChange={(e) => setShared(e.target.checked)} />Incluir los resúmenes y eventos publicados</label>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="primary" icon={Download} onClick={() => void run(() => exportHub(shared), 'Respaldo descargado.')}>Exportar</Button>
            <Button icon={Upload} onClick={() => input.current?.click()}>Importar</Button>
            <input ref={input} type="file" accept="application/json,.json" className="hidden" aria-label="Archivo de respaldo" onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          </div>
        </Panel>
        {snapshots.length > 0 && (
          <Panel title="Copias internas">
            <p className="mb-2 text-muted">Se guardan solas antes de cada cambio grande. Quedan las cinco últimas, dentro de este navegador.</p>
            <ul className="divide-y divide-line">{snapshots.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-2"><span>{s.reason}<span className="block text-sm text-muted">{format(parseISO(s.createdAt), 'dd/MM/yyyy HH:mm')}</span></span><Button icon={RotateCcw} onClick={() => void restore(s)}>Restaurar</Button></li>)}</ul>
          </Panel>
        )}
        <Panel title="Datos de ejemplo">
          <p className="text-muted">Agrega dos aplicaciones de demostración con actividad, misiones y XP para ver cómo funciona todo. Al quitarlas se va también lo que generaron.</p>
          <div className="mt-4">{hasDemo ? <Button icon={Trash2} disabled={busy} onClick={() => void demo(removeDemo, 'Demostración eliminada.')}>Quitar la demostración</Button> : <Button icon={FlaskConical} disabled={busy} onClick={() => void demo(loadDemo, 'Demostración cargada.')}>Cargar la demostración</Button>}</div>
        </Panel>
        <Panel title="Privacidad y almacenamiento">
          <p className="text-muted">El hub no envía nada: no tiene servidor, cuentas ni analíticas, y bloquea cualquier conexión a otros sitios. Los datos son de este navegador y no se sincronizan con otros dispositivos.</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {persisted ? <span className="inline-flex items-center gap-2 text-verdigris"><ShieldCheck size={18} aria-hidden />Almacenamiento protegido contra limpiezas automáticas</span> : persisted === false && <Button icon={ShieldCheck} onClick={() => void run(persist)}>Proteger el almacenamiento</Button>}
          </div>
        </Panel>
        <Panel title="Empezar de cero"><div className="flex flex-wrap items-center justify-between gap-3"><p className="text-muted">Vacía los datos del hub, no los de tus aplicaciones.</p><Button variant="danger" icon={Trash2} onClick={() => void reset()}>Vaciar el hub</Button></div></Panel>
      </div>
      {file && <ImportModal file={file} onClose={() => setFile(null)} />}
    </>
  );
}
