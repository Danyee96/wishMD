'use client';

import clsx from 'clsx';
import { Check, Clock, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { ReactNode, useState } from 'react';
import { api } from '@/lib/api';
import type { ConnectionState, Person } from '@/lib/types';
import { PROFESSION_LABEL } from '@/lib/types';
import { Avatar, useToast } from './ui';

/** Blue tick + profession/specialty for verified professionals. */
export function HcpBadge({ person, className }: { person: Pick<Person, 'verified' | 'profession' | 'specialty' | 'role'>; className?: string }) {
  if (!person.verified) return null;
  const label = person.role === 'STUDENT' ? 'Verified student' : (person.specialty ?? PROFESSION_LABEL[person.profession ?? 'OTHER']);
  return (
    <span className={clsx('inline-flex items-center gap-1 text-[12px] font-semibold text-brand', className)} title="Verified by WishMD">
      <svg viewBox="0 0 20 20" className="h-4 w-4 shrink-0" fill="currentColor" aria-hidden>
        <path d="M10 1.5l2.2 1.6 2.7-.2.9 2.6 2.3 1.4-.6 2.6.6 2.6-2.3 1.4-.9 2.6-2.7-.2L10 18.5l-2.2-1.6-2.7.2-.9-2.6-2.3-1.4.6-2.6-.6-2.6 2.3-1.4.9-2.6 2.7.2L10 1.5zm-1.1 11.3l5-5-1.2-1.2-3.8 3.8-1.8-1.8-1.2 1.2 3 3z" />
      </svg>
      <span className="truncate">{label}</span>
    </span>
  );
}

export function PersonLink({ person, children, className }: { person: Pick<Person, 'handle'>; children: ReactNode; className?: string }) {
  return person.handle ? (
    <Link href={`/in/${person.handle}`} className={clsx('hover:text-brand', className)}>
      {children}
    </Link>
  ) : (
    <span className={className}>{children}</span>
  );
}

/** Avatar and profile details, with an optional action on the right. */
export function PersonRow({ person, action, size = 48, meta }: { person: Person; action?: ReactNode; size?: number; meta?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <PersonLink person={person} className="shrink-0">
        <Avatar name={person.name} fileId={person.avatarFileId} size={size} />
      </PersonLink>
      <div className="min-w-0 flex-1">
        <PersonLink person={person} className="block font-semibold [overflow-wrap:anywhere]">{person.name}</PersonLink>
        <HcpBadge person={person} className="max-w-full align-top" />
        {person.headline && <p className="truncate text-sm text-ink-3">{person.headline}</p>}
        {meta}
      </div>
      {action}
    </div>
  );
}

export function ConnectButton({ userId, initial, onChange, small, compact }: { userId: string; initial: ConnectionState; onChange?: (s: ConnectionState) => void; small?: boolean; compact?: boolean }) {
  const [state, setState] = useState<ConnectionState>(initial);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const sz = small ? 'btn-sm' : '';
  const iconSize = '!h-9 !w-9 shrink-0 !p-0';

  async function run(path: string, method: 'POST' | 'DELETE') {
    setBusy(true);
    try {
      const r = await api<{ state: ConnectionState }>(path, { method });
      setState(r.state);
      onChange?.(r.state);
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  }

  if (state === 'CONNECTED') {
    return (
      <button className={clsx('btn btn-glass', sz, compact && iconSize)} disabled={busy} onClick={() => confirm('Remove this connection?') && run(`/network/connect/${userId}`, 'DELETE')} aria-label={compact ? 'Connected. Remove connection' : undefined} title={compact ? 'Connected' : undefined}>
        <Check className="h-4 w-4" />{!compact && 'Connected'}
      </button>
    );
  }
  if (state === 'PENDING_OUT') {
    return (
      <button className={clsx('btn btn-glass', sz, compact && iconSize)} disabled={busy} onClick={() => run(`/network/connect/${userId}`, 'DELETE')} aria-label={compact ? 'Pending. Withdraw request' : undefined} title="Withdraw request">
        <Clock className="h-4 w-4" />{!compact && 'Pending'}
      </button>
    );
  }
  if (state === 'PENDING_IN') {
    return (
      <div className="flex gap-2">
        <button className={clsx('btn btn-primary', sz)} disabled={busy} onClick={() => run(`/network/connect/${userId}/accept`, 'POST')}>Accept</button>
        <button className={clsx('btn btn-glass', sz)} disabled={busy} onClick={() => run(`/network/connect/${userId}`, 'DELETE')}>Ignore</button>
      </div>
    );
  }
  if (compact) {
    return (
      <button className={clsx('btn btn-glass text-brand', iconSize)} disabled={busy} onClick={() => run(`/network/connect/${userId}`, 'POST')} aria-label="Connect" title="Connect">
        <UserPlus className="h-4 w-4" />
      </button>
    );
  }
  return (
    <button className={clsx('btn btn-primary', sz)} disabled={busy} onClick={() => run(`/network/connect/${userId}`, 'POST')}>
      <UserPlus className="h-4 w-4" /> Connect
    </button>
  );
}
