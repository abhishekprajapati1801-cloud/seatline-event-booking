import { AlertCircle, CalendarSearch, Check, Ticket, X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import type { ComponentProps, ReactNode } from 'react';

export function Brand() {
  return (
    <a className="brand" href="#events" aria-label="Seatline home">
      <span className="brand-icon"><Ticket size={20} strokeWidth={2.3} aria-hidden="true" /></span>
      <span>Seatline</span>
    </a>
  );
}

type TextFieldProps = ComponentProps<'input'> & { label: string; error?: string };
export function TextField({ label, error, className, ...props }: TextFieldProps) {
  const generatedId = useId();
  const id = props.id ?? generatedId;
  return (
    <div className={className}>
      <label className="field-label" htmlFor={id}>{label}</label>
      <input
        {...props}
        id={id}
        className="field"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? id + '-error' : undefined}
      />
      {error && <p className="field-error" id={id + '-error'}>{error}</p>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return <div className="alert error" role="alert"><AlertCircle size={19} aria-hidden="true" /><span>{children}</span></div>;
}

export function Notice({ children, dismiss }: { children: ReactNode; dismiss: () => void }) {
  return (
    <div className="notice" role="status">
      <Check size={20} aria-hidden="true" />
      <span>{children}</span>
      <button className="icon-button ml-auto" type="button" onClick={dismiss} aria-label="Dismiss message">
        <X size={17} aria-hidden="true" />
      </button>
    </div>
  );
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty-state">
      <span className="empty-icon"><CalendarSearch size={27} aria-hidden="true" /></span>
      <h2>{title}</h2>
      <p>{children}</p>
      {action}
    </div>
  );
}

export function Dialog({ title, children, onClose, busy = false }: {
  title: string; children: ReactNode; onClose: () => void; busy?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current!;
    const trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby={titleId} onCancel={event => {
      event.preventDefault();
      if (!busy) onClose();
    }} onClick={event => {
      if (!busy && event.target === event.currentTarget) onClose();
    }}>
      <div className="dialog-body">
        <div className="dialog-heading">
          <h2 id={titleId}>{title}</h2>
          <button className="icon-button" type="button" onClick={onClose} disabled={busy} aria-label="Close dialog">
            <X size={21} aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
