import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, User, Building2, CloudOff, FileDown } from 'lucide-react';
import { useSession } from '../auth/session';
import { Button, Field, Logo } from '../components/ui';
import { FIREBASE_ENABLED, toEmail } from '../config';

export default function AuthPage() {
  const { loginFirebase, notice } = useSession();
  const [form, setForm] = useState({ username: '', password: '' });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [error, setError] = useState(notice ?? '');
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [k]: e.target.value });

  function validate() {
    const e: Record<string, string> = {};
    if (!form.username.trim()) e.username = 'Enter your username';
    if (form.password.length < 6) e.password = 'At least 6 characters';
    setErrors(e);
    return !Object.keys(e).length;
  }

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError('');
    if (!validate()) return;
    if (!FIREBASE_ENABLED) return setError('Sign-in is not configured (missing Firebase settings).');
    if (!navigator.onLine) return setError('You are offline. Signing in needs an internet connection the first time.');
    setBusy(true);
    try { await loginFirebase(toEmail(form.username), form.password); }
    catch (e) {
      const { authError } = await import('../sync/firebase');
      setError(authError(e));
    } finally { setBusy(false); }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 p-12 text-white lg:flex lg:flex-col">
        <div className="absolute -right-24 -top-24 h-96 w-96 rounded-full bg-white/5" />
        <div className="absolute -bottom-32 -left-16 h-[28rem] w-[28rem] rounded-full bg-accent-400/10" />
        <Logo size={44} className="relative [&_div]:text-white [&_.text-muted]:text-white/70 [&_.text-brand-500]:text-accent-400" />
        <div className="relative mt-auto max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">Every city you visit,<br />remembered.</h2>
          <p className="mt-4 text-white/75">Leads, contacts, restaurants and insights from every business trip, ready the moment you land again, even without internet.</p>
          <ul className="mt-8 space-y-3 text-sm text-white/85">
            {[[Building2, 'Organise knowledge city by city'], [CloudOff, 'Works fully offline, syncs automatically'], [FileDown, 'Share polished PDF city guides']].map(([I, t]: any) => (
              <li key={t} className="flex items-center gap-3"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white/10"><I className="h-4 w-4" /></span>{t}</li>
            ))}
          </ul>
        </div>
      </section>

      <section className="flex items-center justify-center px-5 py-10 safe-top">
        <div className="w-full max-w-sm animate-in">
          <Logo size={44} className="mb-10 lg:hidden" />
          <h1 className="text-2xl font-extrabold tracking-tight">Welcome back</h1>
          <p className="mt-1 text-sm text-muted">Sign in to access your travel knowledge.</p>

          {error && <div role="alert" className="mt-5 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300">{error}</div>}

          <form onSubmit={submit} className="mt-6 space-y-4" noValidate>
            <Field label="Username" error={errors.username}><IconInput icon={User} disabled={busy} value={form.username} onChange={set('username')} autoComplete="username" autoCapitalize="none" placeholder="username" /></Field>
            <Field label="Password" error={errors.password}><div className="relative">
              <IconInput icon={Lock} disabled={busy} type={showPw ? 'text' : 'password'} value={form.password} onChange={set('password')} autoComplete="current-password" placeholder="••••••••" className="pr-11" />
              <button type="button" onClick={() => setShowPw((v) => !v)} aria-label={showPw ? 'Hide password' : 'Show password'} aria-pressed={showPw} className="absolute right-1 top-1/2 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-lg text-muted transition hover:bg-elevated hover:text-ink">
                {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div></Field>
            <Button type="submit" className="w-full" loading={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
          </form>
        </div>
      </section>
    </div>
  );
}

function IconInput({ icon: I, className, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { icon: any }) {
  return (
    <div className="relative">
      <I className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input {...props} className={`input pl-10 ${className ?? ''}`} />
    </div>
  );
}
