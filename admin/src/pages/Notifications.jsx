import { useState } from 'react';
import { api } from '../api';
import { ErrorBox, PageHeader } from '../ui';

/**
 * Send a test push to one user (D-084). Owners only; every send is recorded in
 * the audit log with its text. Delivery goes through the normal worker path,
 * so a push arriving here proves notifications work end to end.
 */
export function Notifications() {
  const [publicShortId, setId] = useState('');
  const [title, setTitle] = useState('Hello from Kinnred');
  const [body, setBody] = useState('This is a test notification.');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [result, setResult] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const r = await api.testNotification(publicShortId.trim().toUpperCase(), title, body);
      setResult(r);
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <PageHeader title="Notifications" sub="Send a test push notification to one user" />
      <form className="card narrow" onSubmit={submit}>
        <label className="field">
          <span>User profile ID (shown in the app under Myspace)</span>
          <input
            required
            minLength={4}
            maxLength={32}
            placeholder="e.g. KVB3CN6DB0"
            value={publicShortId}
            onChange={(e) => setId(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Title ({title.length}/60)</span>
          <input required maxLength={60} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="field">
          <span>Message ({body.length}/140)</span>
          <textarea required maxLength={140} rows={3} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        <ErrorBox error={error} />
        {result && result.devices > 0 && (
          <div className="notice good">
            Sent to {result.devices} device{result.devices === 1 ? '' : 's'}. It should arrive within a few seconds.
          </div>
        )}
        {result && result.devices === 0 && (
          <div className="error-box">
            Queued, but this user has no device registered for notifications. Open the app on their phone, allow
            notifications, then try again.
          </div>
        )}
        <button className="btn primary" disabled={busy}>
          {busy ? 'Sending…' : 'Send notification'}
        </button>
      </form>
    </>
  );
}
