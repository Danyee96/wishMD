'use client';

import { usePathname, useRouter } from 'next/navigation';
import { ReactNode, useEffect } from 'react';
import { useMe } from '@/lib/hooks';
import { Me } from '@/lib/types';
import { Empty, PageLoader } from './ui';

/** Renders children only for a signed-in member; otherwise sends them to /login and back. */
export function RequireAuth({ children }: { children: (me: Me) => ReactNode }) {
  const { me, loading } = useMe();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    if (!loading && !me) router.replace(`/login?next=${encodeURIComponent(path)}`);
  }, [loading, me, path, router]);
  if (loading || !me) return <PageLoader />;
  return <>{children(me)}</>;
}

export function RequireStaff({ children }: { children: (me: Me) => ReactNode }) {
  return (
    <RequireAuth>
      {(me) =>
        me.staffRole ? (
          children(me)
        ) : (
          <div className="mx-auto max-w-xl pt-16">
            <Empty title="Staff only" body="This area is for the WishMD team." />
          </div>
        )
      }
    </RequireAuth>
  );
}
