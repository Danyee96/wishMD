'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { CodeInput, PasswordInput, passwordOk } from '@/components/auth-bits';
import { Card, ErrorText, Field } from '@/components/ui';
import { api } from '@/lib/api';
import { useMe } from '@/lib/hooks';

export default function ForgotPage() {
  const router = useRouter();
  const { mutate } = useMe();
  const [step, setStep] = useState<'email' | 'reset'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function send(e?: FormEvent) {
    e?.preventDefault();
    setBusy(true);
    setError('');
    try {
      await api('/auth/password/forgot', { method: 'POST', json: { email } });
      setStep('reset');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function reset(e: FormEvent) {
    e.preventDefault();
    if (!passwordOk(password)) return setError('Password needs at least 8 characters, with a letter and a number');
    setBusy(true);
    setError('');
    try {
      await api('/auth/password/reset', { method: 'POST', json: { email, code, password } });
      await mutate();
      router.replace('/feed');
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="mx-auto max-w-md !p-7">
      {step === 'email' ? (
        <form onSubmit={send} className="space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
          <p className="text-ink-3">Enter your email. If it has an account, we’ll send a 6-digit code.</p>
          <ErrorText>{error}</ErrorText>
          <Field label="Email"><input type="email" className="field" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus /></Field>
          <button className="btn btn-primary w-full" disabled={busy}>{busy ? 'Sending…' : 'Send code'}</button>
          <p className="text-center text-sm"><Link href="/login" className="font-semibold text-brand">Back to log in</Link></p>
        </form>
      ) : (
        <form onSubmit={reset} className="space-y-4">
          <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
          <p className="text-ink-3">Enter the code sent to <b className="text-ink">{email}</b>.</p>
          <ErrorText>{error}</ErrorText>
          <CodeInput value={code} onChange={setCode} />
          <Field label="New password" hint="At least 8 characters, with a letter and a number"><PasswordInput value={password} onChange={setPassword} autoComplete="new-password" /></Field>
          <button className="btn btn-primary w-full" disabled={busy || code.length !== 6}>{busy ? 'Saving…' : 'Save and log in'}</button>
          <button type="button" className="w-full text-sm font-semibold text-brand" onClick={() => send()}>Send a new code</button>
        </form>
      )}
    </Card>
  );
}
