'use client';

import { BookOpen, Flag, LayoutDashboard, ListTree, ScrollText, ShieldCheck, Users } from 'lucide-react';
import { RequireStaff } from '@/components/guards';
import { SideShell } from '@/components/side-shell';
import { AppNav } from '@/components/app-nav';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <AppNav />
      <RequireStaff>
        {(me) => {
          const s = me.staffRole;
          const admin = s === 'ADMIN';
          const items = [
            { href: '/admin', label: 'Overview', icon: <LayoutDashboard />, exact: true },
            ...(admin || s === 'VERIFIER' ? [{ href: '/admin/verifications', label: 'Verifications', icon: <ShieldCheck /> }] : []),
            ...(admin || s === 'MODERATOR'
              ? [
                  { href: '/admin/reports', label: 'Reports', icon: <Flag /> },
                  { href: '/admin/articles', label: 'Articles', icon: <BookOpen /> },
                ]
              : []),
            ...(admin
              ? [
                  { href: '/admin/users', label: 'Users', icon: <Users /> },
                  { href: '/admin/specialties', label: 'Specialties', icon: <ListTree /> },
                  { href: '/admin/audit', label: 'Audit log', icon: <ScrollText /> },
                ]
              : []),
          ];
          return (
            <SideShell
              title={
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-ink-3">Admin console</p>
                  <p className="mt-1 truncate font-semibold">{me.name ?? me.email}</p>
                  <span className="chip mt-1.5 !h-6 text-xs">{s?.toLowerCase()}</span>
                </div>
              }
              items={items}
            >
              {children}
            </SideShell>
          );
        }}
      </RequireStaff>
    </>
  );
}
