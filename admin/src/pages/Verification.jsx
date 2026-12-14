import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Badge, ErrorBox, LoadMore, PageHeader, ReasonDialog, ago, fmtDate, usePaged } from '../ui';

const STATES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'];

export function Verification() {
  const [params, setParams] = useSearchParams();
  const state = params.get('state') ?? 'PENDING';
  const list = usePaged((cursor) => api.verification({ state, cursor }), [state]);
  const [deciding, setDeciding] = useState(null);

  return (
    <>
      <PageHeader
        title="Verification"
        sub="Approving grants the verified badge and lets the user create Circles. It never unlocks anyone's photos."
      />
      <div className="toolbar">
        <div className="seg">
          {STATES.map((s) => (
            <button
              key={s}
              className={s === state ? 'on' : ''}
              onClick={() => setParams({ state: s })}
            >
              {s.toLowerCase()}
            </button>
          ))}
        </div>
      </div>
      <div className="notice">
        KYC selfies and ID documents aren't shown here: they stay in the separate KYC store. Until a
        KYC vendor is connected, decide based on the account's history.
      </div>
      <ErrorBox error={list.error} />
      <div className="card flush">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Submitted</th>
              <th>Provider</th>
              <th>{state === 'PENDING' ? 'Decide' : 'Outcome'}</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((r) => (
              <tr key={r.id}>
                <td>
                  <Link to={`/users/${r.user.publicShortId}`} className="strong">
                    {r.user.displayName || 'No name'}
                  </Link>{' '}
                  {r.user.suspended && <Badge tone="bad">suspended</Badge>}
                  <div className="muted small">
                    {r.user.username ? `@${r.user.username} · ` : ''}
                    joined {ago(r.user.joinedAt)}
                  </div>
                </td>
                <td>
                  {fmtDate(r.createdAt)}
                  <div className="muted small">{ago(r.createdAt)}</div>
                </td>
                <td>{r.provider}</td>
                <td>
                  {r.state === 'PENDING' ? (
                    <div className="row">
                      <button
                        className="btn primary sm"
                        onClick={() => setDeciding({ row: r, outcome: 'APPROVED' })}
                      >
                        Approve
                      </button>
                      <button
                        className="btn danger sm"
                        onClick={() => setDeciding({ row: r, outcome: 'REJECTED' })}
                      >
                        Reject
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="small">
                        {r.decidedBy} · {fmtDate(r.decidedAt)}
                      </div>
                      {r.reason && <div className="muted small">{r.reason}</div>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <LoadMore
          hasMore={list.hasMore}
          loading={list.loading}
          onClick={list.more}
          empty={!list.items.length}
        />
      </div>

      {deciding && (
        <ReasonDialog
          title={`${deciding.outcome === 'APPROVED' ? 'Approve' : 'Reject'} ${deciding.row.user.displayName || 'this user'}?`}
          description={
            deciding.outcome === 'REJECTED'
              ? 'The reason is shown to the user so they can try again.'
              : 'They get the verified badge and a push notification.'
          }
          actionLabel={deciding.outcome === 'APPROVED' ? 'Approve' : 'Reject'}
          danger={deciding.outcome === 'REJECTED'}
          reasonOptional={deciding.outcome === 'APPROVED'}
          onSubmit={(reason) => api.decide(deciding.row.id, deciding.outcome, reason || undefined)}
          onClose={() => {
            setDeciding(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}
