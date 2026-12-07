'use client';

import Link from 'next/link';
import useSWR from 'swr';
import { PageHeader, PageLoader } from '@/components/ui';

interface Stats {
  usersTotal: number;
  usersWeek: number;
  professionals: number;
  pendingVerifications: number;
  openReports: number;
  postsTotal: number;
  groupsTotal: number;
  activeToday: number;
  signups: { day: string; n: number }[];
}

export default function AdminHome() {
  const { data } = useSWR<Stats>('/admin/stats');
  if (!data) return <PageLoader />;

  const tiles = [
    { label: 'Users', value: data.usersTotal, sub: `+${data.usersWeek} this week` },
    { label: 'Verified professionals', value: data.professionals },
    { label: 'Pending verifications', value: data.pendingVerifications, href: '/admin/verifications', alert: data.pendingVerifications > 0 },
    { label: 'Open reports', value: data.openReports, href: '/admin/reports', alert: data.openReports > 0 },
    { label: 'Active in the last 24 h', value: data.activeToday },
    { label: 'Posts', value: data.postsTotal },
    { label: 'Groups', value: data.groupsTotal },
  ];
  const max = Math.max(1, ...data.signups.map((s) => s.n));

  return (
    <div>
      <PageHeader title="Overview" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {tiles.map((t) => {
          const body = (
            <div className={`glass h-full p-5 ${t.alert ? 'ring-2 ring-brand/30' : ''}`}>
              <p className="text-sm text-ink-3">{t.label}</p>
              <p className="mt-2 text-[32px] font-semibold tracking-tight">{t.value.toLocaleString()}</p>
              {t.sub && <p className="text-sm text-good">{t.sub}</p>}
            </div>
          );
          return t.href ? <Link key={t.label} href={t.href}>{body}</Link> : <div key={t.label}>{body}</div>;
        })}
      </div>
      <div className="glass mt-6 p-6">
        <p className="font-semibold">Sign-ups, last 30 days</p>
        {data.signups.length === 0 ? (
          <p className="mt-3 text-sm text-ink-3">No sign-ups yet.</p>
        ) : (
          <div className="mt-6 flex h-40 items-end gap-1.5" role="img" aria-label="Daily sign-ups for the last 30 days">
            {data.signups.map((s) => (
              <div key={s.day} className="group relative flex-1">
                <div className="rounded-t-md bg-brand/80" style={{ height: `${(s.n / max) * 140 + 4}px` }} />
                <span className="pointer-events-none absolute -top-7 left-1/2 hidden -translate-x-1/2 whitespace-nowrap rounded-full bg-ink px-2 py-0.5 text-xs text-canvas group-hover:block">
                  {s.day}: {s.n}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
