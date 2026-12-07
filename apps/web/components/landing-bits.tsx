'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useMe } from '@/lib/hooks';

/** Signed-in members skip the landing page and go straight to their feed. */
export function SignedInRedirect() {
  const { me } = useMe();
  const router = useRouter();
  useEffect(() => {
    if (me) router.replace('/feed');
  }, [me, router]);
  return null;
}
