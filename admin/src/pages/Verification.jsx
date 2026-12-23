import { Fragment, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Badge, ErrorBox, LoadMore, PageHeader, ReasonDialog, ago, fmtDate, usePaged } from '../ui';

const STATES = ['PENDING', 'APPROVED', 'REJECTED', 'EXPIRED'];

export function Verification() {
  const [params, setParams] = useSearchParams();
  const state = params.get('state') ?? 'PENDING';
  const list = usePaged((cursor) => api.verification({ state, cursor }), [state]);
  const [deciding, setDeciding] = useState(null);
  const [reviewing, setReviewing] = useState(null);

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
        Open <strong>Review</strong> to compare the selfie with the user's profile photos, then
        approve only if it is clearly the same person. Selfies stay in the separate KYC store, are
        shown only while a request is pending, and every look is recorded in the audit log.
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
              <Fragment key={r.id}>
                <tr>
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
                          className="btn sm"
                          onClick={() => setReviewing(reviewing === r.id ? null : r.id)}
                        >
                          {reviewing === r.id ? 'Hide' : 'Review'}
                        </button>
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
                {reviewing === r.id && (
                  <tr>
                    <td colSpan={4}>
                      <ReviewImages requestId={r.id} />
                    </td>
                  </tr>
                )}
              </Fragment>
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

const tile = {
  width: 168,
  height: 210,
  objectFit: 'cover',
  borderRadius: 10,
  background: '#f1f1f1',
  display: 'block',
};

/** Loads the review images only when opened, so the audit log records real looks. */
function ReviewImages({ requestId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    let live = true;
    api.verificationImages(requestId).then(
      (d) => live && setData(d),
      (e) => live && setError(e),
    );
    return () => {
      live = false;
    };
  }, [requestId]);
  if (error) return <ErrorBox error={error} />;
  if (!data) return <div className="muted small">Loading images…</div>;
  return (
    <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', padding: '8px 0' }}>
      <div>
        <div className="small strong" style={{ marginBottom: 6 }}>
          Selfie
        </div>
        {data.selfieUrl ? (
          <img src={data.selfieUrl} alt="Verification selfie" style={tile} />
        ) : (
          <div className="muted small">No usable selfie on this request.</div>
        )}
      </div>
      <div>
        <div className="small strong" style={{ marginBottom: 6 }}>
          Profile photos ({data.photoUrls.length})
        </div>
        {data.photoUrls.length ? (
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {data.photoUrls.map((u, i) => (
              <img key={i} src={u} alt={`Profile photo ${i + 1}`} style={tile} />
            ))}
          </div>
        ) : (
          <div className="muted small">
            No profile photos, so there is nothing to compare the selfie with.
          </div>
        )}
      </div>
    </div>
  );
}
