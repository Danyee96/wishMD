'use client';

import { ChevronRight, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import useSWR from 'swr';
import { Empty, PageHeader, PageLoader, Tabs } from '@/components/ui';
import { timeAgo, titleCase } from '@/lib/format';

interface Row {
  id: string;
  profession: string;
  council: string;
  registrationNo: string;
  fullName: string;
  status: string;
  createdAt: string;
  user: { email: string; city: string | null };
  specialty: { name: string } | null;
}

type Status = 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';

export default function VerificationsPage() {
  const [status, setStatus] = useState<Status>('PENDING');
  const { data } = useSWR<Row[]>(`/admin/verifications?status=${status}`);
  return (
    <div>
      <PageHeader title="Verifications" subtitle="Oldest first. Check the registration on the council’s public register before approving." />
      <div className="mb-5">
        <Tabs
          value={status}
          onChange={setStatus}
          items={[
            { value: 'PENDING', label: 'Pending' },
            { value: 'NEEDS_INFO', label: 'Needs info' },
            { value: 'APPROVED', label: 'Approved' },
            { value: 'REJECTED', label: 'Rejected' },
          ]}
        />
      </div>
      {!data ? (
        <PageLoader />
      ) : data.length === 0 ? (
        <Empty icon={<ShieldCheck className="h-6 w-6" />} title="Nothing in this queue" />
      ) : (
        <div className="glass overflow-x-auto !p-0">
          <table className="w-full min-w-[640px] text-left text-[15px]">
            <thead className="text-xs uppercase tracking-wide text-ink-3">
              <tr className="border-b border-line">
                <th className="px-5 py-3 font-semibold">Applicant</th>
                <th className="px-5 py-3 font-semibold">Profession</th>
                <th className="px-5 py-3 font-semibold">Registration</th>
                <th className="px-5 py-3 font-semibold">Submitted</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.map((r) => (
                <tr key={r.id} className="border-b border-line last:border-0 hover:bg-surface/50">
                  <td className="px-5 py-4">
                    <p className="font-semibold">{r.fullName}</p>
                    <p className="text-sm text-ink-3">{r.user.email}</p>
                  </td>
                  <td className="px-5 py-4">
                    {titleCase(r.profession)}
                    {r.specialty && <p className="text-sm text-ink-3">{r.specialty.name}</p>}
                  </td>
                  <td className="px-5 py-4 font-mono text-sm">{r.council} · {r.registrationNo}</td>
                  <td className="px-5 py-4 text-sm text-ink-3">{timeAgo(r.createdAt)}</td>
                  <td className="px-5 py-4 text-right">
                    <Link href={`/admin/verifications/${r.id}`} className="btn btn-glass btn-sm">
                      Review <ChevronRight className="h-4 w-4" />
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
