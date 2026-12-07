import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Stats } from '../api';
import { ErrorBox, PageHeader } from '../ui';

function Stat({ label, value, hint, to }: { label: string; value: number; hint?: string; to?: string }) {
  const body = (
    <>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value.toLocaleString()}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </>
  );
  return to ? (
    <Link to={to} className="card stat link">
      {body}
    </Link>
  ) : (
    <div className="card stat">{body}</div>
  );
}

/** Fills the 14-day window so days with no signups show as empty bars. */
function lastDays(data: Stats['signupsLast14Days']) {
  const byDay = new Map(data.map((d) => [d.day, d.count]));
  const out: { day: string; count: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86_400_000).toISOString().slice(0, 10);
    out.push({ day: d, count: byDay.get(d) ?? 0 });
  }
  return out;
}

function SignupChart({ data }: { data: Stats['signupsLast14Days'] }) {
  const days = lastDays(data);
  const max = Math.max(1, ...days.map((d) => d.count));
  return (
    <div className="card">
      <h3>Signups, last 14 days</h3>
      <div className="bars" role="img" aria-label="Daily signups over the last 14 days">
        {days.map((d) => (
          <div key={d.day} className="bar-col" title={`${d.day}: ${d.count}`}>
            <div className="bar-num">{d.count || ''}</div>
            <div className="bar" style={{ height: `${(d.count / max) * 100}%` }} />
            <div className="bar-day">{new Date(d.day).getUTCDate()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Overview() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<unknown>(null);

  useEffect(() => {
    api.stats().then(setStats).catch(setError);
  }, []);

  return (
    <>
      <PageHeader title="Overview" sub="Live numbers from the production database." />
      <ErrorBox error={error} />
      {!stats && !error && <p className="muted">Loading…</p>}
      {stats && (
        <>
          <div className="grid-stats">
            <Stat label="Users" value={stats.users.total} hint={`+${stats.users.new7d} this week`} to="/users" />
            <Stat label="Active (24h)" value={stats.users.active24h} hint="location updated in the last day" />
            <Stat label="New (24h)" value={stats.users.new24h} />
            <Stat label="Verified" value={stats.users.verified} to="/users?status=verified" />
            <Stat
              label="Pending verification"
              value={stats.verification.pending}
              hint={stats.verification.pending ? 'needs review' : 'queue clear'}
              to="/verification"
            />
            <Stat label="Suspended" value={stats.users.suspended} to="/users?status=suspended" />
            <Stat label="Circles" value={stats.circles.total} to="/circles" />
            <Stat label="Pings (24h)" value={stats.activity.pings24h} />
            <Stat label="Messages (24h)" value={stats.activity.messages24h} />
            <Stat label="Upcoming plans" value={stats.activity.upcomingPlans} />
            <Stat label="Push devices" value={stats.push.devices} hint="registered for notifications" />
          </div>
          <SignupChart data={stats.signupsLast14Days} />
        </>
      )}
    </>
  );
}
