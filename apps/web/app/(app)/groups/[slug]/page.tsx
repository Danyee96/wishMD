'use client';

import { Lock, UserPlus, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { FeedView } from '@/components/feed';
import { GroupTypeChip } from '@/components/group-bits';
import { RequireAuth } from '@/components/guards';
import { PersonRow } from '@/components/people';
import { Empty, PageLoader, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import type { Group, Person } from '@/lib/types';

function GroupView({ slug }: { slug: string }) {
  const { data: g, mutate } = useSWR<Group>(`/groups/${slug}`);
  const toast = useToast();
  const [handle, setHandle] = useState('');
  const { data: members, mutate: mutateMembers } = useSWR<(Person & { groupRole: string })[]>(g && !g.locked ? `/groups/${g.id}/members` : null);
  if (!g) return <PageLoader />;

  async function act(path: string) {
    try {
      await api(path, { method: 'POST' });
      mutate();
      mutateMembers();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-4">
        <section className="glass p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="flex items-start gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-tint text-brand"><UsersRound className="h-7 w-7" /></span>
              <div>
                <h1 className="text-2xl font-semibold tracking-tight">{g.name}</h1>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-ink-3">
                  <GroupTypeChip type={g.type} /> {g.memberCount} members {g.official && '· by WishMD'}
                </p>
              </div>
            </div>
            {g.myRole ? (
              <button className="btn btn-glass btn-sm" onClick={() => confirm('Leave this group?') && act(`/groups/${g.id}/leave`)}>Joined</button>
            ) : g.type !== 'PRIVATE' && !g.locked ? (
              <button className="btn btn-primary btn-sm" onClick={() => act(`/groups/${g.id}/join`)}>Join group</button>
            ) : null}
          </div>
          {g.description && <p className="mt-4 text-[15px] text-ink-2">{g.description}</p>}
        </section>
        {g.locked ? (
          <Empty
            icon={<Lock className="h-6 w-6" />}
            title={g.type === 'HCP_ONLY' ? 'For verified healthcare professionals' : 'This group is private'}
            body={g.type === 'HCP_ONLY' ? 'Verify your licence to read and join this group.' : 'Only people added by a group admin can see it.'}
            action={g.type === 'HCP_ONLY' ? <Link href="/verify" className="btn btn-primary">Get verified</Link> : undefined}
          />
        ) : (
          <FeedView groupId={g.id} composer={!!g.myRole} />
        )}
      </div>
      {!g.locked && (
        <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
          {g.myRole === 'ADMIN' && (
            <form
              className="glass space-y-2 p-5"
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await api(`/groups/${g.id}/members`, { method: 'POST', json: { handle } });
                  setHandle('');
                  mutateMembers();
                  toast('Added');
                } catch (err) {
                  toast((err as Error).message, 'error');
                }
              }}
            >
              <h2 className="font-semibold">Add a member</h2>
              <input className="field" placeholder="Profile link, e.g. ayesha-khan" value={handle} onChange={(e) => setHandle(e.target.value)} />
              <button className="btn btn-primary btn-sm"><UserPlus className="h-4 w-4" /> Add</button>
            </form>
          )}
          <section className="glass p-5">
            <h2 className="font-semibold">Members</h2>
            <div className="mt-4 space-y-3">
              {members?.slice(0, 12).map((m) => <PersonRow key={m.id} person={m} size={38} meta={m.groupRole === 'ADMIN' ? <span className="text-xs text-brand">Admin</span> : undefined} />)}
            </div>
          </section>
        </aside>
      )}
    </div>
  );
}

export default function GroupPage() {
  const { slug } = useParams<{ slug: string }>();
  return <RequireAuth>{() => <GroupView slug={slug} />}</RequireAuth>;
}
