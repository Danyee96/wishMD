import Link from 'next/link';
import { AppNav } from '@/components/app-nav';
import { SiteFooter } from '@/components/site-footer';

export default function NotFound() {
  return (
    <>
      <AppNav />
      <main className="mx-auto flex min-h-[55vh] max-w-xl flex-col items-center justify-center px-4 text-center">
        <p className="font-display text-7xl text-brand/30">404</p>
        <h1 className="mt-2 text-2xl font-semibold">This page isn’t here</h1>
        <p className="mt-1 text-ink-3">The link may be old, or the page was moved.</p>
        <Link href="/" className="btn btn-primary mt-6">Go home</Link>
      </main>
      <SiteFooter />
    </>
  );
}
