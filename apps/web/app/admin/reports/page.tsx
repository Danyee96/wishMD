'use client';

import { Flag } from 'lucide-react';
import { useState } from 'react';
import useSWR from 'swr';
import { Empty, PageHeader, PageLoader, Tabs, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { timeAgo, titleCase } from '@/lib/format';

interface Report {
  id: string;
  targetType: string;
  targetId: string;
  reason: string;
  status: string;
  note: string | null;
  createdAt: string;
  reporterEmail: string;
  preview: string | null;
}

type Status = 'OPEN' | 'ACTIONED' | 'DISMISSED';

export default function ReportsPage() {
  const [status, setStatus] = useState<Status>('OPEN');
  const { data, mutate } = useSWR<Report[]>(`/admin/reports?status=${status}`);
  const toast = useToast();

  async function handle(id: string, action: 'ACTIONED' | 'DISMISSED') {
    const note = window.prompt(action === 'ACTIONED' ? 'Note (content will be removed)' : 'Note (optional)') ?? undefined;
    try {
      await api(`/admin/reports/${id}`, { method: 'POST', json: { action, note: note || undefined } });
      toast(action === 'ACTIONED' ? 'Content removed' : 'Dismissed');
      mutate();
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <div>
      <PageHeader title="Reports" subtitle="Content flagged by members. Acting removes the content or suspends the user." />
      <div className="mb-5">
        <Tabs value={status} onChange={setStatus} items={[{ value: 'OPEN', label: 'Open' }, { value: 'ACTIONED', label: 'Actioned' }, { value: 'DISMISSED', label: 'Dismissed' }]} />
      </div>
      {!data ? (
        <PageLoader />
      ) : data.length === 0 ? (
        <Empty icon={<Flag className="h-6 w-6" />} title="No reports here" />
      ) : (
        <ul className="space-y-3">
          {data.map((r) => (
            <li key={r.id} className="glass p-5">
              <div className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
                <span className="chip chip-amber">{titleCase(r.targetType)}</span>
                Reported by {r.reporterEmail} · {timeAgo(r.createdAt)}
              </div>
              <p className="mt-3 font-semibold">“{r.reason}”</p>
              {r.preview && <p className="mt-2 line-clamp-3 rounded-2xl bg-surface/70 px-4 py-3 text-[15px] text-ink-2">{r.preview}</p>}
              {r.note && <p className="mt-2 text-sm text-ink-3">Note: {r.note}</p>}
              {status === 'OPEN' && (
                <div className="mt-4 flex gap-2">
                  <button className="btn btn-danger btn-sm" onClick={() => handle(r.id, 'ACTIONED')}>
                    {r.targetType === 'USER' ? 'Suspend user' : 'Remove content'}
                  </button>
                  <button className="btn btn-glass btn-sm" onClick={() => handle(r.id, 'DISMISSED')}>Dismiss</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
