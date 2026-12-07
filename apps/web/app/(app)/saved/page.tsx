'use client';

import { Bookmark } from 'lucide-react';
import useSWR from 'swr';
import { PostCard } from '@/components/feed';
import { RequireAuth } from '@/components/guards';
import { Empty, PageHeader, PageLoader } from '@/components/ui';
import type { Post } from '@/lib/types';

function Saved() {
  const { data, mutate } = useSWR<Post[]>('/me/saved');
  if (!data) return <PageLoader />;
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <PageHeader title="Saved posts" subtitle="Only you can see what you save." />
      {data.length === 0 ? (
        <Empty icon={<Bookmark className="h-6 w-6" />} title="Nothing saved yet" body="Tap Save on a post to keep it here." />
      ) : (
        data.map((p) => <PostCard key={p.id} post={p} onChange={() => mutate()} />)
      )}
    </div>
  );
}

export default function SavedPage() {
  return <RequireAuth>{() => <Saved />}</RequireAuth>;
}
