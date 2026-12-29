import { CircleAlert, CircleCheck, Sparkles } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react';
import { describeIssues } from '../../packages/hub-client/src/schema';
import { Button, Modal } from '../components/ui';

type Kind = 'ok' | 'error' | 'reward';
interface ConfirmOptions {
  title: string;
  body: ReactNode;
  action: string;
  danger?: boolean;
}
interface Feedback {
  toast: (message: string, kind?: Kind) => void;
  confirm: (options: ConfirmOptions) => Promise<boolean>;
  /** Ejecuta una acción y muestra el resultado. Devuelve false si falló. */
  run: (work: () => Promise<unknown>, success?: string) => Promise<boolean>;
}

const Context = createContext<Feedback | null>(null);
export const useFeedback = (): Feedback => {
  const value = useContext(Context);
  if (!value) throw new Error('Falta FeedbackProvider');
  return value;
};

export function errorMessage(error: unknown): string {
  const e = error as { name?: string; message?: string; issues?: Parameters<typeof describeIssues>[0]['issues'] } | null;
  if (e?.issues) return `Revisá los datos: ${describeIssues({ issues: e.issues })}.`;
  if (e?.name === 'QuotaExceededError') return 'No queda espacio en el navegador. Liberá espacio y probá de nuevo.';
  return e?.message || 'Ocurrió un error inesperado.';
}

const ICON = { ok: CircleCheck, error: CircleAlert, reward: Sparkles };
const TONE = { ok: 'text-verdigris', error: 'text-danger', reward: 'text-brass' };

export function FeedbackProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<{ id: number; message: string; kind: Kind }[]>([]);
  const [asking, setAsking] = useState<(ConfirmOptions & { resolve: (v: boolean) => void }) | null>(null);
  const next = useRef(0);

  const toast = useCallback((message: string, kind: Kind = 'ok') => {
    const id = next.current++;
    setToasts((list) => [...list.slice(-3), { id, message, kind }]);
    setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), kind === 'error' ? 9000 : 4500);
  }, []);
  const confirm = useCallback((options: ConfirmOptions) => new Promise<boolean>((resolve) => setAsking({ ...options, resolve })), []);
  const run = useCallback(
    async (work: () => Promise<unknown>, success?: string) => {
      try {
        await work();
        if (success) toast(success);
        return true;
      } catch (error) {
        toast(errorMessage(error), 'error');
        return false;
      }
    },
    [toast],
  );
  const answer = (value: boolean) => {
    asking?.resolve(value);
    setAsking(null);
  };

  return (
    <Context.Provider value={useMemo(() => ({ toast, confirm, run }), [toast, confirm, run])}>
      {children}
      {asking && (
        <Modal
          title={asking.title}
          onClose={() => answer(false)}
          footer={
            <>
              <Button onClick={() => answer(false)}>Cancelar</Button>
              <Button variant={asking.danger ? 'danger' : 'primary'} onClick={() => answer(true)}>{asking.action}</Button>
            </>
          }
        >
          {asking.body}
        </Modal>
      )}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-3 bottom-20 z-50 flex flex-col items-center gap-2 lg:bottom-5">
        {toasts.map((t) => {
          const Icon = ICON[t.kind];
          return (
            <div key={t.id} className="rise pointer-events-auto flex max-w-lg items-start gap-2.5 rounded-sm border border-brass bg-raised px-4 py-2.5 shadow-lg">
              <Icon size={19} className={`mt-0.5 shrink-0 ${TONE[t.kind]}`} aria-hidden />
              <span>{t.message}</span>
            </div>
          );
        })}
      </div>
    </Context.Provider>
  );
}
