'use client';

import { Search, UsersRound } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import useSWR from 'swr';
import { PostCard } from '@/components/feed';
import { GroupTypeChip } from '@/components/group-bits';
import { PersonRow } from '@/components/people';
import { Empty, PageLoader, Tabs } from '@/components/ui';
import { CITIES } from '@/lib/format';
import { useSpecialties } from '@/lib/hooks';
import type { Group, Person, Post } from '@/lib/types';

type T = 'all' | 'people' | 'posts' | 'groups';

function Results() {
  const params = useSearchParams();
  const router = useRouter();
  const q = params.get('q') ?? '';
  const [type, setType] = useState<T>('all');
  const [f, setF] = useState({ verified: false, specialty: '', city: '' });
  const specialties = useSpecialties();
  const qs = new URLSearchParams({ q });
  if (type !== 'all') qs.set('type', type);
  if (f.verified) qs.set('verified', 'true');
  if (f.specialty) qs.set('specialty', f.specialty);
  if (f.city) qs.set('city', f.city);
  const { data, mutate } = useSWR<{ people?: Person[]; posts?: Post[]; groups?: Group[] }>(`/search?${qs}`);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <form
        className="relative"
        onSubmit={(e) => {
          e.preventDefault();
          const v = new FormData(e.currentTarget).get('q');
          router.push(`/search?q=${encodeURIComponent(String(v ?? ''))}`);
        }}
      >
        <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-ink-3" />
        <input name="q" defaultValue={q} key={q} className="field !h-14 !rounded-full !pl-12 text-base" placeholder="Search people, posts, #tags, groups" />
      </form>
      <Tabs value={type} onChange={setType} items={[{ value: 'all', label: 'All' }, { value: 'people', label: 'People' }, { value: 'posts', label: 'Posts' }, { value: 'groups', label: 'Groups' }]} />
      {(type === 'all' || type === 'people') && (
        <div className="flex flex-wrap gap-2">
          <label className="chip cursor-pointer"><input type="checkbox" checked={f.verified} onChange={(e) => setF({ ...f, verified: e.target.checked })} className="accent-brand-solid" /> Verified only</label>
          <select className="field !h-9 !w-auto !rounded-full !py-0 text-sm" value={f.specialty} onChange={(e) => setF({ ...f, specialty: e.target.value })} aria-label="Specialty">
            <option value="">Any specialty</option>
            {specialties.map((s) => <option key={s.id} value={s.slug}>{s.name}</option>)}
          </select>
          <select className="field !h-9 !w-auto !rounded-full !py-0 text-sm" value={f.city} onChange={(e) => setF({ ...f, city: e.target.value })} aria-label="City">
            <option value="">Any city</option>
            {CITIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </div>
      )}
      {!data ? (
        <PageLoader />
      ) : (
        <>
          {!!data.people?.length && (
            <section className="glass p-5">
              <h2 className="font-semibold">People</h2>
              <div className="mt-4 space-y-4">{data.people.map((p) => <PersonRow key={p.id} person={p} />)}</div>
            </section>
          )}
          {!!data.groups?.length && (
            <section className="glass p-5">
              <h2 className="font-semibold">Groups</h2>
              <div className="mt-3 divide-y divide-line">
                {data.groups.map((g) => (
                  <Link key={g.id} href={`/groups/${g.slug}`} className="flex items-center gap-3 py-3 hover:text-brand">
                    <UsersRound className="h-5 w-5 text-brand" />
                    <span className="flex-1 font-medium">{g.name}</span>
                    <GroupTypeChip type={g.type} />
                  </Link>
                ))}
              </div>
            </section>
          )}
          {data.posts?.map((p) => <PostCard key={p.id} post={p} onChange={() => mutate()} />)}
          {!data.people?.length && !data.posts?.length && !data.groups?.length && <Empty title="No results" body="Try another word, or a #tag." />}
        </>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense>
      <Results />
    </Suspense>
  );
}
