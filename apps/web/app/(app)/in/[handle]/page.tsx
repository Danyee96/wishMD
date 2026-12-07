'use client';

import { BadgeCheck, Briefcase, Ban, GraduationCap, MapPin, MessageCircle, Pencil, Phone, UserCheck, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { PostCard } from '@/components/feed';
import { ConnectButton, HcpBadge } from '@/components/people';
import { ReportButton } from '@/components/report-button';
import { Avatar, Empty, PageLoader, useToast } from '@/components/ui';
import { api, fileUrl } from '@/lib/api';
import { useMe } from '@/lib/hooks';
import { Post, Profile, PROFESSION_LABEL } from '@/lib/types';

const ym = (s?: string | null) => {
  if (!s) return '';
  const [y, m] = s.split('-');
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][Number(m) - 1]} ${y}`;
};

export default function ProfilePage() {
  const { handle } = useParams<{ handle: string }>();
  const { me, loading } = useMe();
  const { data: p, error, mutate } = useSWR<Profile>(loading ? null : `/profiles/${handle}`);
  const router = useRouter();
  const toast = useToast();
  const [following, setFollowing] = useState<boolean | null>(null);

  if (loading || (!p && !error)) return <PageLoader />;
  if (error || !p) return <div className="mx-auto max-w-xl pt-6"><Empty title="Profile not found" /></div>;

  const isFollowing = following ?? p.viewer.following;
  const cover = fileUrl(p.coverFileId);
  const person = {
    verified: !!p.professional,
    profession: p.professional?.profession ?? null,
    specialty: p.professional?.specialty?.name ?? null,
    role: p.role,
  };

  async function toggleFollow() {
    if (!me) return router.push(`/login?next=/in/${handle}`);
    const r = await api<{ following: boolean }>(`/network/follow/${p!.id}`, { method: isFollowing ? 'DELETE' : 'POST' });
    setFollowing(r.following);
  }
  async function message() {
    if (!me) return router.push(`/login?next=/in/${handle}`);
    try {
      const r = await api<{ id: string }>('/conversations/direct', { method: 'POST', json: { userId: p!.id } });
      router.push(`/messages/${r.id}`);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  async function block() {
    if (!confirm(p!.viewer.blocked ? 'Unblock this member?' : 'Block this member? You will not see each other’s posts or messages.')) return;
    await api(`/network/block/${p!.id}`, { method: p!.viewer.blocked ? 'DELETE' : 'POST' });
    mutate();
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="min-w-0 space-y-5">
        <section className="glass overflow-hidden !p-0">
          <div
            className="h-36 bg-gradient-to-r from-brand via-blue-500 to-sky-400 sm:h-48"
            style={cover ? { backgroundImage: `url(${cover})`, backgroundSize: 'cover', backgroundPosition: 'center' } : undefined}
          />
          <div className="px-5 pb-6 sm:px-8">
            <div className="-mt-14 flex items-end justify-between gap-3">
              <Avatar name={p.name} fileId={p.avatarFileId} size={120} className="ring-4 ring-surface" />
              {p.viewer.isMe && (
                <Link href="/profile/edit" className="btn btn-glass btn-sm"><Pencil className="h-4 w-4" /> Edit profile</Link>
              )}
            </div>
            <h1 className="mt-3 text-[26px] font-semibold tracking-tight">{p.name}</h1>
            <HcpBadge person={person} className="!text-[13px]" />
            {p.headline && <p className="mt-1 text-[16px] text-ink-2">{p.headline}</p>}
            <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-3">
              {p.city && <span className="flex items-center gap-1"><MapPin className="h-4 w-4" /> {p.city}</span>}
              {p.phone && <span className="flex items-center gap-1"><Phone className="h-4 w-4" /> {p.phone}</span>}
              <span className="font-semibold text-brand">{p.counts.connections} connections</span>
              <span>{p.counts.followers} followers</span>
            </p>
            {!p.viewer.isMe && (
              <div className="mt-4 flex flex-wrap gap-2">
                {me ? (
                  <ConnectButton userId={p.id} initial={p.viewer.connection} onChange={() => mutate()} />
                ) : (
                  <Link href={`/login?next=/in/${handle}`} className="btn btn-primary"><UserPlus className="h-4 w-4" /> Connect</Link>
                )}
                <button className="btn btn-glass" onClick={toggleFollow}>
                  {isFollowing ? <><UserCheck className="h-4 w-4" /> Following</> : 'Follow'}
                </button>
                <button className="btn btn-glass" onClick={message}><MessageCircle className="h-4 w-4" /> Message</button>
                {me && (
                  <>
                    <button className="btn btn-ghost btn-sm" onClick={block}><Ban className="h-4 w-4" /> {p.viewer.blocked ? 'Unblock' : 'Block'}</button>
                    <ReportButton type="USER" id={p.id} />
                  </>
                )}
              </div>
            )}
          </div>
        </section>

        {p.about && (
          <section className="glass p-5 sm:p-6">
            <h2 className="text-lg font-semibold">About</h2>
            <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink-2">{p.about}</p>
          </section>
        )}

        <Activity handle={handle} name={p.name} />

        {p.experiences.length > 0 && (
          <section className="glass p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Experience</h2>
            <ul className="mt-3 space-y-4">
              {p.experiences.map((e, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tint text-brand"><Briefcase className="h-5 w-5" /></span>
                  <div>
                    <p className="font-semibold">{e.title}</p>
                    <p className="text-sm text-ink-2">{e.organization}{e.location ? ` · ${e.location}` : ''}</p>
                    <p className="text-sm text-ink-3">{ym(e.startDate)} – {e.current ? 'Present' : ym(e.endDate)}</p>
                    {e.description && <p className="mt-1 whitespace-pre-line text-sm text-ink-2">{e.description}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}

        {p.educations.length > 0 && (
          <section className="glass p-5 sm:p-6">
            <h2 className="text-lg font-semibold">Education</h2>
            <ul className="mt-3 space-y-4">
              {p.educations.map((e, i) => (
                <li key={i} className="flex gap-3">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-tint text-brand"><GraduationCap className="h-5 w-5" /></span>
                  <div>
                    <p className="font-semibold">{e.school}</p>
                    <p className="text-sm text-ink-2">{[e.degree, e.field].filter(Boolean).join(', ')}</p>
                    {(e.startYear || e.endYear) && <p className="text-sm text-ink-3">{e.startYear ?? ''} – {e.endYear ?? ''}</p>}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>

      <aside className="space-y-5 lg:sticky lg:top-24 lg:self-start">
        {p.professional ? (
          <section className="glass p-5">
            <h2 className="flex items-center gap-2 font-semibold"><BadgeCheck className="h-5 w-5 text-brand" /> Verified credential</h2>
            <dl className="mt-3 space-y-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-ink-3">Profession</dt><dd className="font-medium">{PROFESSION_LABEL[p.professional.profession]}</dd></div>
              {p.professional.specialty && <div className="flex justify-between gap-3"><dt className="text-ink-3">Specialty</dt><dd className="font-medium">{p.professional.specialty.name}</dd></div>}
              <div className="flex justify-between gap-3"><dt className="text-ink-3">Registered with</dt><dd className="font-medium">{p.professional.council}</dd></div>
              {p.professional.verifiedAt && <div className="flex justify-between gap-3"><dt className="text-ink-3">Verified</dt><dd className="font-medium">{new Date(p.professional.verifiedAt).toLocaleDateString('en-PK', { month: 'short', year: 'numeric' })}</dd></div>}
            </dl>
            <p className="mt-3 text-xs text-ink-3">Checked by the WishMD team against licence and ID documents.</p>
          </section>
        ) : p.viewer.isMe ? (
          <Link href="/verify" className="glass block p-5 hover:bg-surface/80">
            <BadgeCheck className="h-6 w-6 text-brand" />
            <p className="mt-2 font-semibold">Add your verified badge</p>
            <p className="text-sm text-ink-3">Healthcare professionals verify their licence to unlock HCP-only content.</p>
          </Link>
        ) : null}
        <section className="glass p-5 text-sm text-ink-3">
          Profile link: <span className="font-medium text-ink">wishmd.pk/in/{p.handle}</span>
          <br />
          Member since {new Date(p.createdAt).toLocaleDateString('en-PK', { month: 'long', year: 'numeric' })}
        </section>
      </aside>
    </div>
  );
}

function Activity({ handle, name }: { handle: string; name: string }) {
  const { data, size, setSize, mutate } = useSWRInfinite<{ items: Post[]; nextCursor: string | null }>((i, prev) =>
    prev && !prev.nextCursor ? null : `/profiles/${handle}/posts${prev?.nextCursor ? `?cursor=${prev.nextCursor}` : ''}`,
  );
  const items = data?.flatMap((d) => d.items) ?? [];
  if (!data) return null;
  return (
    <section className="space-y-4">
      <h2 className="px-1 text-lg font-semibold">Activity</h2>
      {items.length === 0 ? (
        <p className="glass p-5 text-sm text-ink-3">{name} hasn’t posted anything you can see yet.</p>
      ) : (
        items.map((p) => <PostCard key={p.id} post={p} onChange={() => mutate()} />)
      )}
      {data[data.length - 1]?.nextCursor && (
        <button className="btn btn-glass mx-auto flex" onClick={() => setSize(size + 1)}>Show more</button>
      )}
    </section>
  );
}
