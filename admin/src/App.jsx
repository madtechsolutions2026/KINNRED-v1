import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth';
import { Login } from './pages/Login';
import { Overview } from './pages/Overview';
import { Users } from './pages/Users';
import { UserDetail } from './pages/UserDetail';
import { Verification } from './pages/Verification';
import { Reports } from './pages/Reports';
import { Circles } from './pages/Circles';
import { Audit } from './pages/Audit';
import { Admins } from './pages/Admins';
import { Account } from './pages/Account';
import { Notifications } from './pages/Notifications';

export function App() {
  const { me, ready, logout } = useAuth();

  if (!ready) return <p className="muted center pad">Loading…</p>;
  if (!me) return <Login />;

  const isOwner = me.role === 'OWNER';

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">K</div>
          <div>
            <div className="brand-name">Kinnred</div>
            <div className="brand-sub">Admin</div>
          </div>
        </div>
        <nav>
          <NavLink to="/" end>
            Overview
          </NavLink>
          <NavLink to="/users">Users</NavLink>
          <NavLink to="/reports">Reports</NavLink>
          <NavLink to="/verification">Verification</NavLink>
          <NavLink to="/circles">Circles</NavLink>
          <NavLink to="/audit">Audit log</NavLink>
          {isOwner && <NavLink to="/notifications">Notifications</NavLink>}
          {isOwner && <NavLink to="/admins">Admins</NavLink>}
        </nav>
        <div className="sidebar-foot">
          <NavLink to="/account" className="me">
            <div className="strong">{me.name}</div>
            <div className="muted small">{me.role.toLowerCase()}</div>
          </NavLink>
          <button className="btn ghost sm" onClick={logout}>
            Sign out
          </button>
        </div>
      </aside>
      <main className="main">
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/users" element={<Users />} />
          <Route path="/users/:shortId" element={<UserDetail />} />
          <Route path="/reports" element={<Reports />} />
          <Route path="/verification" element={<Verification />} />
          <Route path="/circles" element={<Circles />} />
          <Route path="/audit" element={<Audit />} />
          {isOwner && <Route path="/notifications" element={<Notifications />} />}
          {isOwner && <Route path="/admins" element={<Admins />} />}
          <Route path="/account" element={<Account />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
    </div>
  );
}
