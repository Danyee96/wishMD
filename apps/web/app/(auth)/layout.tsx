import Link from 'next/link';
import { ThemeToggle } from '@/components/theme';
import { Logo } from '@/components/ui';

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center px-4 py-8 sm:px-6">
      <div className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6"><ThemeToggle /></div>
      <Link href="/" aria-label="WishMD home" className="relative z-10 mb-6"><Logo className="text-[34px]" /></Link>
      <div className="w-full">{children}</div>
    </main>
  );
}
