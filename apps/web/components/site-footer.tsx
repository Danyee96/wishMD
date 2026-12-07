import Link from 'next/link';
import { Logo } from './ui';

export function SiteFooter() {
  return (
    <footer className="mx-auto mt-16 max-w-7xl px-4 pb-10 sm:px-6">
      <div className="glass flex flex-col gap-6 p-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <Logo className="text-2xl" />
          <p className="mt-1 text-sm text-ink-3">Pakistan’s professional network for healthcare.</p>
        </div>
        <nav className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-ink-2">
          <Link href="/signup" className="hover:text-ink">Join</Link>
          <Link href="/login" className="hover:text-ink">Log in</Link>
          <Link href="/articles" className="hover:text-ink">Health articles</Link>
          <Link href="/#trust" className="hover:text-ink">Trust and safety</Link>
        </nav>
        <p className="text-xs text-ink-3">© {new Date().getFullYear()} WishMD</p>
      </div>
    </footer>
  );
}
