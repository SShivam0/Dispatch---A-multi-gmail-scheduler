import React, { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { AirmailEnvelope } from '../components.jsx';

function AccountRow({ acc, reload }) {
  const [limit, setLimit] = useState(acc.dailyLimit);
  const [err, setErr] = useState('');
  const act = async (fn) => {
    setErr('');
    try { await fn(); reload(); } catch (e) { setErr(e.message); }
  };
  const pct = Math.min(100, Math.round((acc.sentToday / acc.dailyLimit) * 100));

  return (
    <tr>
      <td>
        <strong>{acc.gmailAddress}</strong>
        {acc.lastError && <div className="error small">{acc.lastError}</div>}
        {err && <div className="error small">{err}</div>}
      </td>
      <td>
        <div className="meter"><span style={{ width: `${pct}%` }} /></div>
        <small>{acc.sentToday} of {acc.dailyLimit} sent today</small>
      </td>
      <td>
        <input className="num" type="number" min="1" max="2000" value={limit} onChange={(e) => setLimit(e.target.value)} aria-label={`Daily limit for ${acc.gmailAddress}`} />
        {Number(limit) !== acc.dailyLimit && (
          <button className="btn small" onClick={() => act(() => api(`/accounts/${acc._id}`, { method: 'PATCH', body: { dailyLimit: Number(limit) } }))}>Save limit</button>
        )}
      </td>
      <td>
        <button className="btn ghost small" onClick={() => act(() => api(`/accounts/${acc._id}`, { method: 'PATCH', body: { isActive: !acc.isActive } }))}>
          {acc.isActive ? 'Pause' : 'Resume'}
        </button>{' '}
        <button className="btn danger small" onClick={() => window.confirm(`Remove ${acc.gmailAddress}?`) && act(() => api(`/accounts/${acc._id}`, { method: 'DELETE' }))}>Remove</button>
      </td>
    </tr>
  );
}

export default function Accounts() {
  const [accounts, setAccounts] = useState(null);
  const [error, setError] = useState('');
  const [params] = useSearchParams();

  const load = useCallback(() => api('/accounts').then(setAccounts).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const connect = async () => {
    try {
      const { url } = await api('/accounts/connect-url');
      window.location.href = url;
    } catch (e) { setError(e.message); }
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>Sender accounts</h1>
          <p className="muted">Emails rotate across the active accounts below. Each account stops at its daily limit.</p>
        </div>
        <button className="btn" onClick={connect}>Connect a Gmail account</button>
      </header>

      {params.get('connected') && <p className="notice">Connected {params.get('connected')}.</p>}
      {(params.get('error') || error) && <p className="error" role="alert">{params.get('error') || error}</p>}

      {accounts === null ? <p className="muted">Loading…</p> : accounts.length === 0 ? (
        <div className="empty">
          <AirmailEnvelope className="env-small" />
          <div>
            <h3>No Gmail accounts connected</h3>
            <p>Connect at least one account to start scheduling. Connect more to spread the sending load.</p>
          </div>
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Account</th><th>Today</th><th>Daily limit</th><th></th></tr></thead>
            <tbody>{accounts.map((a) => <AccountRow key={a._id} acc={a} reload={load} />)}</tbody>
          </table>
        </div>
      )}
    </>
  );
}
