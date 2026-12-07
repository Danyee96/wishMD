import type { MetadataRoute } from 'next';
import { SITE_URL } from '@/lib/server';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/in/', '/p/', '/articles'],
        disallow: ['/admin', '/messages', '/notifications', '/verify', '/settings', '/profile', '/saved', '/network', '/api'],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
