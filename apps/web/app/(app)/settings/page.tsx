'use client';

import { FormEvent, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RequireAuth } from '@/components/guards';
import { ThemePreferenceField } from '@/components/theme';
import { Card, ErrorText, Field, PageHeader, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { useMe, useSpecialties } from '@/lib/hooks';
import { isHcp, Me } from '@/lib/types';

function Settings({ me }: { me: Me }) {
  const toast = useToast();
  const router = useRouter();
  const { mutate } = useMe();
  const specialties = useSpecialties();
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [error, setError] = useState('');
  const [followed, setFollowed] = useState<string[]>(me.feed.followedSpecialtyIds);

  async function changePassword(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (pw.newPassword !== pw.confirm) return setError('The new passwords do not match');
    try {
      await api('/auth/password/change', { method: 'POST', json: { currentPassword: pw.currentPassword, newPassword: pw.newPassword } });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast('Password changed');
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <PageHeader title="Settings" subtitle={`Signed in as ${me.email}`} />
      <Card as="section">
        <h2 className="text-lg font-semibold">Appearance</h2>
        <p className="mb-4 mt-1 text-sm text-ink-3">Choose a color theme for this browser.</p>
        <ThemePreferenceField />
      </Card>
      <Card as="section">
        <h2 className="text-lg font-semibold">Password</h2>
        <form onSubmit={changePassword} className="mt-4 space-y-3">
          <ErrorText>{error}</ErrorText>
          <Field label="Current password"><input type="password" className="field" autoComplete="current-password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required /></Field>
          <Field label="New password" hint="At least 8 characters, with a letter and a number"><input type="password" className="field" autoComplete="new-password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required minLength={8} /></Field>
          <Field label="Confirm new password"><input type="password" className="field" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} required /></Field>
          <button className="btn btn-primary">Change password</button>
        </form>
      </Card>

      {isHcp(me) && (
        <Card as="section">
          <h2 className="text-lg font-semibold">Specialties I follow</h2>
          <p className="mt-1 text-sm text-ink-3">The “My specialty” feed shows your own specialty plus these.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {specialties.filter((s) => s.id !== me.professional?.specialty?.id).map((s) => {
              const on = followed.includes(s.id);
              return (
                <button key={s.id} type="button" onClick={() => setFollowed(on ? followed.filter((x) => x !== s.id) : [...followed, s.id].slice(0, 10))} className={`chip ${on ? 'chip-blue' : ''}`}>
                  {s.name}
                </button>
              );
            })}
          </div>
          <button className="btn btn-primary mt-4" onClick={async () => { await api('/feed/preferences', { method: 'PUT', json: { followedSpecialtyIds: followed } }); await mutate(); toast('Saved'); }}>
            Save
          </button>
        </Card>
      )}

      <Card as="section">
        <h2 className="text-lg font-semibold">Sessions</h2>
        <p className="mt-1 text-sm text-ink-3">Signed in on a phone or computer you no longer use? Sign out everywhere.</p>
        <button
          className="btn btn-glass mt-4"
          onClick={async () => {
            await api('/auth/logout-all', { method: 'POST' });
            await api('/auth/logout', { method: 'POST' });
            await mutate(null, { revalidate: false });
            router.replace('/login');
          }}
        >
          Sign out of all devices
        </button>
      </Card>
    </div>
  );
}

export default function SettingsPage() {
  return <RequireAuth>{(me) => <Settings me={me} />}</RequireAuth>;
}
