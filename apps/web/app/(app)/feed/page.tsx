'use client';

import { X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { FeedView } from '@/components/feed';
import { RequireAuth } from '@/components/guards';
import { ProfileCard, Suggestions, Trending } from '@/components/sidebar';

function Home() {
  const tag = useSearchParams().get('tag') ?? undefined;
  return (
    <RequireAuth>
      {(me) => (
        <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)_300px]">
          <aside className="hidden lg:block lg:sticky lg:top-24 lg:self-start">
            <ProfileCard me={me} />
          </aside>
          <section className="min-w-0">
            {tag && (
              <div className="glass mb-4 flex items-center justify-between px-5 py-3">
                <p className="font-semibold">Posts tagged <span className="text-brand">#{tag}</span></p>
                <Link href="/feed" className="btn btn-ghost btn-sm"><X className="h-4 w-4" /> Clear</Link>
              </div>
            )}
            <FeedView key={tag ?? 'home'} tag={tag} />
          </section>
          <aside className="hidden space-y-5 lg:block lg:sticky lg:top-24 lg:self-start">
            <Trending />
            <Suggestions />
          </aside>
        </div>
      )}
    </RequireAuth>
  );
}

export default function FeedPage() {
  return (
    <Suspense>
      <Home />
    </Suspense>
  );
}
