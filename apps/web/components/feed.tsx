'use client';

import clsx from 'clsx';
import {
  Bookmark,
  ClipboardList,
  Globe,
  Lightbulb,
  Link2,
  Lock,
  MessageSquare,
  MoreHorizontal,
  Newspaper,
  Pencil,
  Repeat2,
  ShieldCheck,
  Stethoscope,
  ThumbsUp,
  Trash2,
  HeartHandshake,
} from 'lucide-react';
import Link from 'next/link';
import { FormEvent, Fragment, ReactNode, useState } from 'react';
import useSWR from 'swr';
import useSWRInfinite from 'swr/infinite';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useMe, useSpecialties } from '@/lib/hooks';
import {
  Audience,
  AUDIENCE_LABEL,
  FeedFilter,
  isHcp,
  Person,
  Post,
  PostCore,
  ReactionType,
} from '@/lib/types';
import { MediaGallery } from './media';
import { HcpBadge, PersonLink } from './people';
import { ReportButton } from './report-button';
import { Avatar, Empty, Spinner, useToast } from './ui';
import { ACCEPT_MEDIA, Uploaded, Uploader } from './uploader';

interface Page {
  items: Post[];
  nextCursor: string | null;
  filter?: FeedFilter;
  sort?: 'TOP' | 'LATEST';
  filters?: FeedFilter[];
}

const FILTER_LABEL: Record<FeedFilter, string> = {
  ALL: 'All',
  GENERAL: 'General',
  SPECIALTY: 'My specialty',
  HCP: 'HCPs only',
  FOLLOWING: 'Following',
};

export const REACTIONS: { type: ReactionType; label: string; icon: typeof ThumbsUp }[] = [
  { type: 'LIKE', label: 'Like', icon: ThumbsUp },
  { type: 'INSIGHTFUL', label: 'Insightful', icon: Lightbulb },
  { type: 'SUPPORT', label: 'Support', icon: HeartHandshake },
];

export function AudienceChip({ audience, specialty }: { audience: Audience; specialty?: string | null }) {
  if (audience === 'EVERYONE') return <Globe className="h-3.5 w-3.5" aria-label="Everyone" />;
  return (
    <span className="chip chip-blue !h-6 !px-2 text-[11px]">
      {audience === 'HCP' ? <ShieldCheck className="h-3 w-3" /> : <Lock className="h-3 w-3" />}
      {audience === 'HCP' ? 'HCPs only' : `${specialty ?? 'Specialty'} only`}
    </span>
  );
}

/** Post text with #tags turned into links. */
function Body({ text }: { text: string }) {
  const parts = text.split(/(#[\p{L}\p{N}_]{2,40})/gu);
  return (
    <p className="whitespace-pre-line text-[15px] leading-relaxed text-ink">
      {parts.map((p, i) =>
        p.startsWith('#') ? (
          <Link key={i} href={`/feed?tag=${encodeURIComponent(p.slice(1).toLowerCase())}`} className="font-medium text-brand hover:underline">
            {p}
          </Link>
        ) : (
          <Fragment key={i}>{p}</Fragment>
        ),
      )}
    </p>
  );
}

export function AuthorHead({ author, post, right }: { author: Person; post: PostCore; right?: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <PersonLink person={author} className="shrink-0">
        <Avatar name={author.name} fileId={author.avatarFileId} size={46} />
      </PersonLink>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2">
          <PersonLink person={author} className="truncate font-semibold">{author.name}</PersonLink>
          <HcpBadge person={author} />
        </div>
        {author.headline && <p className="truncate text-[13px] text-ink-3">{author.headline}</p>}
        <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12px] text-ink-3">
          <Link href={`/p/${post.id}`} className="hover:underline">{timeAgo(post.createdAt)}</Link>
          {post.editedAt && <span>· edited</span>}
          <span>·</span>
          <AudienceChip audience={post.audience} specialty={post.specialty?.name} />
          {post.group && (
            <Link href={`/groups/${post.group.slug}`} className="chip !h-6 !px-2 text-[11px] text-ink-2 hover:bg-surface-hover hover:text-ink">
              {post.group.name}
            </Link>
          )}
        </p>
      </div>
      {right}
    </div>
  );
}

function CaseBlock({ c }: { c: NonNullable<PostCore['caseData']> }) {
  const rows = [
    ['Patient', [c.ageBand && `${c.ageBand} years`, c.sex && c.sex.toLowerCase()].filter(Boolean).join(', ')],
    ['History', c.history],
    ['Findings', c.findings],
  ].filter(([, v]) => v);
  return (
    <div className="mt-3 rounded-2xl border border-brand/15 bg-brand/[0.04] p-4">
      <p className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-brand">
        <Stethoscope className="h-4 w-4" /> Clinical case
      </p>
      <dl className="mt-2 space-y-1.5 text-[14px]">
        {rows.map(([k, v]) => (
          <div key={k} className="flex gap-2">
            <dt className="w-20 shrink-0 font-semibold text-ink-2">{k}</dt>
            <dd className="whitespace-pre-line text-ink">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 rounded-xl bg-surface/80 px-3 py-2 text-[15px] font-medium">Question: {c.question}</p>
    </div>
  );
}

export function FeedView({ groupId, tag, composer = true }: { groupId?: string; tag?: string; composer?: boolean }) {
  const { me, mutate: refreshMe } = useMe();
  const [filter, setFilter] = useState<FeedFilter | undefined>(undefined);
  const [sort, setSort] = useState<'TOP' | 'LATEST' | undefined>(undefined);
  const key = (i: number, prev: Page | null) => {
    if (prev && !prev.nextCursor) return null;
    const qs = new URLSearchParams();
    if (groupId) qs.set('groupId', groupId);
    if (tag) qs.set('tag', tag);
    if (filter) qs.set('filter', filter);
    if (sort) qs.set('sort', sort);
    if (prev?.nextCursor) qs.set('cursor', prev.nextCursor);
    return `/feed?${qs.toString()}`;
  };
  const { data, size, setSize, mutate, isValidating } = useSWRInfinite<Page>(key, { revalidateFirstPage: false });
  const posts = data?.flatMap((p) => p.items) ?? [];
  const hasMore = !!data?.[data.length - 1]?.nextCursor;
  const current = data?.[0];
  const activeFilter = filter ?? current?.filter ?? 'ALL';
  const activeSort = sort ?? current?.sort ?? 'TOP';
  const filters = current?.filters ?? ['ALL', 'FOLLOWING'];

  return (
    <div className="space-y-4">
      {composer && me && <Composer groupId={groupId} onPosted={() => mutate()} />}
      {!groupId && !tag && (
        <div className="flex flex-wrap items-center gap-2">
          <div role="tablist" aria-label="Feed filter" className="glass flex max-w-full gap-1 overflow-x-auto !rounded-full p-1">
            {filters.map((f) => (
              <button
                key={f}
                role="tab"
                aria-selected={activeFilter === f}
                onClick={() => {
                  setFilter(f);
                  setTimeout(() => refreshMe(), 400);
                }}
                className={clsx(
                  'h-9 shrink-0 rounded-full px-4 text-sm font-semibold transition',
                  activeFilter === f ? 'bg-surface text-ink shadow-sm' : 'text-ink-3 hover:text-ink',
                )}
              >
                {FILTER_LABEL[f]}
              </button>
            ))}
          </div>
          <label className="ml-auto flex items-center gap-2 text-sm text-ink-3">
            Sort
            <select value={activeSort} onChange={(e) => setSort(e.target.value as 'TOP' | 'LATEST')} className="field !h-9 !w-auto !rounded-full !py-0 text-sm">
              <option value="TOP">Top</option>
              <option value="LATEST">Latest</option>
            </select>
          </label>
          {!isHcp(me) && (
            <p className="w-full text-[13px] text-ink-3">
              Healthcare professional?{' '}
              <Link href="/verify" className="font-semibold text-brand">Verify</Link> to unlock the specialty and HCP-only feeds.
            </p>
          )}
        </div>
      )}
      {!data ? (
        <div className="flex justify-center py-10"><Spinner /></div>
      ) : posts.length === 0 ? (
        <Empty
          icon={<Newspaper className="h-6 w-6" />}
          title="Nothing here yet"
          body={activeFilter === 'FOLLOWING' ? 'Follow or connect with people to fill this feed.' : 'Be the first to post.'}
        />
      ) : (
        posts.map((p) => <PostCard key={p.id} post={p} onChange={() => mutate()} />)
      )}
      {hasMore && (
        <div className="flex justify-center">
          <button className="btn btn-glass" onClick={() => setSize(size + 1)} disabled={isValidating}>
            {isValidating ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
}

export function Composer({ groupId, onPosted }: { groupId?: string; onPosted: () => void }) {
  const { me } = useMe();
  const specialties = useSpecialties();
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState('');
  const [audience, setAudience] = useState<Audience>('EVERYONE');
  const [specialtyId, setSpecialtyId] = useState('');
  const [isCase, setIsCase] = useState(false);
  const [c, setC] = useState({ ageBand: '', sex: '', history: '', findings: '', question: '' });
  const [consent, setConsent] = useState(false);
  const [media, setMedia] = useState<Uploaded[]>([]);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  if (!me) return null;
  const hcp = isHcp(me);

  function reset() {
    setBody('');
    setMedia([]);
    setIsCase(false);
    setConsent(false);
    setC({ ageBand: '', sex: '', history: '', findings: '', question: '' });
    setAudience('EVERYONE');
    setOpen(false);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    setBusy(true);
    try {
      await api('/posts', {
        method: 'POST',
        json: {
          body,
          groupId,
          audience: groupId ? 'EVERYONE' : audience,
          specialtyId: specialtyId || undefined,
          mediaIds: media.map((m) => m.id),
          ...(isCase
            ? { kind: 'CASE', consent, caseData: { ...c, sex: c.sex || undefined, ageBand: c.ageBand || undefined } }
            : {}),
        },
      });
      reset();
      onPosted();
      toast('Posted');
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="glass p-4 sm:p-5">
      <div className="flex gap-3">
        <Avatar name={me.name} fileId={me.avatarFileId} size={46} />
        <textarea
          value={body}
          onFocus={() => setOpen(true)}
          onChange={(e) => setBody(e.target.value)}
          rows={open ? 4 : 1}
          maxLength={5000}
          placeholder={isCase ? 'Summarise the case in a line or two…' : 'Start a post…'}
          className="field flex-1 resize-none !rounded-3xl"
          aria-label="New post"
        />
      </div>

      {open && (
        <div className="mt-3 space-y-3 sm:pl-[58px]">
          {isCase && (
            <div className="grid gap-3 rounded-2xl border border-brand/15 bg-brand/[0.04] p-4 sm:grid-cols-2">
              <select value={c.ageBand} onChange={(e) => setC({ ...c, ageBand: e.target.value })} className="field" aria-label="Age band">
                <option value="">Age band</option>
                {['0-4', '5-12', '13-17', '18-29', '30-39', '40-49', '50-59', '60-69', '70+'].map((a) => <option key={a}>{a}</option>)}
              </select>
              <select value={c.sex} onChange={(e) => setC({ ...c, sex: e.target.value })} className="field" aria-label="Sex">
                <option value="">Sex</option>
                <option value="FEMALE">Female</option>
                <option value="MALE">Male</option>
                <option value="OTHER">Other</option>
              </select>
              <textarea value={c.history} onChange={(e) => setC({ ...c, history: e.target.value })} rows={2} placeholder="History" className="field sm:col-span-2" />
              <textarea value={c.findings} onChange={(e) => setC({ ...c, findings: e.target.value })} rows={2} placeholder="Examination and investigations" className="field sm:col-span-2" />
              <input value={c.question} onChange={(e) => setC({ ...c, question: e.target.value })} placeholder="Your question for colleagues *" className="field sm:col-span-2" required />
              <label className="flex items-start gap-2 text-sm text-ink-2 sm:col-span-2">
                <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} className="mt-0.5 h-4 w-4 accent-brand-solid" />
                The patient agreed, and nothing here (name, face, record number) identifies them.
              </label>
            </div>
          )}
          <Uploader purpose="POST_MEDIA" value={media} onChange={setMedia} max={10} maxVideos={1} label="Photo, video or file" accept={ACCEPT_MEDIA} />
          <div className="flex flex-wrap items-center gap-2">
            {hcp && !groupId && (
              <select value={audience} onChange={(e) => setAudience(e.target.value as Audience)} className="field !h-9 !w-auto !rounded-full !py-0 text-sm" aria-label="Who can see this">
                {(['EVERYONE', 'HCP', ...(me.professional?.specialty ? ['SPECIALTY'] : [])] as Audience[]).map((a) => (
                  <option key={a} value={a}>{a === 'SPECIALTY' ? `${me.professional?.specialty?.name} only` : AUDIENCE_LABEL[a]}</option>
                ))}
              </select>
            )}
            {audience !== 'SPECIALTY' && (
              <select value={specialtyId} onChange={(e) => setSpecialtyId(e.target.value)} className="field !h-9 !w-auto !rounded-full !py-0 text-sm" aria-label="Topic">
                <option value="">Topic (optional)</option>
                {specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            )}
            {hcp && (
              <button type="button" onClick={() => { setIsCase((v) => !v); if (!isCase && audience === 'EVERYONE') setAudience('HCP'); }} className={clsx('btn btn-sm', isCase ? 'btn-primary' : 'btn-glass')}>
                <ClipboardList className="h-4 w-4" /> Clinical case
              </button>
            )}
            <button type="button" className="btn btn-ghost btn-sm ml-auto" onClick={reset}>Cancel</button>
            <button className="btn btn-primary btn-sm" disabled={busy || !body.trim() || (isCase && (!consent || !c.question.trim()))}>
              {busy ? 'Posting…' : 'Post'}
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function Embedded({ p }: { p: Post['repostOf'] }) {
  if (!p) return null;
  if ('unavailable' in p) {
    return <p className="mt-3 rounded-2xl border border-line bg-surface/50 px-4 py-3 text-sm text-ink-3">This post is no longer available.</p>;
  }
  return (
    <div className="mt-3 rounded-2xl border border-line bg-surface/50 p-4">
      <AuthorHead author={p.author} post={p} />
      <div className="mt-3"><Body text={p.body} /></div>
      {p.caseData && <CaseBlock c={p.caseData} />}
      <MediaGallery media={p.media} />
    </div>
  );
}

export function PostCard({ post, onChange, open: startOpen = false }: { post: Post; onChange: () => void; open?: boolean }) {
  const { me } = useMe();
  const [reaction, setReaction] = useState(post.myReaction);
  const [count, setCount] = useState(post.reactionCount);
  const [saved, setSaved] = useState(post.saved);
  const [open, setOpen] = useState(startOpen);
  const [picker, setPicker] = useState(false);
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(post.body);
  const toast = useToast();
  const needLogin = () => toast('Log in to join the conversation', 'error');

  async function react(type: ReactionType) {
    if (!me) return needLogin();
    setPicker(false);
    try {
      const r = await api<{ myReaction: ReactionType | null; reactionCount: number }>(`/posts/${post.id}/react`, { method: 'POST', json: { type } });
      setReaction(r.myReaction);
      setCount(r.reactionCount);
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  async function save() {
    if (!me) return needLogin();
    const r = await api<{ saved: boolean }>(`/posts/${post.id}/save`, { method: 'POST' });
    setSaved(r.saved);
    toast(r.saved ? 'Saved' : 'Removed from saved');
  }
  async function repost() {
    if (!me) return needLogin();
    const text = prompt('Add your thoughts (optional)');
    if (text === null) return;
    try {
      await api(`/posts/${post.id}/repost`, { method: 'POST', json: { body: text } });
      toast('Reposted');
      onChange();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }
  async function remove() {
    if (!confirm('Delete this post?')) return;
    await api(`/posts/${post.id}`, { method: 'DELETE' });
    onChange();
  }
  async function saveEdit() {
    try {
      await api(`/posts/${post.id}`, { method: 'PATCH', json: { body: draft } });
      setEditing(false);
      onChange();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  const current = REACTIONS.find((r) => r.type === reaction);
  const ReactIcon = current?.icon ?? ThumbsUp;
  const canRepost = post.audience === 'EVERYONE' && !post.group;

  return (
    <article className="glass p-4 sm:p-5">
      {post.repostOf && (
        <p className="mb-3 flex items-center gap-2 text-[13px] text-ink-3">
          <Repeat2 className="h-4 w-4" /> {post.author.name} reposted
        </p>
      )}
      <AuthorHead
        author={post.author}
        post={post}
        right={
          <div className="relative">
            <button onClick={() => setMenu((m) => !m)} className="rounded-full p-1.5 text-ink-3 hover:bg-surface/70" aria-label="More">
              <MoreHorizontal className="h-5 w-5" />
            </button>
            {menu && (
              <div className="glass-strong absolute right-0 top-9 z-20 w-48 rounded-2xl p-1.5" onMouseLeave={() => setMenu(false)}>
                <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface/70" onClick={() => { navigator.clipboard?.writeText(`${location.origin}/p/${post.id}`); toast('Link copied'); setMenu(false); }}>
                  <Link2 className="h-4 w-4" /> Copy link
                </button>
                {post.mine ? (
                  <>
                    <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm hover:bg-surface/70" onClick={() => { setEditing(true); setMenu(false); }}>
                      <Pencil className="h-4 w-4" /> Edit
                    </button>
                    <button className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm text-bad hover:bg-surface/70" onClick={remove}>
                      <Trash2 className="h-4 w-4" /> Delete
                    </button>
                  </>
                ) : (
                  me && <div className="px-1"><ReportButton type="POST" id={post.id} /></div>
                )}
              </div>
            )}
          </div>
        }
      />
      <div className="mt-3">
        {editing ? (
          <div className="space-y-2">
            <textarea value={draft} onChange={(e) => setDraft(e.target.value)} rows={4} className="field" />
            <div className="flex justify-end gap-2">
              <button className="btn btn-ghost btn-sm" onClick={() => setEditing(false)}>Cancel</button>
              <button className="btn btn-primary btn-sm" onClick={saveEdit} disabled={!draft.trim()}>Save</button>
            </div>
          </div>
        ) : (
          post.body && <Body text={post.body} />
        )}
      </div>
      {post.caseData && <CaseBlock c={post.caseData} />}
      <MediaGallery media={post.media} />
      <Embedded p={post.repostOf} />

      {(count > 0 || post.commentCount > 0 || post.repostCount > 0) && (
        <p className="mt-3 flex gap-3 text-[13px] text-ink-3">
          {count > 0 && <span>{count} reaction{count === 1 ? '' : 's'}</span>}
          {post.commentCount > 0 && <button onClick={() => setOpen(true)} className="hover:underline">{post.commentCount} comment{post.commentCount === 1 ? '' : 's'}</button>}
          {post.repostCount > 0 && <span>{post.repostCount} repost{post.repostCount === 1 ? '' : 's'}</span>}
        </p>
      )}
      <div className="mt-2 grid grid-cols-4 gap-1 border-t border-line pt-2">
        <div className="relative" onMouseLeave={() => setPicker(false)}>
          <button
            onClick={() => react(reaction ?? 'LIKE')}
            onMouseEnter={() => setPicker(true)}
            onContextMenu={(e) => { e.preventDefault(); setPicker(true); }}
            className={clsx('btn btn-ghost btn-sm w-full', reaction && '!text-brand')}
            aria-pressed={!!reaction}
          >
            <ReactIcon className={clsx('h-4 w-4', reaction && 'fill-brand/15')} />
            <span className="hidden sm:inline">{current?.label ?? 'Like'}</span>
          </button>
          {picker && (
            <div className="glass-strong absolute -top-12 left-0 z-20 flex gap-1 rounded-full p-1.5">
              {REACTIONS.map(({ type, label, icon: Icon }) => (
                <button key={type} onClick={() => react(type)} title={label} aria-label={label} className={clsx('rounded-full p-2 transition hover:scale-110 hover:bg-surface', reaction === type && 'bg-surface text-brand')}>
                  <Icon className="h-5 w-5" />
                </button>
              ))}
            </div>
          )}
        </div>
        <button onClick={() => setOpen((o) => !o)} className="btn btn-ghost btn-sm" aria-expanded={open}>
          <MessageSquare className="h-4 w-4" /> <span className="hidden sm:inline">Comment</span>
        </button>
        <button onClick={repost} className="btn btn-ghost btn-sm" disabled={!canRepost} title={canRepost ? 'Repost' : 'Only public posts can be reposted'}>
          <Repeat2 className="h-4 w-4" /> <span className="hidden sm:inline">Repost</span>
        </button>
        <button onClick={save} className={clsx('btn btn-ghost btn-sm', saved && '!text-brand')} aria-pressed={saved}>
          <Bookmark className={clsx('h-4 w-4', saved && 'fill-current')} /> <span className="hidden sm:inline">{saved ? 'Saved' : 'Save'}</span>
        </button>
      </div>
      {open && <Comments postId={post.id} onAdded={onChange} />}
    </article>
  );
}

interface CommentRow {
  id: string;
  body: string;
  parentId: string | null;
  createdAt: string;
  author: Person;
  mine: boolean;
}

function Comments({ postId, onAdded }: { postId: string; onAdded: () => void }) {
  const { data, mutate } = useSWR<CommentRow[]>(`/posts/${postId}/comments`);
  const { me } = useMe();
  const [body, setBody] = useState('');
  const [replyTo, setReplyTo] = useState<CommentRow | null>(null);
  const toast = useToast();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!body.trim()) return;
    try {
      await api(`/posts/${postId}/comments`, { method: 'POST', json: { body, parentId: replyTo?.id } });
      setBody('');
      setReplyTo(null);
      mutate();
      onAdded();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  const top = data?.filter((c) => !c.parentId) ?? [];
  const replies = (id: string) => data?.filter((c) => c.parentId === id) ?? [];

  const Row = ({ c, small }: { c: CommentRow; small?: boolean }) => (
    <div className="flex gap-2.5">
      <PersonLink person={c.author} className="shrink-0"><Avatar name={c.author.name} fileId={c.author.avatarFileId} size={small ? 28 : 34} /></PersonLink>
      <div className="min-w-0 flex-1">
        <div className="rounded-2xl bg-surface/70 px-3.5 py-2.5">
          <div className="flex flex-wrap items-center gap-x-2">
            <PersonLink person={c.author} className="text-sm font-semibold">{c.author.name}</PersonLink>
            <HcpBadge person={c.author} />
            <span className="text-xs text-ink-3">{timeAgo(c.createdAt)}</span>
          </div>
          <p className="mt-0.5 whitespace-pre-line text-[14px] text-ink-2">{c.body}</p>
        </div>
        <div className="mt-1 flex gap-3 px-2 text-xs text-ink-3">
          {me && !small && <button onClick={() => setReplyTo(c)} className="hover:text-brand">Reply</button>}
          {c.mine && (
            <button className="hover:text-bad" onClick={async () => { await api(`/comments/${c.id}`, { method: 'DELETE' }); mutate(); }}>
              Delete
            </button>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="mt-3 space-y-3">
      {top.map((c) => (
        <div key={c.id} className="space-y-2">
          <Row c={c} />
          {replies(c.id).length > 0 && (
            <div className="ml-10 space-y-2">
              {replies(c.id).map((r) => <Row key={r.id} c={r} small />)}
            </div>
          )}
        </div>
      ))}
      {me ? (
        <form onSubmit={submit} className="space-y-1">
          {replyTo && (
            <p className="px-2 text-xs text-ink-3">
              Replying to {replyTo.author.name} · <button type="button" className="font-semibold text-brand" onClick={() => setReplyTo(null)}>cancel</button>
            </p>
          )}
          <div className="flex gap-2">
            <input value={body} onChange={(e) => setBody(e.target.value)} maxLength={2000} placeholder="Add a comment" className="field !h-10 flex-1 !rounded-full" aria-label="Comment" />
            <button className="btn btn-primary btn-sm !h-10" disabled={!body.trim()}>Post</button>
          </div>
        </form>
      ) : (
        <p className="text-sm text-ink-3"><Link href="/login" className="font-semibold text-brand">Log in</Link> to comment.</p>
      )}
    </div>
  );
}
