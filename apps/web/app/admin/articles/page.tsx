'use client';

import { BookOpen } from 'lucide-react';
import { useState } from 'react';
import useSWR from 'swr';
import { Empty, PageHeader, PageLoader, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { timeAgo } from '@/lib/format';

interface A {
  id: string;
  title: string;
  summary: string | null;
  body: string;
  lang: string;
  updatedAt: string;
  authorName: string | null;
}

export default function ArticleReviewPage() {
  const { data, mutate } = useSWR<A[]>('/admin/articles');
  const [open, setOpen] = useState<string | null>(null);
  const toast = useToast();

  async function decide(id: string, decision: 'PUBLISHED' | 'DRAFT') {
    await api(`/admin/articles/${id}`, { method: 'POST', json: { decision } });
    toast(decision === 'PUBLISHED' ? 'Published' : 'Sent back to author');
    mutate();
  }

  if (!data) return <PageLoader />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Article review" subtitle="Check medical accuracy and tone before publishing." />
      {data.length === 0 ? (
        <Empty icon={<BookOpen className="h-6 w-6" />} title="Nothing waiting for review" />
      ) : (
        <ul className="space-y-3">
          {data.map((a) => (
            <li key={a.id} className="glass p-5" dir={a.lang === 'ur' ? 'rtl' : 'ltr'}>
              <p className="text-lg font-semibold">{a.title}</p>
              <p className="text-sm text-ink-3" dir="ltr">{a.authorName} · {timeAgo(a.updatedAt)}</p>
              {a.summary && <p className="mt-2 text-ink-2">{a.summary}</p>}
              {open === a.id && <p className="mt-3 whitespace-pre-line rounded-2xl bg-surface/70 p-4 text-[15px] leading-relaxed">{a.body}</p>}
              <div className="mt-4 flex flex-wrap gap-2" dir="ltr">
                <button className="btn btn-ghost btn-sm" onClick={() => setOpen(open === a.id ? null : a.id)}>{open === a.id ? 'Hide' : 'Read'}</button>
                <button className="btn btn-primary btn-sm" onClick={() => decide(a.id, 'PUBLISHED')}>Publish</button>
                <button className="btn btn-glass btn-sm" onClick={() => decide(a.id, 'DRAFT')}>Needs changes</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
