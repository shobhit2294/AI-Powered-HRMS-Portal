import { ArrowRight, ShieldCheck, Sparkles } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ErrorMessage } from '../components/ui';

export default function Login() {
  const { user, signIn } = useAuth();
  const [email, setEmail] = useState('admin@northwind.local');
  const [password, setPassword] = useState('Demo@12345');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  async function submit(event: FormEvent) { event.preventDefault(); setError(''); setBusy(true); try { await signIn(email, password); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Sign in failed.'); } finally { setBusy(false); } }
  return <main className="login-page"><div className="login-visual"><div className="login-brand"><span className="brand-mark">N</span><span><strong>northwind</strong><small>PEOPLE PLATFORM</small></span></div><div className="visual-copy"><div className="visual-tag"><Sparkles size={14} /> YOUR PEOPLE, IN SYNC</div><h1>Good work<br />starts with<br /><em>great people.</em></h1><p>A calmer place to manage the moments that matter at work.</p></div><div className="visual-footer"><span>Designed for people-first teams</span><span>01 / 04</span></div><div className="decor decor-one" /><div className="decor decor-two" /></div><section className="login-panel"><div className="login-form-wrap"><div className="login-kicker">WELCOME BACK</div><h2>Sign in to your account</h2><p className="login-subtitle">Use your work account to continue to the portal.</p><form onSubmit={submit} className="login-form">{error && <ErrorMessage message={error} />}<label>Work email<input autoComplete="username" type="email" value={email} onChange={e => setEmail(e.target.value)} required /></label><label>Password<input autoComplete="current-password" type="password" value={password} onChange={e => setPassword(e.target.value)} required /></label><button className="button button-primary login-submit" disabled={busy}>{busy ? 'Signing in...' : 'Sign in'} <ArrowRight size={17} /></button></form><div className="secure-note"><ShieldCheck size={16} /> Secure access protected by your organization</div><div className="demo-note"><strong>Demo access</strong><span>admin@northwind.local · Demo@12345</span><span>manager@northwind.local / employee@northwind.local · same password</span></div><p className="login-copyright">© 2026 Northwind People. All rights reserved.</p></div></section></main>;
}
