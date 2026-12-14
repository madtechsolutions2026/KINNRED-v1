import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api';
import { Badge, ErrorBox, PageHeader, ReasonDialog, ago, fmtDate } from '../ui';

const COUNT_LABELS = {
  pingsSent: 'Pings sent',
  pingsReceived: 'Pings received',
  messagesSent: 'Messages sent',
  blocksReceived: 'Blocked by others',
  blocksMade: 'Has blocked',
  circlesCreated: 'Circles created',
  circleMemberships: 'Circle memberships',
  plansCreated: 'Plans hosted',
  mediaAssets: 'Uploads',
  deviceTokens: 'Push devices',
};

export function UserDetail() {
  const { shortId = '' } = useParams();
  const [user, setUser] = useState(null);
  const [error, setError] = useState(null);
  const [dialog, setDialog] = useState(null);

  const load = useCallback(() => {
    setError(null);
    api.user(shortId).then(setUser).catch(setError);
  }, [shortId]);
  useEffect(load, [load]);

  if (error) return <ErrorBox error={error} />;
  if (!user) return <p className="muted">Loading…</p>;

  const name = user.profile?.displayName || 'No name';

  return (
    <>
      <p className="crumbs">
        <Link to="/users">Users</Link> / {user.publicShortId}
      </p>
      <PageHeader
        title={name}
        sub={
          <>
            {user.username ? `@${user.username} · ` : ''}
            {user.publicShortId} · joined {fmtDate(user.createdAt)}
          </>
        }
        actions={
          <>
            {user.isVerified && (
              <button className="btn" onClick={() => setDialog('unverify')}>
                Revoke verification
              </button>
            )}
            {user.suspended ? (
              <button className="btn primary" onClick={() => setDialog('unsuspend')}>
                Unsuspend
              </button>
            ) : (
              <button className="btn danger" onClick={() => setDialog('suspend')}>
                Suspend
              </button>
            )}
          </>
        }
      />

      {user.suspended && (
        <div className="notice bad">
          <strong>Suspended {fmtDate(user.suspendedAt)}.</strong> {user.suspendedReason}
        </div>
      )}

      <div className="two-col">
        <div className="card">
          <h3>Account</h3>
          <dl className="kv">
            <dt>Status</dt>
            <dd>
              {user.suspended ? (
                <Badge tone="bad">suspended</Badge>
              ) : (
                <Badge tone="good">active</Badge>
              )}{' '}
              {user.isVerified ? <Badge tone="good">verified</Badge> : <Badge>unverified</Badge>}
            </dd>
            <dt>Phone</dt>
            <dd className="mono">{user.phone}</dd>
            <dt>Age / gender</dt>
            <dd>
              {user.age} · {user.gender.toLowerCase().replace(/_/g, ' ')}
            </dd>
            <dt>Photos</dt>
            <dd>{user.photosLocked ? 'Locked (unlock by ping)' : 'Public'}</dd>
            <dt>Discoverable</dt>
            <dd>{user.settings.discoverable ? 'Yes' : 'No — hidden from Grid'}</dd>
            <dt>Last location update</dt>
            <dd>{ago(user.lastSeenAt)}</dd>
          </dl>
        </div>
        <div className="card">
          <h3>Profile</h3>
          <dl className="kv">
            <dt>Bio</dt>
            <dd>{user.profile?.bio || <span className="muted">—</span>}</dd>
            <dt>Interests</dt>
            <dd>{user.profile?.interests.length ? user.profile.interests.join(', ') : '—'}</dd>
            <dt>Looking for</dt>
            <dd>
              {user.profile?.lookingFor.length
                ? user.profile.lookingFor.map((l) => l.toLowerCase().replace(/_/g, ' ')).join(', ')
                : '—'}
            </dd>
          </dl>
          <p className="muted small">
            Photos, exact location and message content are not available in the dashboard by design.
          </p>
        </div>
      </div>

      <div className="card">
        <h3>Activity</h3>
        <div className="counts">
          {Object.entries(COUNT_LABELS).map(([k, label]) => (
            <div
              key={k}
              className={
                k === 'blocksReceived' && (user.counts[k] ?? 0) >= 3 ? 'count warn' : 'count'
              }
            >
              <div className="count-num">{user.counts[k] ?? 0}</div>
              <div className="count-label">{label}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="two-col">
        <div className="card flush">
          <h3 className="pad-h">Verification history</h3>
          <table>
            <thead>
              <tr>
                <th>Submitted</th>
                <th>State</th>
                <th>Decided by</th>
              </tr>
            </thead>
            <tbody>
              {user.verificationRequests.map((v) => (
                <tr key={v.id}>
                  <td>{fmtDate(v.createdAt)}</td>
                  <td>
                    <Badge
                      tone={
                        v.state === 'APPROVED' ? 'good' : v.state === 'PENDING' ? 'warn' : 'neutral'
                      }
                    >
                      {v.state.toLowerCase()}
                    </Badge>
                    {v.reason && <div className="muted small">{v.reason}</div>}
                  </td>
                  <td className="small">{v.decidedBy ?? '—'}</td>
                </tr>
              ))}
              {!user.verificationRequests.length && (
                <tr>
                  <td colSpan={3} className="muted center">
                    Never submitted
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="card flush">
          <h3 className="pad-h">Admin actions</h3>
          <table>
            <thead>
              <tr>
                <th>When</th>
                <th>Action</th>
                <th>By</th>
              </tr>
            </thead>
            <tbody>
              {user.audit.map((a, i) => (
                <tr key={i}>
                  <td>{fmtDate(a.createdAt)}</td>
                  <td>
                    <code>{a.action}</code>
                    {a.reason && <div className="muted small">{a.reason}</div>}
                  </td>
                  <td>{a.admin}</td>
                </tr>
              ))}
              {!user.audit.length && (
                <tr>
                  <td colSpan={3} className="muted center">
                    None
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {dialog === 'suspend' && (
        <ReasonDialog
          title={`Suspend ${name}?`}
          description="They are signed out everywhere within ~15 minutes, can't sign in, disappear from the Grid and stop receiving push notifications. Their data is kept and you can unsuspend later."
          actionLabel="Suspend"
          danger
          onSubmit={(r) => api.suspend(user.publicShortId, r)}
          onClose={() => {
            setDialog(null);
            load();
          }}
        />
      )}
      {dialog === 'unsuspend' && (
        <ReasonDialog
          title={`Unsuspend ${name}?`}
          description="They can sign in again. Their previous sessions stay signed out."
          actionLabel="Unsuspend"
          onSubmit={(r) => api.unsuspend(user.publicShortId, r)}
          onClose={() => {
            setDialog(null);
            load();
          }}
        />
      )}
      {dialog === 'unverify' && (
        <ReasonDialog
          title="Revoke verification?"
          description="They lose the verified badge and can no longer create Circles. Existing circles are unaffected."
          actionLabel="Revoke"
          danger
          onSubmit={(r) => api.unverify(user.publicShortId, r)}
          onClose={() => {
            setDialog(null);
            load();
          }}
        />
      )}
    </>
  );
}
