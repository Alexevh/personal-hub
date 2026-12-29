import { X, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
const VARIANTS: Record<Variant, string> = {
  primary: 'border border-brass bg-brass-fill text-on-brass hover:brightness-110',
  secondary: 'border border-line bg-raised text-ink hover:border-brass',
  ghost: 'text-ink hover:bg-raised',
  danger: 'bg-danger-fill text-white hover:brightness-110',
};
export const buttonClass = (variant: Variant = 'secondary') =>
  `btn inline-flex min-h-10 items-center justify-center gap-2 rounded-sm px-3.5 py-1.5 font-medium transition disabled:opacity-50 ${VARIANTS[variant]}`;

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  icon?: LucideIcon;
}
export function Button({ variant, icon: Icon, children, className = '', ...rest }: ButtonProps) {
  return (
    <button type="button" className={`${buttonClass(variant)} ${className}`} {...rest}>
      {Icon && <Icon size={17} aria-hidden />}
      {children}
    </button>
  );
}

export function IconButton({ label, icon: Icon, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; icon: LucideIcon }) {
  return (
    <button
      type="button"
      aria-label={label}
      data-tip={label}
      className={`tip tip-end grid size-10 shrink-0 place-items-center rounded-lg text-muted transition hover:bg-raised hover:text-ink disabled:opacity-35 ${className}`}
      {...rest}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
}

export function PageHeader({ title, children, actions }: { title: string; children?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-[2.1rem]">{title}</h1>
        {children && <p className="mt-1 text-muted">{children}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </header>
  );
}

export function Panel({ title, actions, children, className = '' }: { title?: string; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`framed min-w-0 p-5 sm:p-6 ${className}`}>
      {(title || actions) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-xl">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function EmptyState({ icon: Icon, title, children, actions }: { icon: LucideIcon; title: string; children: ReactNode; actions?: ReactNode }) {
  return (
    <div className="mx-auto max-w-md py-8 text-center">
      <Icon size={30} className="mx-auto text-brass" aria-hidden />
      <h3 className="mt-3 text-lg">{title}</h3>
      <p className="mt-1 text-muted">{children}</p>
      {actions && <div className="mt-4 flex flex-wrap justify-center gap-2">{actions}</div>}
    </div>
  );
}

export function Meter({ value, max, label, color = 'var(--brass-fill)' }: { value: number; max: number; label: string; color?: string }) {
  const ratio = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(ratio * 100)} className="h-2 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full transition-[width] duration-500" style={{ width: `${ratio * 100}%`, background: color }} />
    </div>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: (props: { id: string; 'aria-invalid'?: boolean; 'aria-describedby'?: string }) => ReactNode }) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-medium">{label}</label>
      {children({ id, 'aria-invalid': error ? true : undefined, 'aria-describedby': note ? `${id}-n` : undefined })}
      {note && <p id={`${id}-n`} className={`mt-1 text-sm ${error ? 'text-danger' : 'text-muted'}`}>{note}</p>}
    </div>
  );
}

export function Segmented<T extends string | number>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (value: T) => void }) {
  return (
    <div role="group" aria-label={label} className="inline-flex flex-wrap rounded-sm border border-line bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`min-h-9 rounded-sm px-3 text-[0.95rem] ${o.value === value ? 'bg-raised font-bold text-brass' : 'text-muted hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Usa <dialog> nativo: foco atrapado, Escape y fondo inerte sin dependencias. */
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      className="rise max-h-[92dvh] w-[min(38rem,calc(100vw-1.5rem))] flex-col overflow-hidden framed text-ink open:flex"
    >
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
        <h2 id={titleId} className="text-xl">{title}</h2>
        <button type="button" aria-label="Cerrar" onClick={onClose} className="grid size-10 place-items-center rounded-lg text-muted hover:bg-raised hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
    </dialog>
  );
}
