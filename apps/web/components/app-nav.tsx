'use client';

import clsx from 'clsx';
import {
  BadgeCheck,
  Bell,
  Bookmark,
  Home,
  LogOut,
  MessageCircle,
  Search,
  Settings,
  Shield,
  UserRound,
  UsersRound,
  Network,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { useMe, useSocketEvent } from '@/lib/hooks';
import { isVerified } from '@/lib/types';
import { ThemeToggle } from './theme';
import { Avatar, Logo } from './ui';

const TABS = [
  { href: '/feed', label: 'Home', icon: Home },
  { href: '/network', label: 'Network', icon: Network },
  { href: '/groups', label: 'Groups', icon: UsersRound },
  { href: '/messages', label: 'Messages', icon: MessageCircle },
  { href: '/notifications', label: 'Alerts', icon: Bell },
] as const;

/** Top bar for the signed-in app: search, main tabs and the profile menu. Bottom tabs on phones. */
export function AppNav() {
  const { me, mutate } = useMe();
  const path = usePathname();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useSocketEvent('notification:new', () => mutate(), !!me);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (menu.current && !menu.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);
  useEffect(() => setOpen(false), [path]);

  function search(e: FormEvent) {
    e.preventDefault();
    if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
  }

  async function logout() {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    await mutate(null, { revalidate: false });
    router.replace('/');
  }

  const badge = (href: string) =>
    href === '/notifications' ? (me?.unreadNotifications ?? 0) : href === '/network' ? (me?.pendingConnections ?? 0) : 0;
  const active = (href: string) => path === href || path.startsWith(`${href}/`);

  return (
    <>
      <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6">
        <div className="glass-strong mx-auto flex h-16 max-w-7xl items-center gap-3 rounded-full px-3 sm:px-5">
          <Link href={me ? '/feed' : '/'} className="shrink-0 px-1">
            <Logo className="text-[26px]" />
          </Link>
          <form onSubmit={search} className="relative min-w-0 flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search people, posts, groups"
              aria-label="Search"
              className="field !h-10 !rounded-full !pl-10 text-sm"
            />
          </form>
          {me ? (
            <>
              <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Main">
                {TABS.map(({ href, label, icon: Icon }) => (
                  <Link
                    key={href}
                    href={href}
                    aria-current={active(href) ? 'page' : undefined}
                    className={clsx(
                      'relative flex w-[72px] flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[11px] font-semibold transition',
                      active(href) ? 'text-brand' : 'text-ink-3 hover:text-ink',
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {label}
                    {badge(href) > 0 && (
                      <span className="absolute right-3 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger-solid px-1 text-[10px] text-white">
                        {badge(href)}
                      </span>
                    )}
                  </Link>
                ))}
              </nav>
              <div ref={menu} className="relative ml-auto md:ml-1">
                <button
                  onClick={() => setOpen((o) => !o)}
                  className="flex items-center rounded-full p-0.5 ring-brand/30 transition hover:ring-4"
                  aria-haspopup="menu"
                  aria-expanded={open}
                  aria-label="Your menu"
                >
                  <Avatar name={me.name} fileId={me.avatarFileId} size={38} />
                </button>
                {open && (
                  <div role="menu" className="absolute right-0 top-12 w-72 max-w-[calc(100vw-2rem)] rounded-3xl border border-line bg-surface p-2 shadow-float">
                    <Link href={`/in/${me.handle}`} className="flex items-center gap-3 rounded-2xl p-3 hover:bg-surface-hover">
                      <Avatar name={me.name} fileId={me.avatarFileId} size={44} />
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{me.name}</p>
                        <p className="truncate text-sm text-ink-3">{me.headline ?? 'View your profile'}</p>
                      </div>
                    </Link>
                    <div className="divider my-1" />
                    <MenuLink href={`/in/${me.handle}`} icon={<UserRound />}>View profile</MenuLink>
                    <MenuLink href="/saved" icon={<Bookmark />}>Saved posts</MenuLink>
                    {!isVerified(me) || me.role === 'STUDENT' ? (
                      <MenuLink href="/verify" icon={<BadgeCheck />}>Verify as a professional</MenuLink>
                    ) : null}
                    <MenuLink href="/settings" icon={<Settings />}>Settings</MenuLink>
                    {me.staffRole && <MenuLink href="/admin" icon={<Shield />}>Admin console</MenuLink>}
                    <ThemeToggle menu />
                    <div className="divider my-1" />
                    <button onClick={logout} className="flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] text-ink-2 hover:bg-surface-hover">
                      <LogOut className="h-4 w-4" /> Log out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="ml-auto flex items-center gap-2">
              <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
              <Link href="/signup" className="btn btn-primary btn-sm">Join</Link>
            </div>
          )}
        </div>
      </header>

      {me && (
        <nav className="glass-strong fixed inset-x-3 bottom-3 z-50 flex justify-around rounded-full py-1.5 md:hidden" aria-label="Main">
          {TABS.map(({ href, label, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              aria-current={active(href) ? 'page' : undefined}
              className={clsx('relative flex flex-col items-center gap-0.5 px-2 py-1 text-[10px] font-semibold', active(href) ? 'text-brand' : 'text-ink-3')}
            >
              <Icon className="h-5 w-5" />
              {label}
              {badge(href) > 0 && <span className="absolute right-1 top-0 h-2 w-2 rounded-full bg-bad" />}
            </Link>
          ))}
        </nav>
      )}
    </>
  );
}

function MenuLink({ href, icon, children }: { href: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <Link href={href} role="menuitem" className="flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] text-ink-2 hover:bg-surface-hover hover:text-ink [&>svg]:h-4 [&>svg]:w-4">
      {icon}
      {children}
    </Link>
  );
}
