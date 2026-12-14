import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Badge, ErrorBox, LoadMore, Modal, PageHeader, ago, fmtDate, usePaged } from '../ui';

const STATUSES = ['OPEN', 'ACTIONED', 'DISMISSED'];

const TARGET_LABELS = {
  USER: 'Profile',
  CIRCLE: 'Circle',
  CIRCLE_POST: 'Circle post',
  CIRCLE_MESSAGE: 'Circle chat message',
  MESSAGE: 'Private chat message',
};

const REASON_LABELS = {
  SPAM: 'Spam or scam',
  HARASSMENT: 'Harassment',
  INAPPROPRIATE: 'Inappropriate content',
  FAKE_PROFILE: 'Fake profile',
  UNDERAGE: 'May be under 18',
  SAFETY: 'Safety concern',
  OTHER: 'Other',
};

const URGENT = new Set(['UNDERAGE', 'SAFETY']);

/**
 * Safety reports from the app (D-079). Apple requires reports to be acted on
 * promptly — work the OPEN queue at least daily, oldest first.
 */
export function Reports() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'OPEN';
  const list = usePaged((cursor) => api.reports({ status, cursor }), [status]);
  const [resolving, setResolving] = useState(null);

  return (
    <>
      <PageHeader
        title="Reports"
        sub="What users flagged. Resolve the oldest first; under-18 and safety reports come before everything else."
      />
      <div className="toolbar">
        <div className="seg">
          {STATUSES.map((s) => (
            <button key={s} className={s === status ? 'on' : ''} onClick={() => setParams({ status: s })}>
              {s.toLowerCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="notice">
        You see only the single item that was reported (cut to 500 characters), never the rest of the
        conversation. Resolving one report closes every open report about the same item.
      </div>
      <ErrorBox error={list.error} />
      <div className="card flush">
        <table>
          <thead>
            <tr>
              <th>Reported</th>
              <th>Reason</th>
              <th>Content</th>
              <th>{status === 'OPEN' ? 'Action' : 'Outcome'}</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((r) => (
              <tr key={r.id}>
                <td>
                  <div className="small muted">{TARGET_LABELS[r.targetType]}</div>
                  {r.targetUser ? (
                    <>
                      <Link to={`/users/${r.targetUser.publicShortId}`} className="strong">
                        {r.targetUser.username ? `@${r.targetUser.username}` : r.targetUser.publicShortId}
                      </Link>{' '}
                      {r.targetUser.suspended && <Badge tone="bad">suspended</Badge>}
                      {r.targetUser.openReports > 1 && (
                        <div className="small">
                          <Badge tone="warn">{r.targetUser.openReports} open reports</Badge>
                        </div>
                      )}
                    </>
                  ) : (
                    <span className="muted">account deleted</span>
                  )}
                </td>
                <td>
                  {URGENT.has(r.reason) ? (
                    <Badge tone="bad">{REASON_LABELS[r.reason]}</Badge>
                  ) : (
                    REASON_LABELS[r.reason]
                  )}
                  <div className="muted small">
                    {fmtDate(r.createdAt)} · {ago(r.createdAt)}
                  </div>
                  <div className="muted small">
                    by{' '}
                    {r.reporter ? (
                      <Link to={`/users/${r.reporter.publicShortId}`}>
                        {r.reporter.username ? `@${r.reporter.username}` : r.reporter.publicShortId}
                      </Link>
                    ) : (
                      'a deleted account'
                    )}
                  </div>
                </td>
                <td style={{ maxWidth: 360 }}>
                  {r.excerpt ? <div className="quote">{r.excerpt}</div> : <span className="muted">—</span>}
                  {r.details && (
                    <div className="small" style={{ marginTop: 6 }}>
                      <span className="muted">Reporter says:</span> {r.details}
                    </div>
                  )}
                </td>
                <td>
                  {r.status === 'OPEN' ? (
                    <div className="row">
                      <button className="btn primary sm" onClick={() => setResolving({ row: r, outcome: 'ACTIONED' })}>
                        Take action
                      </button>
                      <button className="btn ghost sm" onClick={() => setResolving({ row: r, outcome: 'DISMISSED' })}>
                        Dismiss
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="small">{fmtDate(r.resolvedAt)}</div>
                      {r.resolution && <div className="muted small">{r.resolution}</div>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadMore hasMore={list.hasMore} loading={list.loading} onClick={list.more} empty={!list.items.length} />
      </div>

      {resolving && (
        <ResolveDialog
          report={resolving.row}
          outcome={resolving.outcome}
          onClose={() => {
            setResolving(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}

function ResolveDialog({ report, outcome, onClose }) {
  const actioned = outcome === 'ACTIONED';
  const canSuspend = actioned && report.targetUser && !report.targetUser.suspended;
  const [resolution, setResolution] = useState('');
  const [suspend, setSuspend] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await api.resolveReport(report.id, {
        outcome,
        resolution: resolution.trim(),
        ...(suspend && { suspendUser: true }),
      });
      onClose();
    } catch (e) {
      setError(e);
      setBusy(false);
    }
  };

  return (
    <Modal title={actioned ? 'Take action on this report' : 'Dismiss this report'} onClose={onClose}>
      <div className="muted">
        {actioned
          ? 'Record what you did. To remove a circle, use the Circles page; to remove a person, suspend them here.'
          : 'Use this when the content does not break the community guidelines.'}
      </div>
      <label className="field">
        <span>{actioned ? 'What was done' : 'Why it was dismissed'}</span>
        <textarea
          autoFocus
          rows={3}
          maxLength={500}
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          placeholder="Recorded in the audit log"
        />
      </label>
      {canSuspend && (
        <label className="row" style={{ gap: 8 }}>
          <input type="checkbox" checked={suspend} onChange={(e) => setSuspend(e.target.checked)} />
          <span>
            Also suspend{' '}
            <strong>
              {report.targetUser.username ? `@${report.targetUser.username}` : report.targetUser.publicShortId}
            </strong>{' '}
            (signs them out everywhere)
          </span>
        </label>
      )}
      <ErrorBox error={error} />
      <div className="row end">
        <button className="btn ghost" onClick={onClose} disabled={busy}>
          Cancel
        </button>
        <button
          className={`btn ${suspend ? 'danger' : 'primary'}`}
          disabled={resolution.trim().length < 3 || busy}
          onClick={submit}
        >
          {busy ? 'Working…' : suspend ? 'Suspend and close' : actioned ? 'Close report' : 'Dismiss'}
        </button>
      </div>
    </Modal>
  );
}
