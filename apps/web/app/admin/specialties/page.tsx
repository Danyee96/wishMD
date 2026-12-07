'use client';

import { FormEvent, useState } from 'react';
import useSWR from 'swr';
import { PageHeader, PageLoader, useToast } from '@/components/ui';
import { api } from '@/lib/api';
import type { Specialty } from '@/lib/types';

export default function SpecialtiesPage() {
  const { data, mutate } = useSWR<Specialty[]>('/public/specialties');
  const [name, setName] = useState('');
  const [nameUr, setNameUr] = useState('');
  const toast = useToast();

  async function add(e: FormEvent) {
    e.preventDefault();
    try {
      await api('/admin/specialties', { method: 'POST', json: { name, nameUr: nameUr || undefined, sortOrder: data?.length ?? 0 } });
      setName('');
      setNameUr('');
      mutate();
    } catch (err) {
      toast((err as Error).message, 'error');
    }
  }

  async function rename(s: Specialty) {
    const n = window.prompt('Specialty name', s.name);
    if (!n || n === s.name) return;
    await api(`/admin/specialties/${s.id}`, { method: 'PATCH', json: { name: n } });
    mutate();
  }

  if (!data) return <PageLoader />;
  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader title="Specialties" subtitle="Used in search, verification, cases and patient routing." />
      <form onSubmit={add} className="glass mb-5 flex flex-wrap gap-3 p-4">
        <input required minLength={2} className="field flex-1" placeholder="Name (English)" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
        <input dir="rtl" className="field flex-1" placeholder="نام (اردو)" value={nameUr} onChange={(e) => setNameUr(e.target.value)} aria-label="Urdu name" />
        <button className="btn btn-primary">Add</button>
      </form>
      <ul className="glass divide-y divide-line !p-0">
        {data.map((s) => (
          <li key={s.id} className="flex items-center justify-between px-5 py-3">
            <span>
              <span className="font-medium">{s.name}</span>
              {s.nameUr && <span className="ml-3 text-ink-3" dir="rtl">{s.nameUr}</span>}
            </span>
            <button className="btn btn-ghost btn-sm" onClick={() => rename(s)}>Rename</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
