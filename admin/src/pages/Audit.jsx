import { Link } from 'react-router-dom';
import { api } from '../api';
import { ErrorBox, LoadMore, PageHeader, fmtDate, usePaged } from '../ui';

function Target({ type, id }) {
  if (!id) return <span className="muted">—</span>;
  if (type === 'user') return <Link to={`/users/${id}`}>{id}</Link>;
  return (
    <span>
      <span className="muted">{type}</span> {id}
    </span>
  );
}

export function Audit() {
  const list = usePaged((cursor) => api.audit({ cursor }), []);
  return (
    <>
      <PageHeader
        title="Audit log"
        sub="Every admin action, newest first. Entries can't be edited or deleted."
      />
      <ErrorBox error={list.error} />
      <div className="card flush">
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Admin</th>
              <th>Action</th>
              <th>Target</th>
              <th>Reason</th>
            </tr>
          </thead>
          <tbody>
            {list.items.map((a) => (
              <tr key={a.id}>
                <td className="nowrap">{fmtDate(a.createdAt)}</td>
                <td>
                  {a.admin.name}
                  <div className="muted small">{a.admin.email}</div>
                </td>
                <td>
                  <code>{a.action}</code>
                </td>
                <td>
                  <Target type={a.targetType} id={a.targetId} />
                </td>
                <td>{a.reason ?? <span className="muted">—</span>}</td>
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
