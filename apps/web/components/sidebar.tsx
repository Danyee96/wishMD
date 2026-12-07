'use client';

import { BadgeCheck, Hash, Sparkles } from 'lucide-react';
import Link from 'next/link';
import useSWR from 'swr';
import { fileUrl } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import { isVerified, Me, Person } from '@/lib/types';
import { ConnectButton, HcpBadge, PersonRow } from './people';
import { Avatar } from './ui';

/** Left rail: who you are, your badge and the verify prompt. */
export function ProfileCard({ me }: { me: Me }) {
  const cover = fileUrl(me.coverFileId);
  const person = {
    verified: !!me.professional?.verified || me.role === 'STUDENT',
    profession: me.professional?.profession ?? null,
    specialty: me.professional?.specialty?.name ?? null,
    role: me.role,
  };
  return (
    <div className="glass overflow-hidden !p-0">
      <div className="h-16 bg-gradient-to-r from-brand to-sky-400" style={cover ? { backgroundImage: `url(${cover})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined} />
      <div className="-mt-8 px-5 pb-5">
        <Link href={`/in/${me.handle}`}>
          <Avatar name={me.name} fileId={me.avatarFileId} size={64} className="ring-4 ring-surface" />
        </Link>
        <Link href={`/in/${me.handle}`} className="mt-2 block font-semibold hover:text-brand">{me.name}</Link>
        <HcpBadge person={person} />
        {me.headline && <p className="mt-1 text-sm text-ink-3">{me.headline}</p>}
        <div className="mt-4 space-y-1.5 border-t border-line pt-3 text-sm">
          <Link href="/network" className="flex justify-between text-ink-2 hover:text-brand">
            <span>Connection requests</span>
            <span className="font-semibold text-brand">{me.pendingConnections}</span>
          </Link>
          <Link href="/saved" className="block text-ink-2 hover:text-brand">Saved posts</Link>
          <Link href="/profile/edit" className="block text-ink-2 hover:text-brand">Edit profile</Link>
        </div>
        {!isVerified(me) && (
          <Link href="/verify" className="mt-4 flex items-start gap-2 rounded-2xl bg-brand/[0.07] p-3 text-[13px] text-ink-2 hover:bg-brand/10">
            <BadgeCheck className="h-5 w-5 shrink-0 text-brand" />
            <span><b className="text-ink">Healthcare professional?</b> Get your verified badge and HCP-only feeds.</span>
          </Link>
        )}
      </div>
    </div>
  );
}

export function Trending() {
  const { data } = useSWR<{ tag: string; n: number }[]>('/trending');
  if (!data?.length) return null;
  return (
    <div className="glass p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Hash className="h-4 w-4 text-brand" /> Trending this week</h2>
      <ul className="mt-3 space-y-2">
        {data.map((t) => (
          <li key={t.tag}>
            <Link href={`/feed?tag=${encodeURIComponent(t.tag)}`} className="flex justify-between text-sm hover:text-brand">
              <span className="font-medium">#{t.tag}</span>
              <span className="text-ink-3">{t.n} post{t.n === 1 ? '' : 's'}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Suggestions({ limit = 4 }: { limit?: number }) {
  const { me } = useMe();
  const { data } = useSWR<Person[]>(me ? '/network/suggestions' : null);
  if (!data?.length) return null;
  return (
    <div className="glass p-5">
      <h2 className="flex items-center gap-2 font-semibold"><Sparkles className="h-4 w-4 text-brand" /> People you may know</h2>
      <div className="mt-3 space-y-4">
        {data.slice(0, limit).map((p) => (
          <PersonRow key={p.id} person={p} size={42} action={<ConnectButton userId={p.id} initial="NONE" compact />} />
        ))}
      </div>
      <Link href="/network" className="mt-4 block text-sm font-semibold text-brand">See all</Link>
    </div>
  );
}
