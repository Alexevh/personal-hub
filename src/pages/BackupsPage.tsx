import { format, parseISO } from 'date-fns';
import { Archive, BellRing, CircleAlert, CircleCheck, Clock, Download, History, Trash2, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { deleteBackupEntry, recordBackup, requestAppBackup } from '../backups/service';
import { backupStatus, type BackupState } from '../backups/status';
import { AppBadge } from '../components/icons';
import { Button, EmptyState, Field, IconButton, Modal, PageHeader, Panel } from '../components/ui';
import { core } from '../db/core';
import { relativeDay, toDay } from '../events/days';
import { isLinked } from '../integration/connection';
import type { BackupEntry } from '../models/types';
import { exportHub } from '../services/exportHub';
import { useFeedback } from '../state/Feedback';
import { useHub, type AppView } from '../state/HubProvider';

const STATE: Record<BackupState, { label: string; icon: LucideIcon; tone: string }> = {
  ok: { label: 'Al día', icon: CircleCheck, tone: 'text-verdigris' },
  pending: { label: 'Pendiente', icon: Clock, tone: 'text-brass' },
  never: { label: 'Sin respaldo registrado', icon: CircleAlert, tone: 'text-danger' },
  off: { label: 'Sin recordatorio', icon: Archive, tone: 'text-muted' },
};
const INTERVALS = [[0, 'Sin recordatorio'], [7, 'Cada 7 días'], [15, 'Cada 15 días'], [30, 'Cada 30 días'], [90, 'Cada 90 días']] as const;
const SOURCE = { manual: 'registrado a mano', app: 'informado por la app', hub: 'hecho por el hub' };

function RecordForm({ app, onClose }: { app: AppView; onClose: () => void }) {
  const { run } = useFeedback();
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd'T'HH:mm"));
  const [formatName, setFormatName] = useState(app.backupFormat);
  const [version, setVersion] = useState(app.backupFormatVersion);
  const [fileName, setFileName] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const when = new Date(date);
    if (Number.isNaN(when.getTime()) || when.getTime() > Date.now() + 60_000) {
      setError('Elegí una fecha que ya haya pasado.');
      return;
    }
    const saved = await run(async () => {
      await recordBackup({ appId: app.appId, date: when.toISOString(), format: formatName.trim() || 'JSON', formatVersion: version.trim() || 'sin versión', source: 'manual', ...(fileName.trim() ? { fileName: fileName.trim() } : {}), ...(note.trim() ? { note: note.trim() } : {}) });
      await core.apps.update(app.appId, { backupFormat: formatName.trim(), backupFormatVersion: version.trim() });
    }, 'Respaldo registrado.');
    if (saved) onClose();
  };
  return (
    <Modal title={`Registrar respaldo de ${app.name}`} onClose={onClose} footer={<><Button onClick={onClose}>Cancelar</Button><Button variant="primary" type="submit" form="backup-form">Registrar</Button></>}>
      <form id="backup-form" noValidate onSubmit={submit} className="space-y-4">
        <p className="text-muted">Primero exportá el archivo desde la propia aplicación. Acá queda solo la constancia.</p>
        <Field label="Fecha y hora" error={error}>{(p) => <input {...p} type="datetime-local" className="input" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Formato">{(p) => <input {...p} className="input" maxLength={60} value={formatName} onChange={(e) => setFormatName(e.target.value)} />}</Field>
          <Field label="Versión del formato">{(p) => <input {...p} className="input" maxLength={20} placeholder="1" value={version} onChange={(e) => setVersion(e.target.value)} />}</Field>
        </div>
        <Field label="Nombre del archivo" hint="Opcional.">{(p) => <input {...p} className="input" maxLength={200} value={fileName} onChange={(e) => setFileName(e.target.value)} />}</Field>
        <Field label="Nota" hint="Opcional. Por ejemplo, dónde lo guardaste.">{(p) => <input {...p} className="input" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />}</Field>
      </form>
    </Modal>
  );
}

function HistoryModal({ name, entries, onClose }: { name: string; entries: BackupEntry[]; onClose: () => void }) {
  const { confirm, run } = useFeedback();
  const remove = async (e: BackupEntry) => {
    if (await confirm({ title: 'Eliminar registro', body: `Se borra la constancia del ${format(parseISO(e.date), 'dd/MM/yyyy HH:mm')}. El archivo que guardaste no se toca.`, action: 'Eliminar', danger: true })) await run(() => deleteBackupEntry(e.id), 'Registro eliminado.');
  };
  return (
    <Modal title={`Respaldos de ${name}`} onClose={onClose}>
      {entries.length ? (
        <ul className="-my-2 divide-y divide-line">
          {entries.map((e) => (
            <li key={`${e.source}/${e.id}`} className="flex items-center justify-between gap-3 py-2.5">
              <div className="min-w-0"><p className="font-medium">{format(parseISO(e.date), 'dd/MM/yyyy HH:mm')}</p><p className="text-sm text-muted wrap-anywhere">{[`${e.format} (versión ${e.formatVersion})`, SOURCE[e.source], e.fileName, e.sizeBytes !== undefined && `${Math.max(1, Math.round(e.sizeBytes / 1024))} kB`, e.note].filter(Boolean).join(' · ')}</p></div>
              {e.source !== 'app' && <IconButton label="Eliminar registro" icon={Trash2} onClick={() => void remove(e)} />}
            </li>
          ))}
        </ul>
      ) : <p className="text-muted">Todavía no hay respaldos registrados.</p>}
    </Modal>
  );
}

export function BackupsPage() {
  const { activeApps, backups, today } = useHub();
  const { run, toast } = useFeedback();
  const [recording, setRecording] = useState<AppView | null>(null);
  const [viewing, setViewing] = useState<{ appId: string; name: string } | null>(null);
  const [asking, setAsking] = useState('');
  const rows = activeApps.map((app) => ({ app, status: backupStatus(app, backups, today) }));
  const due = rows.filter((r) => r.status.state === 'pending' || r.status.state === 'never').length;
  const hub = backupStatus({ appId: 'personal-hub', backupIntervalDays: 30 }, backups, today);
  const describe = (s: typeof hub) => (s.last ? `Último: ${relativeDay(toDay(parseISO(s.last.date)), today)}, ${s.last.format} (versión ${s.last.formatVersion})` : 'Nunca se registró uno');
  const ask = async (app: AppView) => {
    setAsking(app.appId);
    const answered = await requestAppBackup(app.appId);
    setAsking('');
    if (answered) toast(`${app.name} recibió el pedido. Confirmá la exportación en su pestaña.`);
    else toast(`${app.name} no contestó. Abrila en otra pestaña y volvé a pedirlo; si no admite pedidos, exportá desde la app y registralo acá.`, 'error');
  };
  const tag = (state: BackupState) => {
    const { label, icon: Icon, tone } = STATE[state];
    return <span className={`inline-flex items-center gap-1.5 text-sm font-medium ${tone}`}><Icon size={16} aria-hidden />{label}</span>;
  };
  return (
    <>
      <PageHeader title="Respaldos">Cada aplicación exporta sus propios datos. El hub no puede leerlos: lleva la cuenta y te avisa cuándo toca.</PageHeader>
      <div className="space-y-6">
        <Panel title={activeApps.length ? (due ? `${due} ${due === 1 ? 'aplicación necesita' : 'aplicaciones necesitan'} un respaldo` : 'Todo al día') : undefined}>
          {rows.length ? (
            <ul className="-my-3 divide-y divide-line">
              {rows.map(({ app, status }) => (
                <li key={app.appId} className="flex flex-wrap items-center gap-x-4 gap-y-3 py-3.5">
                  <div className="flex min-w-64 flex-1 items-center gap-3"><AppBadge icon={app.icon} color={app.color} /><div className="min-w-0"><p className="font-medium wrap-anywhere">{app.name}</p>{tag(status.state)}<p className="text-sm text-muted">{describe(status)}</p></div><span className="ml-auto"><IconButton label="Ver historial" icon={History} onClick={() => setViewing(app)} /></span></div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select aria-label={`Recordatorio de ${app.name}`} className="input w-auto" value={app.backupIntervalDays} onChange={(e) => void run(() => core.apps.update(app.appId, { backupIntervalDays: Number(e.target.value), updatedAt: new Date().toISOString() }))}>
                      {!INTERVALS.some(([d]) => d === app.backupIntervalDays) && <option value={app.backupIntervalDays}>Cada {app.backupIntervalDays} días</option>}
                      {INTERVALS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
                    </select>
                    {isLinked(app.connection) && <Button icon={BellRing} disabled={asking === app.appId} onClick={() => void ask(app)}>{asking === app.appId ? 'Esperando…' : 'Pedir a la app'}</Button>}
                    <Button icon={Archive} onClick={() => setRecording(app)}>Registrar</Button>
                  </div>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={Archive} title="No hay aplicaciones activas">Cuando agregues aplicaciones, vas a poder llevar el control de sus respaldos.</EmptyState>}
        </Panel>
        <Panel title="Respaldo del hub">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>{tag(hub.state)}<p className="text-sm text-muted">{describe(hub)}. Incluye tus fichas, misiones, XP y registros.</p></div>
            <div className="flex items-center gap-2"><Button variant="primary" icon={Download} onClick={() => void run(() => exportHub(true), 'Respaldo del hub descargado.')}>Exportar el hub</Button><IconButton label="Ver historial" icon={History} onClick={() => setViewing({ appId: 'personal-hub', name: 'Personal Hub' })} /></div>
          </div>
        </Panel>
      </div>
      {viewing && <HistoryModal name={viewing.name} entries={backups.filter((b) => b.appId === viewing.appId)} onClose={() => setViewing(null)} />}
      {recording && <RecordForm app={recording} onClose={() => setRecording(null)} />}
    </>
  );
}
