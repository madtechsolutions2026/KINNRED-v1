import { useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { ErrorBox, PageHeader } from '../ui';

export function Account() {
  const { me } = useAuth();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [confirmNext, setConfirmNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);

  const mismatch = confirmNext.length > 0 && next !== confirmNext;

  const submit = async (e) => {
    e.preventDefault();
    if (next !== confirmNext) return;
    setBusy(true);
    setError(null);
    setDone(false);
    try {
      await api.changePassword(current, next);
      setDone(true);
      setCurrent('');
      setNext('');
      setConfirmNext('');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Account" sub={`${me?.name} · ${me?.email} · ${me?.role.toLowerCase()}`} />
      <form className="card narrow" onSubmit={submit}>
        <h3>Change password</h3>
        <label className="field">
          <span>Current password</span>
          <input
            type="password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
        </label>
        <label className="field">
          <span>New password (12+ characters)</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={12}
            required
            value={next}
            onChange={(e) => setNext(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Confirm new password</span>
          <input
            type="password"
            autoComplete="new-password"
            required
            value={confirmNext}
            onChange={(e) => setConfirmNext(e.target.value)}
          />
        </label>
        {mismatch && <div className="error-box">Passwords don't match.</div>}
        <ErrorBox error={error} />
        {done && <div className="notice good">Password changed.</div>}
        <button className="btn primary" disabled={busy || mismatch}>
          {busy ? 'Saving…' : 'Change password'}
        </button>
      </form>
    </>
  );
}
