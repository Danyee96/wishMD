import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/providers';
import { themeScript } from '@/lib/theme';
import './globals.css';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: {
    default: 'WishMD — Pakistan’s professional network for healthcare',
    template: '%s · WishMD',
  },
  description:
    'The social network for healthcare in Pakistan. Verified doctors, nurses and healthcare professionals share cases, research and careers.',
  openGraph: { siteName: 'WishMD', type: 'website' },
  icons: { icon: '/icon.svg' },
};

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#f3f5fb' },
    { media: '(prefers-color-scheme: dark)', color: '#0c1221' },
  ],
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Serif+Display:ital@0;1&family=Inter:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <div className="app-backdrop" aria-hidden />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
