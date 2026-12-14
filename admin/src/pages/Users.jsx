import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Badge, ErrorBox, LoadMore, PageHeader, ago, fmtDay, usePaged } from '../ui';

const STATUSES = ['all', 'verified', 'unverified', 'suspended'];

export function Users() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? 'all';
  const q = params.get('q') ?? '';
  const [draft, setDraft] = useState(q);

  const list = usePaged((cursor) => api.users({ q: q || undefined, status, cursor }), [q, status]);

  const update = (next) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v && v !== 'all') p.set(k, v);
      else p.delete(k);
    }
    setParams(p);
  };

  return (
    <>
      <PageHeader title="Users" sub="Phone numbers are masked to the last four digits." />
      <div className="toolbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: draft.trim() });
          }}
        >
          <input
            placeholder="Name, @username, public ID or last 4+ phone digits"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="btn">Search</button>
        </form>
        <div className="seg">
          {STATUSES.map((s) => (
            <button
              key={s}
              className={s === status ? 'on' : ''}
              onClick={() => update({ status: s })}
            >
              {s}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox error={list.error} />
      <div className="card flush">
        <table>
          <thead>
            <tr>
              <th>User</th>
              <th>Phone</th>
              <th>Age / gender</th>
              <th>Status</th>
              <th>Last seen</th>
              <th>Joined</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((u) => (
              <tr key={u.publicShortId}>
                <td>
                  <Link to={`/users/${u.publicShortId}`} className="strong">
                    {u.displayName || <span className="muted">No name</span>}
                  </Link>
                  <div className="muted small">
                    {u.username ? `@${u.username} · ` : ''}
                    {u.publicShortId}
                  </div>
                </td>
                <td className="mono">{u.phone}</td>
                <td>
                  {u.age} · {u.gender.toLowerCase().replace(/_/g, ' ')}
                </td>
                <td>
                  {u.suspended ? (
                    <Badge tone="bad">suspended</Badge>
                  ) : u.isVerified ? (
                    <Badge tone="good">verified</Badge>
                  ) : (
                    <Badge>unverified</Badge>
                  )}
                </td>
                <td>{ago(u.lastSeenAt)}</td>
                <td>{fmtDay(u.createdAt)}</td>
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
    </>
  );
}
