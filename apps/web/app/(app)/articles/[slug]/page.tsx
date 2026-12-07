import { ArrowLeft, BadgeCheck } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverApi } from '@/lib/server';

interface Article {
  slug: string;
  title: string;
  summary: string | null;
  body: string;
  lang: string;
  publishedAt: string;
  authorName: string | null;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params;
  const a = await serverApi<Article>(`/articles/${encodeURIComponent(slug)}`, 300);
  return a ? { title: a.title, description: a.summary ?? undefined } : { title: 'Article not found' };
}

export default async function ArticlePage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const a = await serverApi<Article>(`/articles/${encodeURIComponent(slug)}`, 300);
  if (!a) notFound();
  return (
    <article className="mx-auto max-w-3xl" dir={a.lang === 'ur' ? 'rtl' : 'ltr'} lang={a.lang}>
      <Link href="/articles" className="inline-flex items-center gap-1 text-sm font-medium text-ink-3 hover:text-ink" dir="ltr">
        <ArrowLeft className="h-4 w-4" /> All articles
      </Link>
      <div className="glass mt-4 p-6 sm:p-10">
        <h1 className="h-display text-[34px] leading-tight sm:text-[44px]">{a.title}</h1>
        {a.summary && <p className="mt-4 text-lg text-ink-2">{a.summary}</p>}
        <p className="mt-5 flex items-center gap-2 text-sm text-ink-3">
          <BadgeCheck className="h-4 w-4 text-brand" />
          By {a.authorName} · Reviewed by WishMD ·{' '}
          {new Date(a.publishedAt).toLocaleDateString('en-PK', { dateStyle: 'long' })}
        </p>
        <div className="divider my-8" />
        <div className="space-y-4 text-[17px] leading-[1.75] text-ink-2">
          {a.body.split(/\n{2,}/).map((p, i) => (
            <p key={i} className="whitespace-pre-line">{p}</p>
          ))}
        </div>
      </div>
      <p className="mt-4 text-center text-xs text-ink-3" dir="ltr">
        For information only. It does not replace advice from your own doctor.
      </p>
    </article>
  );
}
