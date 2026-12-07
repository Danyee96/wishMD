'use client';

import clsx from 'clsx';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ReactNode } from 'react';

export interface SideItem {
  href: string;
  label: string;
  icon: ReactNode;
  exact?: boolean;
  badge?: number;
}

/** Glass sidebar on desktop, horizontal pill tabs on mobile. Used by the admin console. */
export function SideShell({ title, items, children, footer }: { title: ReactNode; items: SideItem[]; children: ReactNode; footer?: ReactNode }) {
  const path = usePathname();
  const active = (it: SideItem) => (it.exact ? path === it.href : path === it.href || path.startsWith(`${it.href}/`));
  return (
    <div className="mx-auto grid max-w-7xl gap-6 px-4 pt-6 sm:px-6 lg:grid-cols-[248px_1fr]">
      <aside className="lg:sticky lg:top-28 lg:self-start">
        <nav className="glass hidden p-3 lg:block" aria-label="Section">
          <div className="px-3 pb-3 pt-1">{title}</div>
          <ul className="space-y-0.5">
            {items.map((it) => (
              <li key={it.href}>
                <Link
                  href={it.href}
                  aria-current={active(it) ? 'page' : undefined}
                  className={clsx(
                    'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-medium transition',
                    active(it) ? 'bg-surface/90 text-brand shadow-sm' : 'text-ink-2 hover:bg-surface/60 hover:text-ink',
                  )}
                >
                  <span className="[&>svg]:h-[18px] [&>svg]:w-[18px]">{it.icon}</span>
                  {it.label}
                  {!!it.badge && <span className="ml-auto rounded-full bg-brand-solid px-2 py-0.5 text-[11px] font-bold text-white">{it.badge}</span>}
                </Link>
              </li>
            ))}
          </ul>
          {footer && <div className="mt-3 border-t border-line pt-3">{footer}</div>}
        </nav>
        <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:hidden" aria-label="Section">
          {items.map((it) => (
            <Link key={it.href} href={it.href} className={clsx('btn btn-sm shrink-0', active(it) ? 'btn-primary' : 'btn-glass')}>
              {it.label}
            </Link>
          ))}
        </nav>
      </aside>
      <div className="min-w-0 pb-10">{children}</div>
    </div>
  );
}
