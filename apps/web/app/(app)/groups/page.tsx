'use client';

import { Plus, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import useSWR from 'swr';
import { GroupTypeChip } from '@/components/group-bits';
import { RequireAuth } from '@/components/guards';
import { Card, ErrorText, Field, PageHeader, PageLoader, Tabs } from '@/components/ui';
import { api } from '@/lib/api';
import { useSpecialties } from '@/lib/hooks';
import { Group, isHcp, Me } from '@/lib/types';

function Groups({ me }: { me: Me }) {
  const { data } = useSWR<Group[]>('/groups');
  const [tab, setTab] = useState<'mine' | 'discover'>('mine');
  const [creating, setCreating] = useState(false);
  if (!data) return <PageLoader />;
  const mine = data.filter((g) => g.myRole);
  const list = tab === 'mine' ? mine : data.filter((g) => !g.myRole);

  return (
    <div className="mx-auto max-w-4xl">
      <PageHeader
        title="Groups"
        subtitle="Specialty groups for verified HCPs, and open communities for everyone."
        action={<button className="btn btn-primary btn-sm" onClick={() => setCreating((c) => !c)}><Plus className="h-4 w-4" /> New group</button>}
      />
      {creating && <CreateGroup me={me} />}
      <Tabs value={tab} onChange={setTab} items={[{ value: 'mine', label: 'My groups', count: mine.length }, { value: 'discover', label: 'Discover' }]} />
      <div className="mt-5 grid gap-4 sm:grid-cols-2">
        {list.length === 0 && <p className="text-ink-3">{tab === 'mine' ? 'You have not joined a group yet.' : 'No other groups to show.'}</p>}
        {list.map((g) => (
          <Link key={g.id} href={`/groups/${g.slug}`} className="glass block p-5 transition hover:bg-surface/80">
            <div className="flex items-start gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-tint text-brand"><UsersRound className="h-6 w-6" /></span>
              <div className="min-w-0">
                <p className="font-semibold">{g.name}</p>
                <p className="text-sm text-ink-3">{g.memberCount} member{g.memberCount === 1 ? '' : 's'}{g.official ? ' · by WishMD' : ''}</p>
              </div>
            </div>
            {g.description && <p className="mt-3 line-clamp-2 text-sm text-ink-2">{g.description}</p>}
            <div className="mt-3"><GroupTypeChip type={g.type} /></div>
          </Link>
        ))}
      </div>
    </div>
  );
}

function CreateGroup({ me }: { me: Me }) {
  const specialties = useSpecialties();
  const router = useRouter();
  const [form, setForm] = useState({ name: '', description: '', type: 'PUBLIC', specialtyId: '' });
  const [error, setError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const g = await api<{ slug: string }>('/groups', { method: 'POST', json: { ...form, specialtyId: form.specialtyId || undefined } });
      router.push(`/groups/${g.slug}`);
    } catch (err) {
      setError((err as Error).message);
    }
  }
  return (
    <Card className="mb-5">
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
        <ErrorText>{error}</ErrorText>
        <Field label="Group name" className="sm:col-span-2"><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required minLength={3} maxLength={80} /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea className="field" rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={600} /></Field>
        <Field label="Who can join">
          <select className="field" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="PUBLIC">Public: anyone</option>
            {isHcp(me) && <option value="HCP_ONLY">Verified HCPs only</option>}
            <option value="PRIVATE">Private: people I add</option>
          </select>
        </Field>
        <Field label="Specialty (optional)">
          <select className="field" value={form.specialtyId} onChange={(e) => setForm({ ...form, specialtyId: e.target.value })}>
            <option value="">None</option>
            {specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </Field>
        <button className="btn btn-primary sm:col-span-2 sm:justify-self-start">Create group</button>
      </form>
    </Card>
  );
}

export default function GroupsPage() {
  return <RequireAuth>{(me) => <Groups me={me} />}</RequireAuth>;
}
