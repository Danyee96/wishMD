// Rendered per request so a fresh deploy never serves an empty build-time snapshot.
export const dynamic = 'force-dynamic';

import { BookOpen } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { serverApi } from '@/lib/server';

export const metadata: Metadata = {
  title: 'Health articles reviewed by doctors',
  description: 'Clear health guidance in English and Urdu, written by verified doctors and reviewed by WishMD.',
};

interface Item {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  lang: string;
  publishedAt: string;
  authorName: string | null;
}

export default async function ArticlesPage() {
  const items = (await serverApi<Item[]>('/articles', 300)) ?? [];
  return (
    <div>
      <h1 className="text-[30px] font-semibold tracking-tight sm:text-[36px]">Health articles</h1>
      <p className="mt-1 text-ink-3">Written by verified doctors, reviewed by WishMD before publishing.</p>
      {items.length === 0 ? (
        <div className="glass mt-6 flex flex-col items-center px-6 py-14 text-center">
          <BookOpen className="h-8 w-8 text-ink-3" />
          <p className="mt-3 text-ink-3">No articles published yet.</p>
        </div>
      ) : (
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((a) => (
            <Link key={a.id} href={`/articles/${a.slug}`} className="glass group flex flex-col p-6 transition hover:-translate-y-0.5">
              <span className="chip w-fit">{a.lang === 'ur' ? 'اردو' : 'English'}</span>
              <h2 className="mt-4 text-lg font-semibold leading-snug group-hover:text-brand">{a.title}</h2>
              {a.summary && <p className="mt-2 line-clamp-3 text-[15px] text-ink-3">{a.summary}</p>}
              <p className="mt-auto pt-5 text-sm text-ink-3">
                {a.authorName} · {new Date(a.publishedAt).toLocaleDateString('en-PK', { dateStyle: 'medium' })}
              </p>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
