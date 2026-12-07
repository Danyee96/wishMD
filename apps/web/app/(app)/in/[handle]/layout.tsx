import type { Metadata } from 'next';
import { serverApi } from '@/lib/server';

export async function generateMetadata({ params }: { params: Promise<{ handle: string }> }): Promise<Metadata> {
  const { handle } = await params;
  const p = await serverApi<{ name: string; headline: string | null; about: string | null }>(`/profiles/${handle}`);
  if (!p) return { title: 'Profile' };
  return {
    title: p.name,
    description: p.headline ?? p.about?.slice(0, 160) ?? `${p.name} on WishMD`,
    alternates: { canonical: `/in/${handle}` },
  };
}

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}
