import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../api';
import { Badge, ErrorBox, LoadMore, PageHeader, ReasonDialog, fmtDay, usePaged } from '../ui';

const TIERS = ['', 'OPEN', 'INVITE_ONLY', 'INCOGNITO'];

export function Circles() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const tier = params.get('tier') ?? '';
  const [draft, setDraft] = useState(q);
  const [deleting, setDeleting] = useState(null);
  const list = usePaged(
    (cursor) => api.circles({ q: q || undefined, tier: tier || undefined, cursor }),
    [q, tier],
  );

  const update = (next) => {
    const p = new URLSearchParams(params);
    for (const [k, v] of Object.entries(next)) {
      if (v) p.set(k, v);
      else p.delete(k);
    }
    setParams(p);
  };

  return (
    <>
      <PageHeader title="Circles" sub="Post and chat content isn't shown here, only counts." />
      <div className="toolbar">
        <form
          className="search"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: draft.trim() });
          }}
        >
          <input
            placeholder="Circle name or public ID"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
          />
          <button className="btn">Search</button>
        </form>
        <div className="seg">
          {TIERS.map((t) => (
            <button
              key={t || 'all'}
              className={t === tier ? 'on' : ''}
              onClick={() => update({ tier: t })}
            >
              {t ? t.toLowerCase().replace('_', ' ') : 'all'}
            </button>
          ))}
        </div>
      </div>
      <ErrorBox error={list.error} />
      <div className="card flush">
        <table>
          <thead>
            <tr>
              <th>Circle</th>
              <th>Tier</th>
              <th>Created by</th>
              <th className="num">Members</th>
              <th className="num">Posts</th>
              <th className="num">Messages</th>
              <th>Created</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {list.items.map((c) => (
              <tr key={c.publicShortId}>
                <td>
                  <span className="strong">{c.name}</span>
                  <div className="muted small">
                    {c.publicShortId} · {c.category.toLowerCase().replace(/_/g, ' ')}
                    {!c.chatEnabled && ' · chat off'}
                  </div>
                </td>
                <td>
                  <Badge tone={c.tier === 'INCOGNITO' ? 'brand' : 'neutral'}>
                    {c.tier.toLowerCase().replace('_', ' ')}
                  </Badge>
                </td>
                <td>
                  <Link to={`/users/${c.createdBy.publicShortId}`}>
                    {c.createdBy.displayName || c.createdBy.publicShortId}
                  </Link>
                </td>
                <td className="num">{c.members}</td>
                <td className="num">{c.posts}</td>
                <td className="num">{c.messages}</td>
                <td>{fmtDay(c.createdAt)}</td>
                <td>
                  <button className="btn danger sm" onClick={() => setDeleting(c)}>
                    Delete
                  </button>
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

      {deleting && (
        <ReasonDialog
          title={`Delete “${deleting.name}”?`}
          description={`This permanently removes the circle, its ${deleting.members} memberships, ${deleting.posts} posts and ${deleting.messages} chat messages. It can't be undone.`}
          actionLabel="Delete circle"
          danger
          confirmWord={deleting.publicShortId}
          onSubmit={(r) => api.deleteCircle(deleting.publicShortId, r)}
          onClose={() => {
            setDeleting(null);
            list.reload();
          }}
        />
      )}
    </>
  );
}
