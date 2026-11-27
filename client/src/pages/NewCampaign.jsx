import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';

// Accepts "email" or "email, name" per line. A header row without "@" is skipped.
function parseRecipients(text) {
  return text
    .split(/\r?\n/)
    .map((line) => line.split(/[,;\t]/).map((s) => s.trim().replace(/^"|"$/g, '')))
    .filter((cols) => cols[0] && cols[0].includes('@'))
    .map((cols) => ({ email: cols[0], name: cols[1] || '' }));
}

const uniqueCount = (list) => new Set(list.map((r) => r.email.toLowerCase())).size;
const localInput = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const letter = (i) => String.fromCharCode(65 + (i % 26));

let nextId = 1;
const blankMessage = () => ({ id: nextId++, subject: '', body: 'Hi {{name}},\n\n', recipientsText: '', sendAt: '' });

export default function NewCampaign() {
  const navigate = useNavigate();
  const [batchName, setBatchName] = useState('');
  const [sendAt, setSendAt] = useState(localInput(new Date(Date.now() + 10 * 60000)));
  const [messages, setMessages] = useState([blankMessage()]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (id, patch) => setMessages((ms) => ms.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  const remove = (id) => setMessages((ms) => ms.filter((m) => m.id !== id));
  const add = () => setMessages((ms) => [...ms, blankMessage()]);

  const parsed = useMemo(() => messages.map((m) => parseRecipients(m.recipientsText)), [messages]);
  const counts = parsed.map(uniqueCount);
  const total = counts.reduce((a, n) => a + n, 0);
  const ready = batchName.trim() && messages.every((m, i) => m.subject.trim() && m.body.trim() && counts[i] > 0);

  const onFile = async (id, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setMessages((ms) =>
      ms.map((m) => (m.id === id ? { ...m, recipientsText: m.recipientsText ? `${m.recipientsText}\n${text}` : text } : m))
    );
    e.target.value = '';
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const result = await api('/campaigns/batch', {
        method: 'POST',
        body: {
          name: batchName,
          sendAt: new Date(sendAt).toISOString(),
          messages: messages.map((m, i) => ({
            label: `Email ${letter(i)}`,
            subject: m.subject,
            body: m.body,
            recipients: parsed[i],
            sendAt: m.sendAt ? new Date(m.sendAt).toISOString() : undefined,
          })),
        },
      });
      navigate(result.campaigns.length === 1 ? `/campaigns/${result.campaigns[0]._id}` : '/');
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <>
      <header className="page-head">
        <div>
          <h1>New campaign</h1>
          <p className="muted">
            Write one or more different emails, give each its own recipients, and schedule them all in one go.
            The same person can be in several emails.
          </p>
        </div>
      </header>

      <form className="form wide" onSubmit={submit}>
        <label>Batch name<input required value={batchName} onChange={(e) => setBatchName(e.target.value)} placeholder="October outreach" /></label>
        <label>Send all at<input type="datetime-local" required value={sendAt} onChange={(e) => setSendAt(e.target.value)} /></label>

        {messages.map((m, i) => (
          <section className="msg" key={m.id} aria-label={`Email ${letter(i)}`}>
            <div className="msg-head">
              <h3><span className="seal" aria-hidden="true">{letter(i)}</span>Email {letter(i)}</h3>
              {messages.length > 1 && (
                <button type="button" className="btn danger small" onClick={() => remove(m.id)}>Remove</button>
              )}
            </div>
            <label>Subject<input required value={m.subject} onChange={(e) => update(m.id, { subject: e.target.value })} placeholder="Hello {{name}}" /></label>
            <label>
              Message
              <textarea required rows={6} value={m.body} onChange={(e) => update(m.id, { body: e.target.value })} />
              {i === 0 && <small className="muted">Use {'{{name}}'} and {'{{email}}'} to personalise. Plain text or HTML both work.</small>}
            </label>
            <label>
              Recipients for Email {letter(i)}
              <textarea rows={4} value={m.recipientsText} onChange={(e) => update(m.id, { recipientsText: e.target.value })} placeholder={'guy1@example.com, Guy One\nguy2@example.com, Guy Two'} />
              <small className="muted">One per line as <code>email, name</code>, or upload a CSV: <input type="file" accept=".csv,.txt" onChange={(e) => onFile(m.id, e)} /></small>
              <small><strong>{counts[i]}</strong> valid recipient{counts[i] === 1 ? '' : 's'}</small>
            </label>
            <label>
              Different send time for this email (optional)
              <input type="datetime-local" value={m.sendAt} onChange={(e) => update(m.id, { sendAt: e.target.value })} />
            </label>
          </section>
        ))}

        <div><button type="button" className="btn ghost" onClick={add} disabled={messages.length >= 20}>+ Add another email</button></div>

        <div className="summary" aria-live="polite">
          <strong>{messages.length} email{messages.length === 1 ? '' : 's'}, {total} message{total === 1 ? '' : 's'} to send in total</strong>
          <ul>
            {messages.map((m, i) => (
              <li key={m.id}>Email {letter(i)}: {counts[i]} recipient{counts[i] === 1 ? '' : 's'}</li>
            ))}
          </ul>
        </div>

        {error && <p className="error" role="alert">{error}</p>}
        <div><button className="btn" disabled={busy || !ready}>{busy ? 'Scheduling…' : 'Schedule everything'}</button></div>
      </form>
    </>
  );
}
