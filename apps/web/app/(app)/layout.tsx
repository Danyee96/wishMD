import { AppNav } from '@/components/app-nav';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppNav />
      <main className="mx-auto max-w-7xl px-3 pb-28 pt-5 sm:px-6 md:pb-12">{children}</main>
    </>
  );
}
