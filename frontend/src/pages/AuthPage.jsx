import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { api } from '../api';
import { validateAuth } from '../utils/validate';
import Field from '../components/Field';

const DEMO = { email: 'demo@solarsense.app', password: 'demo1234' };

export default function AuthPage() {
  const { signIn } = useAuth();
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [server, setServer] = useState('checking');   // checking | ok | nodb | down

  // Tell the user straight away if the backend or the database is not running
  useEffect(() => {
    api.health().then((h) => setServer(h.database === 'connected' ? 'ok' : 'nodb')).catch(() => setServer('down'));
  }, []);

  const attempt = async (m, data) => {
    setBusy(true); setMsg('');
    try { await signIn(m, data); } catch (err) { setMsg(err.message); } finally { setBusy(false); }
  };
  const submit = (ev) => {
    ev.preventDefault();
    const e = validateAuth(form, mode); setErrors(e);
    if (Object.keys(e).length) return;
    attempt(mode, mode === 'login' ? { email: form.email.trim(), password: form.password } : { ...form, email: form.email.trim() });
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const switchMode = () => { setMode(mode === 'login' ? 'register' : 'login'); setErrors({}); setMsg(''); };

  return (
    <div className="auth">
      <section className="auth-art" aria-hidden="true">
        <div className="auth-cells" />
        <div className="auth-copy">
          <span className="brand big"><span className="sun" />SolarSense</span>
          <h1>Know what every panel should be making, and what it’s costing you when it isn’t.</h1>
          <ul>
            <li>Weather-adjusted expected output for each panel</li>
            <li>Faults explained in plain language, with a fix</li>
            <li>Rupees saved and lost, plus proof that a repair worked</li>
          </ul>
        </div>
      </section>

      <form className="auth-form" onSubmit={submit} noValidate>
        <h2>{mode === 'login' ? 'Log in to your plant' : 'Create your account'}</h2>

        {server === 'down' && <p className="banner bad" role="alert">The backend is not running. Open a terminal in the <code>backend</code> folder and run <code>npm run dev</code>.</p>}
        {server === 'nodb' && <p className="banner bad" role="alert">The backend is running but MongoDB is not connected. Check <code>MONGO_URI</code> in backend/.env.</p>}

        {mode === 'register' && <Field label="Name" error={errors.name}><input value={form.name} onChange={set('name')} autoComplete="name" aria-invalid={!!errors.name} /></Field>}
        <Field label="Email" error={errors.email}><input type="email" value={form.email} onChange={set('email')} autoComplete="email" aria-invalid={!!errors.email} /></Field>
        <Field label="Password" error={errors.password} hint={mode === 'register' ? 'At least 6 characters' : undefined}>
          <input type="password" value={form.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} aria-invalid={!!errors.password} />
        </Field>
        <button type="submit" disabled={busy}>{busy ? 'Please wait…' : mode === 'login' ? 'Log in' : 'Create account'}</button>
        {msg && <p className="error" role="alert">{msg}</p>}

        {mode === 'login' && (
          <button type="button" className="ghost" disabled={busy} onClick={() => { setForm({ ...form, ...DEMO }); attempt('login', DEMO); }}>
            Try the demo account
          </button>
        )}
        <p className="note">
          {mode === 'login' ? 'New here? ' : 'Already registered? '}
          <button type="button" className="text-btn" onClick={switchMode}>{mode === 'login' ? 'Create an account' : 'Log in'}</button>
        </p>
        {mode === 'login' && <p className="hint">Demo: {DEMO.email} / {DEMO.password}</p>}
      </form>
    </div>
  );
}
