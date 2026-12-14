import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { useAuth } from '../auth';
import { Badge, ErrorBox, Modal, PageHeader, SecretReveal, ago, errorText } from '../ui';

export function Admins() {
  const { me } = useAuth();
  const [admins, setAdmins] = useState(null);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [secret, setSecret] = useState(null);

  const load = useCallback(() => {
    api.admins().then(setAdmins).catch(setError);
  }, []);
  useEffect(load, [load]);

  const act = async (fn) => {
    setError(null);
    try {
      await fn();
      load();
    } catch (e) {
      setError(e);
    }
  };

  return (
    <>
      <PageHeader
        title="Admins"
        sub="Owners can do everything. Moderators handle users, verification and circles, but can't manage admins."
        actions={
          <button className="btn primary" onClick={() => setCreating(true)}>
            Add admin
          </button>
        }
      />
      <ErrorBox error={error} />
      <div className="card flush">
        <table>
          <thead>
            <tr>
              <th>Admin</th>
              <th>Role</th>
              <th>Status</th>
              <th>Last sign-in</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {admins?.map((a) => {
              const self = a.id === me?.id;
              return (
                <tr key={a.id}>
                  <td>
                    <span className="strong">{a.name}</span>{' '}
                    {self && <Badge tone="brand">you</Badge>}
                    <div className="muted small">{a.email}</div>
                  </td>
                  <td>
                    <select
                      value={a.role}
                      disabled={self}
                      onChange={(e) => act(() => api.updateAdmin(a.id, { role: e.target.value }))}
                    >
                      <option value="OWNER">Owner</option>
                      <option value="MODERATOR">Moderator</option>
                    </select>
                  </td>
                  <td>
                    {a.active ? (
                      <Badge tone="good">active</Badge>
                    ) : (
                      <Badge tone="bad">disabled</Badge>
                    )}
                  </td>
                  <td>{ago(a.lastLoginAt)}</td>
                  <td>
                    {!self && (
                      <div className="row">
                        <button
                          className="btn sm"
                          onClick={() => act(() => api.updateAdmin(a.id, { active: !a.active }))}
                        >
                          {a.active ? 'Disable' : 'Enable'}
                        </button>
                        <button
                          className="btn sm"
                          onClick={() =>
                            act(async () => {
                              if (
                                !confirm(
                                  `Reset the password for ${a.email}? Their current password stops working.`,
                                )
                              )
                                return;
                              const r = await api.resetAdminPassword(a.id);
                              setSecret({
                                label: `New password for ${a.email}`,
                                value: r.temporaryPassword,
                              });
                            })
                          }
                        >
                          Reset password
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {!admins && !error && <p className="muted center pad">Loading…</p>}
      </div>

      {creating && (
        <CreateAdmin
          onClose={() => setCreating(false)}
          onCreated={(email, pw) => {
            setCreating(false);
            setSecret({ label: `Password for ${email}`, value: pw });
            load();
          }}
        />
      )}
      {secret && (
        <SecretReveal label={secret.label} secret={secret.value} onClose={() => setSecret(null)} />
      )}
    </>
  );
}

function CreateAdmin({ onClose, onCreated }) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState('MODERATOR');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api.createAdmin(email.trim(), name.trim(), role);
      onCreated(r.admin.email, r.temporaryPassword);
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  };

  return (
    <Modal title="Add admin" onClose={onClose}>
      <form onSubmit={submit}>
        <label className="field">
          <span>Name</span>
          <input required autoFocus value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="field">
          <span>Email</span>
          <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">
          <span>Role</span>
          <select value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="MODERATOR">Moderator</option>
            <option value="OWNER">Owner</option>
          </select>
        </label>
        {error && <div className="error-box">{error}</div>}
        <div className="row end">
          <button type="button" className="btn ghost" onClick={onClose}>
            Cancel
          </button>
          <button className="btn primary" disabled={busy}>
            {busy ? 'Creating…' : 'Create & show password'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
