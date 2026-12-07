'use client';

import { Search } from 'lucide-react';
import { useState } from 'react';
import useSWR from 'swr';
import { PageHeader, PageLoader, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import { timeAgo, titleCase } from '@/lib/format';
import { useMe } from '@/lib/hooks';

interface U {
  id: string;
  email: string;
  name: string | null;
  role: string;
  staffRole: string | null;
  status: 'ACTIVE' | 'SUSPENDED';
  city: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export default function UsersPage() {
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState('');
  const { me } = useMe();
  const { data, mutate } = useSWR<U[]>(`/admin/users?q=${encodeURIComponent(query)}&role=${role}`);
  const toast = useToast();

  async function patch(id: string, path: string, json: unknown) {
    try {
      await api(`/admin/users/${id}/${path}`, { method: 'PATCH', json });
      mutate();
      toast('Updated');
    } catch (e) {
      toast((e as Error).message, 'error');
    }
  }

  return (
    <div>
      <PageHeader title="Users" />
      <div className="mb-5 flex flex-wrap gap-3">
        <form className="relative flex-1" onSubmit={(e) => { e.preventDefault(); setQuery(q); }}>
          <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-3" />
          <input className="field !rounded-full pl-10" placeholder="Search email or name" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
        </form>
        <select className="field !w-auto !rounded-full" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role">
          <option value="">All roles</option>
          <option value="USER">Public users</option>
          <option value="DOCTOR">Doctors</option>
          <option value="HCP">Other HCPs</option>
          <option value="STUDENT">Students</option>
        </select>
      </div>
      {!data ? (
        <PageLoader />
      ) : (
        <div className="glass overflow-x-auto !p-0">
          <table className="w-full min-w-[760px] text-left text-[15px]">
            <thead className="text-xs uppercase tracking-wide text-ink-3">
              <tr className="border-b border-line">
                <th className="px-5 py-3 font-semibold">User</th>
                <th className="px-5 py-3 font-semibold">Role</th>
                <th className="px-5 py-3 font-semibold">Staff</th>
                <th className="px-5 py-3 font-semibold">Last login</th>
                <th className="px-5 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody>
              {data.map((u) => (
                <tr key={u.id} className="border-b border-line last:border-0">
                  <td className="px-5 py-3">
                    <p className="font-semibold">{u.name ?? '—'}</p>
                    <p className="text-sm text-ink-3">{u.email} · {u.city ?? '—'}</p>
                  </td>
                  <td className="px-5 py-3">{titleCase(u.role)}</td>
                  <td className="px-5 py-3">
                    <select
                      className="field !h-9 !w-36 !rounded-full text-sm"
                      value={u.staffRole ?? ''}
                      disabled={u.id === me?.id}
                      onChange={(e) => patch(u.id, 'staff-role', { staffRole: e.target.value || null })}
                      aria-label={`Staff role for ${u.email}`}
                    >
                      <option value="">None</option>
                      <option value="VERIFIER">Verifier</option>
                      <option value="MODERATOR">Moderator</option>
                      <option value="ADMIN">Admin</option>
                    </select>
                  </td>
                  <td className="px-5 py-3 text-sm text-ink-3">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                  <td className="px-5 py-3">
                    {u.id !== me?.id && (
                      <button
                        className={`btn btn-sm ${u.status === 'ACTIVE' ? 'btn-glass' : 'btn-danger'}`}
                        onClick={() => patch(u.id, 'status', { status: u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE' })}
                      >
                        {u.status === 'ACTIVE' ? 'Suspend' : 'Suspended · restore'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
