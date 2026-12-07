'use client';

import {
  ArrowRight, BadgeCheck, ClipboardList, HeartPulse, MessageCircle,
  Plus, Stethoscope, UsersRound,
} from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, Suspense, useState } from 'react';
import { PasswordInput } from '@/components/auth-bits';
import { ErrorText, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import styles from './login.module.css';

const features = [
  { icon: BadgeCheck, label: 'Connect with verified professionals' },
  { icon: ClipboardList, label: 'Discuss clinical cases with colleagues' },
  { icon: UsersRound, label: 'Join groups in your specialty' },
];

function Login() {
  const router = useRouter();
  const next = useSearchParams().get('next');
  const { mutate } = useMe();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/login', { method: 'POST', json: { email, password } });
      await mutate();
      router.replace(next && next.startsWith('/') && !next.startsWith('//') ? next : '/feed');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section aria-labelledby="login-title" className="relative mx-auto grid w-full max-w-[880px] overflow-hidden rounded-[28px] border border-line bg-surface shadow-float md:grid-cols-[1fr_1fr]">
      <div className="flex flex-col justify-center bg-[radial-gradient(ellipse_at_top_right,#2e58d9_0%,transparent_68%),linear-gradient(145deg,#101f54,#172e8d)] px-6 py-7 text-white sm:px-10 md:py-12">
        <p className="text-xs font-semibold tracking-wide text-blue-100">Pakistan’s healthcare network</p>
        <h2 className="mt-3 font-display text-3xl leading-[1.05] sm:text-[2.75rem]">Find your peers.<br /> Learn from each other.</h2>
        <ul className="mt-6 hidden space-y-3 md:block">
          {features.map(({ icon: Icon, label }) => (
            <li key={label} className="flex items-center gap-3 text-sm text-blue-50">
              <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/12"><Icon size={17} aria-hidden /></span>
              {label}
            </li>
          ))}
        </ul>
      </div>
      <div className="px-6 py-7 sm:px-10 md:py-12">
        <h1 id="login-title" className="text-[1.75rem] font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-1 text-sm leading-relaxed text-ink-3">Log in with your WishMD email and password.</p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div aria-live="polite"><ErrorText>{error}</ErrorText></div>
          <Field label="Email">
            <input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" placeholder="you@example.com" required />
          </Field>
          <Field label="Password"><PasswordInput value={password} onChange={setPassword} autoComplete="current-password" /></Field>
          <div className="text-right text-sm"><Link href="/forgot" className="font-semibold text-brand hover:underline">Forgot password?</Link></div>
          <button className="btn btn-primary w-full" disabled={busy}>
            {busy ? 'Logging in…' : 'Log in'}
            <ArrowRight size={17} aria-hidden />
          </button>
        </form>
        <p className="mt-5 border-t border-line pt-4 text-center text-sm text-ink-3">
          New to WishMD? <Link href="/signup" className="font-semibold text-brand hover:underline">Create an account</Link>
        </p>
      </div>
    </section>
  );
}

export default function LoginPage() {
  return (
    <>
      <div className={styles.backdrop} aria-hidden="true">
        <HeartPulse className={styles.pulse} />
        <Stethoscope className={styles.stethoscope} />
        <ClipboardList className={styles.clipboard} />
        <UsersRound className={styles.peers} />
        <MessageCircle className={styles.chat} />
        <Plus className={styles.plusTop} />
        <Plus className={styles.plusBottom} />
      </div>
      <Suspense>
        <Login />
      </Suspense>
    </>
  );
}
