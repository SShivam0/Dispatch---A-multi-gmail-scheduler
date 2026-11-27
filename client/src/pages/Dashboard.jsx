import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Pipeline, Skeleton, StatusBadge, fmt, useCountUp } from '../components.jsx';

const LABELS = { sent: 'Sent', scheduled: 'Scheduled', retrying: 'Retrying', failed: 'Failed' };
const TILTS = ['-1.2deg', '0.9deg', '-0.6deg', '1.1deg'];

function Stamp({ kind, value, index }) {
  const n = useCountUp(value);
  return (
    <div className={`stamp t-${kind}`} style={{ '--i': index, '--tilt': TILTS[index] }}>
      <div className="stamp-in">
        <b>{n}</b>
        <span>{LABELS[kind]}</span>
      </div>
    </div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [campaigns, setCampaigns] = useState(null);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    try {
      const [s, c] = await Promise.all([api('/campaigns/stats'), api('/campaigns')]);
      setStats(s);
      setCampaigns(c);
    } catch (e) { setError(e.message); }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000); // live status
    return () => clearInterval(t);
  }, [load]);

  const max = stats ? Math.max(1, ...stats.perDay.map((d) => d.n)) : 1;

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Updates every few seconds.</p>
        </div>
        <Link className="btn" to="/new">New campaign</Link>
      </header>
      {error && <p className="error" role="alert">{error}</p>}

      <section className="stats" aria-label="Email totals">
        {stats ? (
          <>
            {Object.keys(LABELS).map((k, i) => <Stamp key={k} kind={k} value={stats.counts[k]} index={i} />)}
            <div className="days">
              <p className="days-title">Sent in the last 7 days</p>
              <div className="days-bars">
                {stats.perDay.length === 0 ? <span className="muted small">Nothing sent yet this week.</span> :
                  stats.perDay.map((d) => (
                    <div key={d._id} className="day" title={`${d.n} sent on ${d._id}`}>
                      <em>{d.n}</em>
                      <span style={{ height: `${(d.n / max) * 100}%` }} />
                      <small>{d._id.slice(5)}</small>
                    </div>
                  ))}
              </div>
            </div>
          </>
        ) : (
          <>
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} h={104} />)}
            <Skeleton h={104} />
          </>
        )}
      </section>

      <h2>Campaigns</h2>
      {campaigns === null ? (
        <div className="table-wrap" style={{ padding: '1rem', display: 'grid', gap: '.8rem' }}>
          <Skeleton h={22} /><Skeleton h={22} /><Skeleton h={22} />
        </div>
      ) : campaigns.length === 0 ? (
        <div className="empty">
          <div>
            <h3>No campaigns yet</h3>
            <p>Connect a Gmail account, then schedule your first campaign.</p>
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Campaign</th><th>Send time</th><th>Progress</th><th>Status</th></tr></thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c._id}>
                  <td><Link to={`/campaigns/${c._id}`}><strong>{c.name}</strong></Link><div className="muted small">{c.subject}</div></td>
                  <td>{fmt(c.sendAt)}</td>
                  <td className="wide"><Pipeline counts={c.counts} total={c.total} /><small>{c.counts.sent || 0} of {c.total} sent</small></td>
                  <td><StatusBadge status={c.status} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
