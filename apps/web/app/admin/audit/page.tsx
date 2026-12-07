'use client';

import useSWR from 'swr';
import { PageHeader, PageLoader } from '@/components/ui';

interface Log {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  meta: Record<string, unknown> | null;
  createdAt: string;
  actorEmail: string | null;
}

export default function AuditPage() {
  const { data } = useSWR<Log[]>('/admin/audit');
  if (!data) return <PageLoader />;
  return (
    <div>
      <PageHeader title="Audit log" subtitle="Every staff and sensitive action, newest first." />
      <div className="glass overflow-x-auto !p-0">
        <table className="w-full min-w-[720px] text-left text-sm">
          <thead className="text-xs uppercase tracking-wide text-ink-3">
            <tr className="border-b border-line">
              <th className="px-5 py-3 font-semibold">When</th>
              <th className="px-5 py-3 font-semibold">Who</th>
              <th className="px-5 py-3 font-semibold">Action</th>
              <th className="px-5 py-3 font-semibold">Target</th>
            </tr>
          </thead>
          <tbody>
            {data.map((l) => (
              <tr key={l.id} className="border-b border-line last:border-0">
                <td className="whitespace-nowrap px-5 py-3 text-ink-3">{new Date(l.createdAt).toLocaleString('en-PK')}</td>
                <td className="px-5 py-3">{l.actorEmail ?? 'system'}</td>
                <td className="px-5 py-3 font-mono">{l.action}</td>
                <td className="px-5 py-3 font-mono text-ink-3">{l.targetType ? `${l.targetType}:${l.targetId?.slice(-8)}` : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
