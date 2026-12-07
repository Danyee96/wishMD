import type { MetadataRoute } from 'next';
import { serverApi, SITE_URL } from '@/lib/server';

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const data = await serverApi<{ people: { handle: string; updatedAt: string }[]; articles: { slug: string; updatedAt: string }[] }>('/public/sitemap', 3600);
  return [
    { url: `${SITE_URL}/`, changeFrequency: 'weekly', priority: 1 },
    { url: `${SITE_URL}/articles`, changeFrequency: 'weekly', priority: 0.6 },
    ...(data?.people ?? []).map((p) => ({ url: `${SITE_URL}/in/${p.handle}`, lastModified: p.updatedAt, priority: 0.7 })),
    ...(data?.articles ?? []).map((a) => ({ url: `${SITE_URL}/articles/${a.slug}`, lastModified: a.updatedAt, priority: 0.5 })),
  ];
}
