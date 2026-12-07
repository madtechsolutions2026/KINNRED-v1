import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ApiError, type Page } from './api';

export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' }) : '—';

export const fmtDay = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '—';

export function ago(iso: string | null | undefined): string {
  if (!iso) return 'never';
  const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  return `${Math.floor(s / 86400)}d ago`;
}

export const errorText = (e: unknown) =>
  e instanceof ApiError || e instanceof Error ? e.message : 'Something went wrong';

export function Badge({ tone = 'neutral', children }: { tone?: 'good' | 'bad' | 'warn' | 'neutral' | 'brand'; children: ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}

export function ErrorBox({ error }: { error: unknown }) {
  if (!error) return null;
  return <div className="error-box">{errorText(error)}</div>;
}

export function PageHeader({ title, sub, actions }: { title: string; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header">
      <div>
        <h1>{title}</h1>
        {sub && <p className="muted">{sub}</p>}
      </div>
      {actions && <div className="row">{actions}</div>}
    </div>
  );
}

/** Cursor-paged list: first page on deps change, "Load more" after. */
export function usePaged<T>(fetchPage: (cursor?: string) => Promise<Page<T>>, deps: unknown[]) {
  const [items, setItems] = useState<T[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  const reqId = useRef(0);

  const reload = useCallback(() => {
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    fetchPage()
      .then((p) => {
        if (id !== reqId.current) return;
        setItems(p.results);
        setCursor(p.nextCursor);
      })
      .catch((e: unknown) => id === reqId.current && setError(e))
      .finally(() => id === reqId.current && setLoading(false));
  }, deps);

  useEffect(reload, [reload]);

  const more = () => {
    if (!cursor) return;
    const id = reqId.current;
    setLoading(true);
    fetchPage(cursor)
      .then((p) => {
        if (id !== reqId.current) return;
        setItems((cur) => [...cur, ...p.results]);
        setCursor(p.nextCursor);
      })
      .catch(setError)
      .finally(() => setLoading(false));
  };

  return { items, loading, error, hasMore: !!cursor, more, reload };
}

export function LoadMore({ hasMore, loading, onClick, empty }: { hasMore: boolean; loading: boolean; onClick: () => void; empty: boolean }) {
  if (loading) return <p className="muted center pad">Loading…</p>;
  if (empty) return <p className="muted center pad">Nothing here.</p>;
  if (!hasMore) return null;
  return (
    <div className="center pad">
      <button className="btn" onClick={onClick}>
        Load more
      </button>
    </div>
  );
}

/**
 * Confirmation dialog that collects a reason (every admin write is audited
 * with one). `confirmWord`, when set, must be typed before the button enables
 * — used for irreversible actions like deleting a circle.
 */
export function ReasonDialog(props: {
  title: string;
  description?: ReactNode;
  actionLabel: string;
  danger?: boolean;
  reasonOptional?: boolean;
  confirmWord?: string;
  onSubmit: (reason: string) => Promise<unknown>;
  onClose: () => void;
}) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const ready =
    (props.reasonOptional || reason.trim().length >= 3) && (!props.confirmWord || typed === props.confirmWord);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await props.onSubmit(reason.trim());
      props.onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal onClose={props.onClose} title={props.title}>
      {props.description && <div className="muted">{props.description}</div>}
      <label className="field">
        <span>Reason {props.reasonOptional ? '(optional)' : ''}</span>
        <textarea
          autoFocus
          rows={3}
          value={reason}
          maxLength={500}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Recorded in the audit log"
        />
      </label>
      {props.confirmWord && (
        <label className="field">
          <span>
            Type <code>{props.confirmWord}</code> to confirm
          </span>
          <input value={typed} onChange={(e) => setTyped(e.target.value)} />
        </label>
      )}
      <ErrorBox error={error} />
      <div className="row end">
        <button className="btn ghost" onClick={props.onClose} disabled={busy}>
          Cancel
        </button>
        <button className={`btn ${props.danger ? 'danger' : 'primary'}`} disabled={!ready || busy} onClick={submit}>
          {busy ? 'Working…' : props.actionLabel}
        </button>
      </div>
    </Modal>
  );
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title} onMouseDown={(e) => e.stopPropagation()}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

/** Shows a generated password once, with a copy button. */
export function SecretReveal({ label, secret, onClose }: { label: string; secret: string; onClose: () => void }) {
  const [copied, setCopied] = useState(false);
  return (
    <Modal title={label} onClose={onClose}>
      <p className="muted">This is shown once. Share it privately; they should change it after signing in.</p>
      <div className="secret">
        <code>{secret}</code>
        <button
          className="btn"
          onClick={() => {
            void navigator.clipboard?.writeText(secret);
            setCopied(true);
          }}
        >
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className="row end">
        <button className="btn primary" onClick={onClose}>
          Done
        </button>
      </div>
    </Modal>
  );
}
