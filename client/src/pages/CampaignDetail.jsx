import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Pipeline, StatusBadge, fmt } from '../components.jsx';

export default function CampaignDetail() {
  const { id } = useParams();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('all');

  const load = useCallback(() => api(`/campaigns/${id}`).then(setData).catch((e) => setError(e.message)), [id]);
  useEffect(() => {
    load();
    const t = setInterval(load, 4000);
    return () => clearInterval(t);
  }, [load]);

  const cancel = async () => {
    if (!window.confirm('Cancel this campaign? Emails not yet sent will not be sent.')) return;
    try { await api(`/campaigns/${id}/cancel`, { method: 'POST' }); load(); } catch (e) { setError(e.message); }
  };

  if (error && !data) return <p className="error" role="alert">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const { campaign, logs } = data;
  const counts = logs.reduce((a, l) => ((a[l.status] = (a[l.status] || 0) + 1), a), {});
  const shown = filter === 'all' ? logs : logs.filter((l) => l.status === filter);

  return (
    <>
      <p><Link to="/">Back to dashboard</Link></p>
      <header className="page-head">
        <div>
          <h1>{campaign.name}</h1>
          <p className="muted">{campaign.subject}</p>
          <p className="small">Scheduled for {fmt(campaign.sendAt)} <StatusBadge status={campaign.status} /></p>
        </div>
        {campaign.status === 'scheduled' && <button className="btn danger" onClick={cancel}>Cancel campaign</button>}
      </header>
      {error && <p className="error" role="alert">{error}</p>}

      <Pipeline counts={counts} total={campaign.total} />
      <div className="filters">
        {['all', 'sent', 'scheduled', 'retrying', 'failed', 'cancelled'].map((s) => (
          <button key={s} className={`chip ${filter === s ? 'on' : ''}`} onClick={() => setFilter(s)}>
            {s} {s === 'all' ? logs.length : counts[s] || 0}
          </button>
        ))}
      </div>

      <div className="table-wrap">
        <table>
          <thead><tr><th>Recipient</th><th>Status</th><th>Sent from</th><th>Tries</th><th>Sent at</th></tr></thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l._id}>
                <td>{l.to}{l.name && <div className="muted small">{l.name}</div>}</td>
                <td><StatusBadge status={l.status} />{l.error && <div className="error small">{l.error}</div>}</td>
                <td>{l.senderEmail || '–'}</td>
                <td>{l.attempts}</td>
                <td>{fmt(l.sentAt)}</td>
              </tr>
            ))}
            {shown.length === 0 && <tr><td colSpan="5" className="muted">No emails with this status.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
