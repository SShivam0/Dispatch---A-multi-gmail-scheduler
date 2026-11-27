import React, { useEffect, useState } from 'react';
import { api } from '../api.js';
import { AirmailEnvelope } from '../components.jsx';

// Same rule as the server: a real-looking Gmail address
const GMAIL_RE = /^[a-z0-9](?:[a-z0-9.]{2,28})[a-z0-9](?:\+[a-z0-9._-]+)?@(?:gmail|googlemail)\.com$/i;

export default function Login({ onLogin }) {
  const [mode, setMode] = useState('login'); // login | register | verify
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [code, setCode] = useState('');
  const [pendingEmail, setPendingEmail] = useState('');
  const [info, setInfo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  useEffect(() => {
    if (cooldown <= 0) return undefined;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const goVerify = (email, message) => {
    setPendingEmail(email);
    setCode('');
    setInfo(message);
    setError('');
    setMode('verify');
  };

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    if (mode === 'register' && !GMAIL_RE.test(form.email.trim())) {
      return setError('Use your Gmail address, for example yourname@gmail.com.');
    }
    setBusy(true);
    try {
      if (mode === 'register') {
        const r = await api('/auth/register', { method: 'POST', body: form });
        setCooldown(45);
        goVerify(r.email, `We sent a 6-digit code to ${r.email}. It expires in 10 minutes.`);
      } else {
        onLogin(await api('/auth/login', { method: 'POST', body: form }));
      }
    } catch (err) {
      if (err.data?.needsVerification) goVerify(err.data.email || form.email, err.message);
      else setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const verify = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      onLogin(await api('/auth/verify', { method: 'POST', body: { email: pendingEmail, code } }));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setError('');
    try {
      await api('/auth/resend', { method: 'POST', body: { email: pendingEmail } });
      setCooldown(45);
      setInfo(`A new code is on its way to ${pendingEmail}.`);
    } catch (err) {
      setError(err.message);
    }
  };

  const switchMode = () => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); setInfo(''); };

  return (
    <div className="auth">
      <section className="auth-intro">
        <h1>Dispatch</h1>
        <p>
          Write your emails once and pick a time. Dispatch posts them from your Gmail accounts in turn,
          so no single account runs into its daily limit.
        </p>
        <AirmailEnvelope />
      </section>
      <section className="auth-side">
        <div className="airmail-frame">
          {mode === 'verify' ? (
            <form className="auth-form" onSubmit={verify}>
              <h2>Check your Gmail</h2>
              {info && <p className="notice">{info}</p>}
              <label>
                6-digit code
                <input
                  className="code-input" required inputMode="numeric" autoComplete="one-time-code"
                  maxLength={6} pattern="[0-9]{6}" value={code} placeholder="000000"
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                />
                <small>Not in your inbox? Look in Spam or Promotions.</small>
              </label>
              {error && <p className="error" role="alert">{error}</p>}
              <button className="btn" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Verify and continue'}</button>
              <button type="button" className="link" onClick={resend} disabled={cooldown > 0}>
                {cooldown > 0 ? `Send a new code in ${cooldown}s` : 'Send a new code'}
              </button>
              <button type="button" className="link" onClick={() => { setMode('register'); setError(''); setInfo(''); }}>
                Wrong address? Start again
              </button>
            </form>
          ) : (
            <form className="auth-form" onSubmit={submit}>
              <h2>{mode === 'login' ? 'Log in' : 'Create your account'}</h2>
              {mode === 'register' && (
                <label>Name<input value={form.name} onChange={set('name')} autoComplete="name" /></label>
              )}
              <label>
                {mode === 'register' ? 'Gmail address' : 'Email'}
                <input type="email" required value={form.email} onChange={set('email')} autoComplete="email"
                  placeholder={mode === 'register' ? 'yourname@gmail.com' : ''} />
                {mode === 'register' && <small>We email you a 6-digit code to confirm this Gmail account is yours.</small>}
              </label>
              <label>Password<input type="password" required minLength={6} value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} /></label>
              {error && <p className="error" role="alert">{error}</p>}
              <button className="btn" disabled={busy}>
                {busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Send my code'}
              </button>
              <button type="button" className="link" onClick={switchMode}>
                {mode === 'login' ? 'New here? Create an account' : 'Already have an account? Log in'}
              </button>
            </form>
          )}
        </div>
      </section>
    </div>
  );
}
