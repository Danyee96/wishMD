'use client';

import { Lock } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import useSWR from 'swr';
import { PostCard } from '@/components/feed';
import { Empty, PageLoader } from '@/components/ui';
import { useMe } from '@/lib/hooks';
import type { Post } from '@/lib/types';

export default function PostPage() {
  const { id } = useParams<{ id: string }>();
  const { me, loading } = useMe();
  const { data, error, mutate } = useSWR<Post>(loading ? null : `/posts/${id}`);
  if (loading || (!data && !error)) return <PageLoader />;
  if (error || !data) {
    return (
      <div className="mx-auto max-w-xl pt-6">
        <Empty
          icon={<Lock className="h-6 w-6" />}
          title="This post isn’t available"
          body={me ? 'It may have been deleted, or it is shared only with verified healthcare professionals.' : 'Log in to see it. Some posts are shared only with verified healthcare professionals.'}
          action={!me ? <Link href={`/login?next=/p/${id}`} className="btn btn-primary">Log in</Link> : undefined}
        />
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-2xl">
      <PostCard post={data} onChange={() => mutate()} open />
    </div>
  );
}
