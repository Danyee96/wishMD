'use client';

import { UsersRound } from 'lucide-react';
import useSWR from 'swr';
import { RequireAuth } from '@/components/guards';
import { ConnectButton, PersonRow } from '@/components/people';
import { Empty, PageHeader, PageLoader } from '@/components/ui';
import { useMe } from '@/lib/hooks';
import type { Person } from '@/lib/types';

function Network() {
  const { mutate: refreshMe } = useMe();
  const { data: req, mutate } = useSWR<{ incoming: (Person & { at: string })[]; outgoing: (Person & { at: string })[] }>('/network/requests');
  const { data: mine, mutate: mutateMine } = useSWR<Person[]>('/network/connections');
  const { data: suggestions } = useSWR<Person[]>('/network/suggestions');
  const refresh = () => { mutate(); mutateMine(); refreshMe(); };
  if (!req || !mine) return <PageLoader />;

  return (
    <div className="mx-auto grid max-w-5xl grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="space-y-5">
        <PageHeader title="My network" subtitle={`${mine.length} connection${mine.length === 1 ? '' : 's'}`} />
        {req.incoming.length > 0 && (
          <section className="glass p-5">
            <h2 className="font-semibold">Invitations ({req.incoming.length})</h2>
            <div className="mt-4 space-y-4">
              {req.incoming.map((p) => <PersonRow key={p.id} person={p} action={<ConnectButton userId={p.id} initial="PENDING_IN" small onChange={refresh} />} />)}
            </div>
          </section>
        )}
        <section className="glass p-5">
          <h2 className="font-semibold">Connections</h2>
          {mine.length === 0 ? (
            <div className="mt-4"><Empty icon={<UsersRound className="h-6 w-6" />} title="No connections yet" body="Connect with colleagues, classmates and people you trust." /></div>
          ) : (
            <div className="mt-4 space-y-4">
              {mine.map((p) => <PersonRow key={p.id} person={p} action={<ConnectButton userId={p.id} initial="CONNECTED" small onChange={refresh} />} />)}
            </div>
          )}
        </section>
        {req.outgoing.length > 0 && (
          <section className="glass p-5">
            <h2 className="font-semibold">Sent ({req.outgoing.length})</h2>
            <div className="mt-4 space-y-4">
              {req.outgoing.map((p) => <PersonRow key={p.id} person={p} action={<ConnectButton userId={p.id} initial="PENDING_OUT" small onChange={refresh} />} />)}
            </div>
          </section>
        )}
      </div>
      <aside className="space-y-5 lg:pt-[76px]">
        <section className="glass p-5">
          <h2 className="font-semibold">People you may know</h2>
          <div className="mt-4 space-y-4">
            {suggestions?.length ? suggestions.map((p) => <PersonRow key={p.id} person={p} size={42} action={<ConnectButton userId={p.id} initial="NONE" compact onChange={refresh} />} />) : <p className="text-sm text-ink-3">No suggestions right now.</p>}
          </div>
        </section>
      </aside>
    </div>
  );
}

export default function NetworkPage() {
  return <RequireAuth>{() => <Network />}</RequireAuth>;
}
