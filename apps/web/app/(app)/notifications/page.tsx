'use client';

import clsx from 'clsx';
import { Bell } from 'lucide-react';
import Link from 'next/link';
import { useEffect } from 'react';
import useSWR from 'swr';
import { RequireAuth } from '@/components/guards';
import { Empty, PageHeader, PageLoader } from '@/components/ui';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';
import { useMe, useSocketEvent } from '@/lib/hooks';

interface N {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  readAt: string | null;
  createdAt: string;
}

function List() {
  const { data, mutate } = useSWR<{ items: N[]; unread: number }>('/notifications');
  const { mutate: refreshMe } = useMe();
  useSocketEvent('notification:new', () => mutate());

  useEffect(() => {
    if (data?.unread) {
      api('/notifications/read', { method: 'POST', json: {} }).then(() => refreshMe());
    }
  }, [data?.unread, refreshMe]);

  if (!data) return <PageLoader />;
  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Notifications" />
      {data.items.length === 0 ? (
        <Empty icon={<Bell className="h-6 w-6" />} title="You’re all caught up" />
      ) : (
        <ul className="glass divide-y divide-line overflow-hidden !p-0">
          {data.items.map((n) => {
            const inner = (
              <div className={clsx('flex gap-3 px-5 py-4', !n.readAt && 'bg-brand/[0.04]')}>
                <span className={clsx('mt-2 h-2 w-2 shrink-0 rounded-full', n.readAt ? 'bg-transparent' : 'bg-brand')} />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{n.title}</p>
                  {n.body && <p className="mt-0.5 text-sm text-ink-2">{n.body}</p>}
                  <p className="mt-1 text-xs text-ink-3">{timeAgo(n.createdAt)}</p>
                </div>
              </div>
            );
            return (
              <li key={n.id}>
                {n.link ? <Link href={n.link} className="block hover:bg-surface/60">{inner}</Link> : inner}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return <RequireAuth>{() => <List />}</RequireAuth>;
}
