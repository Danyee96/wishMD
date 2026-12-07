'use client';

import { ArrowLeft, ExternalLink, FileText } from 'lucide-react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useState } from 'react';
import useSWR from 'swr';
import { ErrorText, PageLoader, useToast } from '@/components/ui';
import { api, fileUrl } from '@/lib/api';
import { timeAgo, titleCase } from '@/lib/format';

interface Detail {
  id: string;
  profession: string;
  council: string;
  registrationNo: string;
  fullName: string;
  status: string;
  reviewNote: string | null;
  createdAt: string;
  user: { id: string; email: string; name: string | null; city: string | null; phone: string | null; createdAt: string };
  specialty: { name: string } | null;
  documents: { id: string; kind: string; file: { id: string; name: string; mime: string; size: number } }[];
  history: { id: string; status: string; reviewNote: string | null; createdAt: string }[];
}

const REGISTERS: Record<string, string> = {
  PMDC: 'https://pmdc.pk/',
  SCFHS: 'https://www.scfhs.org.sa/',
};

export default function VerificationDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const toast = useToast();
  const { data } = useSWR<Detail>(`/admin/verifications/${id}`);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (!data) return <PageLoader />;

  async function decide(decision: 'APPROVED' | 'REJECTED' | 'NEEDS_INFO') {
    if (decision === 'APPROVED' && !confirm(`Approve ${data!.fullName} as a verified ${titleCase(data!.profession)}?`)) return;
    setBusy(true);
    setError('');
    try {
      await api(`/admin/verifications/${id}/decide`, { method: 'POST', json: { decision, note: note || undefined } });
      toast(`Marked ${titleCase(decision)}`);
      router.push('/admin/verifications');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const row = (label: string, value: React.ReactNode) => (
    <div className="flex justify-between gap-4 border-b border-line py-2.5 last:border-0">
      <span className="text-ink-3">{label}</span>
      <span className="text-right font-medium">{value}</span>
    </div>
  );

  return (
    <div className="space-y-5">
      <Link href="/admin/verifications" className="inline-flex items-center gap-1 text-sm font-medium text-ink-3 hover:text-ink">
        <ArrowLeft className="h-4 w-4" /> Queue
      </Link>
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          <section className="glass p-6">
            <h1 className="text-2xl font-semibold">{data.fullName}</h1>
            <p className="text-ink-3">{titleCase(data.profession)}{data.specialty ? ` · ${data.specialty.name}` : ''}</p>
            <div className="mt-5 text-[15px]">
              {row('Council', data.council)}
              {row('Registration no.', <span className="font-mono">{data.registrationNo}</span>)}
              {row('Account email', data.user.email)}
              {row('Account name', data.user.name ?? '—')}
              {row('City', data.user.city ?? '—')}
              {row('Phone (unverified)', data.user.phone ?? '—')}
              {row('Account created', timeAgo(data.user.createdAt))}
              {row('Submitted', timeAgo(data.createdAt))}
            </div>
            {REGISTERS[data.council] && (
              <a href={REGISTERS[data.council]} target="_blank" rel="noreferrer" className="btn btn-glass btn-sm mt-5">
                Open {data.council} website <ExternalLink className="h-4 w-4" />
              </a>
            )}
          </section>
          <section className="glass p-6">
            <h2 className="text-lg font-semibold">Documents</h2>
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {data.documents.map((d) => (
                <a key={d.id} href={fileUrl(d.file.id)!} target="_blank" className="block overflow-hidden rounded-2xl border border-line bg-surface/70">
                  {d.file.mime.startsWith('image/') ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={fileUrl(d.file.id)!} alt={d.kind} className="aspect-[4/3] w-full object-cover" />
                  ) : (
                    <div className="flex aspect-[4/3] items-center justify-center text-ink-3"><FileText className="h-10 w-10" /></div>
                  )}
                  <p className="px-4 py-3 text-sm font-semibold">{titleCase(d.kind)}</p>
                </a>
              ))}
            </div>
          </section>
          {data.history.length > 0 && (
            <section className="glass p-6">
              <h2 className="text-lg font-semibold">Earlier requests</h2>
              <ul className="mt-3 space-y-2 text-sm">
                {data.history.map((h) => (
                  <li key={h.id}>{titleCase(h.status)} · {timeAgo(h.createdAt)}{h.reviewNote ? ` — ${h.reviewNote}` : ''}</li>
                ))}
              </ul>
            </section>
          )}
        </div>
        <aside className="glass-strong h-fit rounded-[28px] p-6 lg:sticky lg:top-28">
          <p className="font-semibold">Decision</p>
          {data.status !== 'PENDING' ? (
            <p className="mt-2 text-ink-3">Already {titleCase(data.status)}{data.reviewNote ? `: ${data.reviewNote}` : ''}</p>
          ) : (
            <>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">
                <li>Registration number exists on the council register</li>
                <li>Name on register matches CNIC</li>
                <li>Selfie matches the CNIC photo</li>
                <li>Licence is current</li>
              </ul>
              <label className="label mt-4" htmlFor="note">Note to applicant (required to reject)</label>
              <textarea id="note" rows={3} className="field" value={note} onChange={(e) => setNote(e.target.value)} />
              <div className="mt-2"><ErrorText>{error}</ErrorText></div>
              <div className="mt-4 grid gap-2">
                <button className="btn btn-primary" disabled={busy} onClick={() => decide('APPROVED')}>Approve</button>
                <button className="btn btn-glass" disabled={busy} onClick={() => decide('NEEDS_INFO')}>Ask for more info</button>
                <button className="btn btn-ghost text-bad" disabled={busy} onClick={() => decide('REJECTED')}>Reject</button>
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
