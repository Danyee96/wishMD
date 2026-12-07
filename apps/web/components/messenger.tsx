'use client';

import clsx from 'clsx';
import { ArrowLeft, MessageCircle, Paperclip, Send } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useEffect, useRef, useState } from 'react';
import useSWR from 'swr';
import { api, MediaFile, upload } from '@/lib/api';
import { DocumentChip, VideoPlayer } from './media';
import { ACCEPT_MEDIA } from './uploader';
import { timeAgo } from '@/lib/format';
import { useMe, useSocketEvent } from '@/lib/hooks';
import type { Person } from '@/lib/types';
import { Avatar, Empty, PageLoader, Spinner, useToast } from './ui';

interface Conv {
  id: string;
  status: 'REQUEST' | 'ACTIVE';
  isRequest: boolean;
  lastMessageAt: string;
  lastMessage: string | null;
  unread: number;
  with: Person[];
}

interface Msg {
  id: string;
  conversationId: string;
  senderId: string;
  body: string;
  fileId: string | null;
  file: MediaFile | null;
  createdAt: string;
  mine: boolean;
}

export function Messenger({ activeId, base = '/messages' }: { activeId?: string; base?: string }) {
  const { data: convs, mutate } = useSWR<Conv[]>('/conversations');
  useSocketEvent('message:new', () => mutate());

  if (!convs) return <PageLoader />;
  const active = convs.find((c) => c.id === activeId);

  return (
    <div className="glass grid h-[calc(100dvh-170px)] min-h-[520px] overflow-hidden !p-0 md:grid-cols-[320px_1fr]">
      <aside className={clsx('flex flex-col border-r border-line', activeId && 'hidden md:flex')}>
        <div className="px-5 py-4">
          <h1 className="text-xl font-semibold">Messages</h1>
        </div>
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          {convs.length === 0 ? (
            <p className="px-3 py-6 text-sm text-ink-3">
              No conversations yet. Open someone’s profile and tap Message to start one.
            </p>
          ) : (
            convs.map((c) => {
              const other = c.with[0];
              return (
                <Link
                  key={c.id}
                  href={`${base}/${c.id}`}
                  className={clsx(
                    'flex items-center gap-3 rounded-2xl px-3 py-3 transition',
                    c.id === activeId ? 'bg-surface/90 shadow-sm' : 'hover:bg-surface/60',
                  )}
                >
                  <Avatar name={other?.name} fileId={other?.avatarFileId} size={44} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate font-semibold">{other?.name ?? 'Conversation'}</p>
                      <span className="shrink-0 text-xs text-ink-3">{timeAgo(c.lastMessageAt)}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <p className="truncate text-sm text-ink-3">
                        {c.isRequest && <span className="font-medium text-brand">Request · </span>}
                        {c.lastMessage ?? 'No messages yet'}
                      </p>
                      {c.unread > 0 && (
                        <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-solid px-1.5 text-[11px] font-bold text-white">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      </aside>
      <section className={clsx('flex min-h-0 flex-col', !activeId && 'hidden md:flex')}>
        {active ? (
          <Thread conv={active} base={base} onSent={() => mutate()} />
        ) : activeId ? (
          <div className="p-6"><Empty title="Conversation not found" /></div>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center p-8 text-center text-ink-3">
            <MessageCircle className="h-10 w-10" />
            <p className="mt-3">Choose a conversation</p>
          </div>
        )}
      </section>
    </div>
  );
}

function Thread({ conv, base, onSent }: { conv: Conv; base: string; onSent: () => void }) {
  const { data, mutate } = useSWR<{ items: Msg[] }>(`/conversations/${conv.id}/messages`);
  const [body, setBody] = useState('');
  const [sending, setSending] = useState(false);
  const scroller = useRef<HTMLDivElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const toast = useToast();
  const { me } = useMe();
  const other = conv.with[0];

  useEffect(() => {
    api(`/conversations/${conv.id}/read`, { method: 'POST' }).then(onSent).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conv.id]);

  useEffect(() => {
    // scroll only the message list, never the page
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [data?.items.length]);

  useSocketEvent<Msg>('message:new', (m) => {
    if (m.conversationId !== conv.id) return;
    mutate(
      (prev) =>
        prev && !prev.items.some((x) => x.id === m.id)
          ? { ...prev, items: [...prev.items, { ...m, mine: m.senderId === me?.id }] }
          : prev,
      { revalidate: true },
    );
    api(`/conversations/${conv.id}/read`, { method: 'POST' }).catch(() => {});
  });

  async function send(e?: FormEvent, fileId?: string, text?: string) {
    e?.preventDefault();
    const content = (text ?? body).trim();
    if (!content) return;
    setSending(true);
    try {
      const msg = await api<Msg>(`/conversations/${conv.id}/messages`, {
        method: 'POST',
        json: { body: content, fileId },
      });
      setBody('');
      mutate((prev) => (prev && !prev.items.some((x) => x.id === msg.id) ? { ...prev, items: [...prev.items, msg] } : prev), {
        revalidate: false,
      });
      onSent();
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setSending(false);
    }
  }

  const [uploading, setUploading] = useState<number | null>(null);

  async function attach(f?: File) {
    if (!f) return;
    setUploading(0);
    try {
      const up = await upload(f, 'MESSAGE_ATTACHMENT', setUploading);
      await send(undefined, up.id, `Attachment: ${up.name}`);
    } catch (err) {
      toast((err as Error).message, 'error');
    } finally {
      setUploading(null);
      if (fileInput.current) fileInput.current.value = '';
    }
  }

  return (
    <>
      <header className="flex items-center gap-3 border-b border-line px-4 py-3">
        <Link href={base} className="btn btn-ghost !h-9 !w-9 !p-0 md:hidden" aria-label="Back">
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <Link href={other?.handle ? `/in/${other.handle}` : base} className="flex min-w-0 items-center gap-3">
          <Avatar name={other?.name} fileId={other?.avatarFileId} size={40} />
          <div className="min-w-0">
            <p className="truncate font-semibold">{other?.name}</p>
            <p className="truncate text-xs text-ink-3">{other?.headline ?? other?.specialty ?? 'Direct message'}</p>
          </div>
        </Link>
      </header>
      {conv.isRequest && (
        <div className="flex flex-wrap items-center gap-3 border-b border-line bg-brand/[0.05] px-4 py-3 text-sm">
          <span className="flex-1">{other?.name} is not in your connections. Reply or accept to continue.</span>
          <button
            className="btn btn-primary btn-sm"
            onClick={async () => {
              await api(`/conversations/${conv.id}/accept`, { method: 'POST' });
              onSent();
            }}
          >
            Accept
          </button>
        </div>
      )}
      <div ref={scroller} className="flex-1 space-y-2 overflow-y-auto px-4 py-4">
        {!data ? (
          <div className="flex justify-center pt-10"><Spinner /></div>
        ) : (
          data.items.map((m) => (
            <div key={m.id} className={clsx('flex', m.mine ? 'justify-end' : 'justify-start')}>
              <div
                className={clsx(
                  'max-w-[78%] rounded-3xl px-4 py-2.5 text-[15px] leading-relaxed shadow-sm',
                  m.mine ? 'rounded-br-lg bg-brand-solid text-white' : 'rounded-bl-lg bg-surface/90 text-ink',
                )}
              >
                {m.file ? (
                  <div className="-mx-1 mb-1 min-w-56 text-ink">
                    {m.file.kind === 'image' ? (
                      <a href={m.file.url} target="_blank" rel="noreferrer">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={m.file.url} alt={m.file.name} className="max-h-72 rounded-2xl object-cover" />
                      </a>
                    ) : m.file.kind === 'video' ? (
                      <VideoPlayer media={m.file} />
                    ) : (
                      <DocumentChip media={m.file} />
                    )}
                  </div>
                ) : (
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                )}
                <p className={clsx('mt-1 text-[11px]', m.mine ? 'text-white/70' : 'text-ink-3')}>
                  {new Date(m.createdAt).toLocaleTimeString('en-PK', { hour: 'numeric', minute: '2-digit' })}
                </p>
              </div>
            </div>
          ))
        )}
      </div>
      <form onSubmit={send} className="flex items-end gap-2 border-t border-line p-3">
        <button type="button" className="btn btn-ghost !h-11 !w-11 !p-0" aria-label="Attach photo, video or file" onClick={() => fileInput.current?.click()} disabled={uploading != null}>
          {uploading != null ? <span className="text-xs font-semibold text-brand">{uploading}%</span> : <Paperclip className="h-5 w-5" />}
        </button>
        <input ref={fileInput} type="file" accept={ACCEPT_MEDIA} className="hidden" onChange={(e) => attach(e.target.files?.[0])} />
        <textarea
          rows={1}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder="Write a message"
          className="field !h-11 max-h-32 flex-1 resize-none !rounded-3xl !py-2.5"
          aria-label="Message"
        />
        <button className="btn btn-primary !h-11 !w-11 !p-0" disabled={sending || !body.trim()} aria-label="Send">
          <Send className="h-5 w-5" />
        </button>
      </form>
    </>
  );
}
