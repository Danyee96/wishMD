'use client';

import { BadgeCheck, CheckCircle2, MailCheck } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { CodeInput, PasswordInput, passwordOk } from '@/components/auth-bits';
import { Card, ErrorText, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { CITIES } from '@/lib/format';
import { useMe } from '@/lib/hooks';

type Step = 'email' | 'code' | 'profile';

/**
 * Sign-up: email → one-time code (the only time a code is needed) → name, password and basics.
 * After this the member signs in with email and password.
 */
export default function SignupPage() {
  const router = useRouter();
  const { mutate } = useMe();
  const [step, setStep] = useState<Step>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [token, setToken] = useState('');
  const [form, setForm] = useState({ name: '', password: '', headline: '', city: '', hcp: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function run(fn: () => Promise<void>) {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const start = (e?: FormEvent) => {
    e?.preventDefault();
    return run(async () => {
      await api('/auth/signup/start', { method: 'POST', json: { email } });
      setStep('code');
    });
  };
  const verify = (e: FormEvent) => {
    e.preventDefault();
    return run(async () => {
      const r = await api<{ signupToken: string }>('/auth/signup/verify', { method: 'POST', json: { email, code } });
      setToken(r.signupToken);
      setStep('profile');
    });
  };
  const complete = (e: FormEvent) => {
    e.preventDefault();
    if (!passwordOk(form.password)) return setError('Password needs at least 8 characters, with a letter and a number');
    return run(async () => {
      await api('/auth/signup/complete', {
        method: 'POST',
        json: { signupToken: token, name: form.name, password: form.password, headline: form.headline || undefined, city: form.city || undefined },
      });
      await mutate();
      router.replace(form.hcp ? '/verify' : '/feed');
    });
  };

  const steps: Step[] = ['email', 'code', 'profile'];
  return (
    <Card className="mx-auto max-w-md !p-7">
      <ol className="mb-6 flex gap-2" aria-label="Steps">
        {steps.map((s, i) => (
          <li key={s} className={`h-1.5 flex-1 rounded-full ${steps.indexOf(step) >= i ? 'bg-brand' : 'bg-ink/10'}`} />
        ))}
      </ol>

      {step === 'email' && (
        <form onSubmit={start} className="space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Join WishMD</h1>
          <p className="text-ink-3">Pakistan’s professional network for healthcare. Free for everyone.</p>
          <ErrorText>{error}</ErrorText>
          <Field label="Email">
            <input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required autoFocus />
          </Field>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Sending code…' : 'Continue'}</button>
          <p className="text-center text-sm text-ink-3">Already on WishMD? <Link href="/login" className="font-semibold text-brand">Log in</Link></p>
        </form>
      )}

      {step === 'code' && (
        <form onSubmit={verify} className="space-y-4">
          <MailCheck className="h-9 w-9 text-brand" />
          <h1 className="text-2xl font-semibold tracking-tight">Confirm your email</h1>
          <p className="text-ink-3">We sent a 6-digit code to <b className="text-ink">{email}</b>. It expires in 10 minutes.</p>
          <ErrorText>{error}</ErrorText>
          <CodeInput value={code} onChange={setCode} />
          <button className="btn btn-primary w-full" disabled={busy || code.length !== 6}>{busy ? 'Checking…' : 'Confirm email'}</button>
          <div className="flex justify-between text-sm">
            <button type="button" className="text-ink-3 hover:text-ink" onClick={() => setStep('email')}>Change email</button>
            <button type="button" className="font-semibold text-brand" onClick={() => start()} disabled={busy}>Send a new code</button>
          </div>
        </form>
      )}

      {step === 'profile' && (
        <form onSubmit={complete} className="space-y-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-good"><CheckCircle2 className="h-4 w-4" /> Email confirmed</p>
          <h1 className="text-2xl font-semibold tracking-tight">Set up your account</h1>
          <ErrorText>{error}</ErrorText>
          <Field label="Full name"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoComplete="name" required minLength={2} maxLength={80} autoFocus /></Field>
          <Field label="Password" hint="At least 8 characters, with a letter and a number. You’ll log in with this from now on.">
            <PasswordInput value={form.password} onChange={(password) => setForm({ ...form, password })} autoComplete="new-password" />
          </Field>
          <Field label="Headline (optional)" hint="E.g. House officer at Mayo Hospital, or Health enthusiast">
            <input className="field" value={form.headline} onChange={(e) => setForm({ ...form, headline: e.target.value })} maxLength={120} />
          </Field>
          <Field label="City (optional)">
            <input className="field" list="cities" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} maxLength={60} />
            <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <label className="flex items-start gap-3 rounded-2xl border border-line bg-surface/60 p-4 text-sm">
            <input type="checkbox" checked={form.hcp} onChange={(e) => setForm({ ...form, hcp: e.target.checked })} className="mt-0.5 h-4 w-4 accent-brand-solid" />
            <span>
              <b className="flex items-center gap-1.5 text-ink"><BadgeCheck className="h-4 w-4 text-brand" /> I’m a healthcare professional or student</b>
              <span className="text-ink-3">Next, we’ll ask for your licence to give you a verified badge.</span>
            </span>
          </label>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Creating account…' : 'Create account'}</button>
          <p className="text-center text-xs text-ink-3">By joining you agree to the WishMD terms and community guidelines.</p>
        </form>
      )}
    </Card>
  );
}
