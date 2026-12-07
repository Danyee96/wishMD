'use client';

import { Camera, Plus, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useRef, useState } from 'react';
import { RequireAuth } from '@/components/guards';
import { Avatar, Card, ErrorText, Field, PageHeader, Spinner, useToast } from '@/components/ui';
import { api, fileUrl, upload } from '@/lib/api';
import { CITIES } from '@/lib/format';
import { useMe } from '@/lib/hooks';
import { Education, Experience, Me } from '@/lib/types';

function ImagePicker({ purpose, onDone, children }: { purpose: 'AVATAR' | 'COVER'; onDone: (id: string) => void; children: (busy: boolean, pick: () => void) => React.ReactNode }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  return (
    <>
      {children(busy, () => input.current?.click())}
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          setBusy(true);
          try {
            onDone((await upload(f, purpose)).id);
          } catch (err) {
            toast((err as Error).message, 'error');
          } finally {
            setBusy(false);
          }
        }}
      />
    </>
  );
}

function Editor({ me }: { me: Me }) {
  const { mutate } = useMe();
  const toast = useToast();
  const [basics, setBasics] = useState({
    name: me.name ?? '',
    headline: me.headline ?? '',
    about: me.about ?? '',
    city: me.city ?? '',
    phone: me.phone ?? '',
    showPhone: me.showPhone,
    handle: me.handle,
  });
  const [exp, setExp] = useState<Experience[]>(me.experiences);
  const [edu, setEdu] = useState<Education[]>(me.educations);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');

  async function save(what: string, run: () => Promise<unknown>) {
    setBusy(what);
    setError('');
    try {
      await run();
      await mutate();
      toast('Saved');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy('');
    }
  }

  const patchMe = (json: Record<string, unknown>) => save('photo', () => api('/me', { method: 'PATCH', json }));

  function saveBasics(e: FormEvent) {
    e.preventDefault();
    save('basics', () =>
      api('/me', {
        method: 'PATCH',
        json: { ...basics, headline: basics.headline || null, about: basics.about || null, city: basics.city || null, phone: basics.phone || null },
      }),
    );
  }

  const cover = fileUrl(me.coverFileId);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader
        title="Edit profile"
        subtitle="This is how members see you. Email is never shown."
        action={<Link href={`/in/${me.handle}`} className="btn btn-glass btn-sm">View profile</Link>}
      />
      <ErrorText>{error}</ErrorText>

      <section className="glass overflow-hidden !p-0">
        <ImagePicker purpose="COVER" onDone={(id) => patchMe({ coverFileId: id })}>
          {(b, pick) => (
            <button
              type="button"
              onClick={pick}
              className="group relative block h-36 w-full bg-gradient-to-r from-brand via-blue-500 to-sky-400"
              style={cover ? { backgroundImage: `url(${cover})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
            >
              <span className="absolute right-3 top-3 btn btn-glass btn-sm">{b ? <Spinner className="h-4 w-4" /> : <Camera className="h-4 w-4" />} Cover photo</span>
            </button>
          )}
        </ImagePicker>
        <div className="-mt-12 flex items-end gap-4 px-6 pb-5">
          <ImagePicker purpose="AVATAR" onDone={(id) => patchMe({ avatarFileId: id })}>
            {(b, pick) => (
              <button type="button" onClick={pick} className="relative rounded-full" aria-label="Change photo">
                <Avatar name={me.name} fileId={me.avatarFileId} size={104} className="ring-4 ring-surface" />
                <span className="absolute bottom-1 right-1 rounded-full bg-brand-solid p-2 text-white shadow">{b ? <Spinner className="h-4 w-4 text-white" /> : <Camera className="h-4 w-4" />}</span>
              </button>
            )}
          </ImagePicker>
          <p className="pb-2 text-sm text-ink-3">A clear photo of your face helps colleagues recognise you.</p>
        </div>
      </section>

      <Card as="section">
        <form onSubmit={saveBasics} className="grid gap-4 sm:grid-cols-2">
          <h2 className="text-lg font-semibold sm:col-span-2">Basics</h2>
          <Field label="Full name"><input className="field" value={basics.name} onChange={(e) => setBasics({ ...basics, name: e.target.value })} required minLength={2} maxLength={80} /></Field>
          <Field label="City">
            <input className="field" list="cities" value={basics.city} onChange={(e) => setBasics({ ...basics, city: e.target.value })} maxLength={60} />
            <datalist id="cities">{CITIES.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label="Headline" hint="E.g. Consultant Cardiologist at Mayo Hospital" className="sm:col-span-2">
            <input className="field" value={basics.headline} onChange={(e) => setBasics({ ...basics, headline: e.target.value })} maxLength={120} />
          </Field>
          <Field label="About" className="sm:col-span-2">
            <textarea className="field" rows={5} value={basics.about} onChange={(e) => setBasics({ ...basics, about: e.target.value })} maxLength={2600} />
          </Field>
          <Field label="Phone (optional)">
            <input className="field" value={basics.phone} onChange={(e) => setBasics({ ...basics, phone: e.target.value })} placeholder="+92 300 1234567" />
          </Field>
          <Field label="Profile link" hint={`wishmd.pk/in/${basics.handle}`}>
            <input className="field" value={basics.handle} onChange={(e) => setBasics({ ...basics, handle: e.target.value.toLowerCase() })} pattern="[a-z0-9-]{3,40}" />
          </Field>
          <label className="flex items-center gap-2 text-sm text-ink-2 sm:col-span-2">
            <input type="checkbox" checked={basics.showPhone} onChange={(e) => setBasics({ ...basics, showPhone: e.target.checked })} className="h-4 w-4 accent-brand-solid" />
            Show my phone number to signed-in members
          </label>
          <div className="sm:col-span-2">
            <button className="btn btn-primary" disabled={busy === 'basics'}>{busy === 'basics' ? 'Saving…' : 'Save basics'}</button>
          </div>
        </form>
      </Card>

      <Card as="section">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Experience</h2>
          <button type="button" className="btn btn-glass btn-sm" onClick={() => setExp([...exp, { title: '', organization: '', startDate: '', current: true }])}>
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
        <div className="mt-4 space-y-4">
          {exp.length === 0 && <p className="text-sm text-ink-3">Add your current and past roles: house job, residency, hospital posts.</p>}
          {exp.map((e, i) => {
            const set = (p: Partial<Experience>) => setExp(exp.map((x, j) => (j === i ? { ...x, ...p } : x)));
            return (
              <div key={i} className="grid gap-3 rounded-2xl border border-line bg-surface/50 p-4 sm:grid-cols-2">
                <input className="field" placeholder="Title, e.g. Registrar" value={e.title} onChange={(ev) => set({ title: ev.target.value })} />
                <input className="field" placeholder="Hospital or organisation" value={e.organization} onChange={(ev) => set({ organization: ev.target.value })} />
                <input className="field" placeholder="Location" value={e.location ?? ''} onChange={(ev) => set({ location: ev.target.value })} />
                <label className="flex items-center gap-2 text-sm text-ink-2">
                  <input type="checkbox" checked={!!e.current} onChange={(ev) => set({ current: ev.target.checked })} className="h-4 w-4 accent-brand-solid" /> I work here now
                </label>
                <Field label="Start"><input type="month" className="field" value={e.startDate} onChange={(ev) => set({ startDate: ev.target.value })} /></Field>
                {!e.current && <Field label="End"><input type="month" className="field" value={e.endDate ?? ''} onChange={(ev) => set({ endDate: ev.target.value })} /></Field>}
                <textarea className="field sm:col-span-2" rows={2} placeholder="What you do (optional)" value={e.description ?? ''} onChange={(ev) => set({ description: ev.target.value })} />
                <button type="button" className="btn btn-ghost btn-sm justify-self-start text-bad" onClick={() => setExp(exp.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /> Remove</button>
              </div>
            );
          })}
        </div>
        <button
          className="btn btn-primary mt-4"
          disabled={busy === 'exp' || exp.some((e) => !e.title || !e.organization || !e.startDate)}
          onClick={() =>
            save('exp', () =>
              api('/me/experiences', {
                method: 'PUT',
                json: { items: exp.map(({ id: _id, ...e }) => ({ ...e, location: e.location || undefined, description: e.description || undefined, endDate: e.current ? null : e.endDate || null })) },
              }),
            )
          }
        >
          {busy === 'exp' ? 'Saving…' : 'Save experience'}
        </button>
      </Card>

      <Card as="section">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">Education</h2>
          <button type="button" className="btn btn-glass btn-sm" onClick={() => setEdu([...edu, { school: '' }])}>
            <Plus className="h-4 w-4" /> Add
          </button>
        </div>
        <div className="mt-4 space-y-4">
          {edu.length === 0 && <p className="text-sm text-ink-3">MBBS, BDS, FCPS, nursing school, and other degrees.</p>}
          {edu.map((e, i) => {
            const set = (p: Partial<Education>) => setEdu(edu.map((x, j) => (j === i ? { ...x, ...p } : x)));
            return (
              <div key={i} className="grid gap-3 rounded-2xl border border-line bg-surface/50 p-4 sm:grid-cols-2">
                <input className="field sm:col-span-2" placeholder="School or college" value={e.school} onChange={(ev) => set({ school: ev.target.value })} />
                <input className="field" placeholder="Degree, e.g. MBBS" value={e.degree ?? ''} onChange={(ev) => set({ degree: ev.target.value })} />
                <input className="field" placeholder="Field, e.g. Medicine" value={e.field ?? ''} onChange={(ev) => set({ field: ev.target.value })} />
                <input className="field" type="number" placeholder="Start year" value={e.startYear ?? ''} onChange={(ev) => set({ startYear: ev.target.value ? Number(ev.target.value) : null })} />
                <input className="field" type="number" placeholder="End year" value={e.endYear ?? ''} onChange={(ev) => set({ endYear: ev.target.value ? Number(ev.target.value) : null })} />
                <button type="button" className="btn btn-ghost btn-sm justify-self-start text-bad" onClick={() => setEdu(edu.filter((_, j) => j !== i))}><Trash2 className="h-4 w-4" /> Remove</button>
              </div>
            );
          })}
        </div>
        <button
          className="btn btn-primary mt-4"
          disabled={busy === 'edu' || edu.some((e) => !e.school)}
          onClick={() =>
            save('edu', () =>
              api('/me/educations', {
                method: 'PUT',
                json: { items: edu.map(({ id: _id, ...e }) => ({ school: e.school, degree: e.degree || undefined, field: e.field || undefined, startYear: e.startYear || undefined, endYear: e.endYear || undefined, description: e.description || undefined })) },
              }),
            )
          }
        >
          {busy === 'edu' ? 'Saving…' : 'Save education'}
        </button>
      </Card>
    </div>
  );
}

export default function EditProfilePage() {
  return <RequireAuth>{(me) => <Editor me={me} />}</RequireAuth>;
}
