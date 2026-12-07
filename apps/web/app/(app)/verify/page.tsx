'use client';

import { BadgeCheck, Clock, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { FormEvent, useState } from 'react';
import useSWR from 'swr';
import { RequireAuth } from '@/components/guards';
import { Card, ErrorText, Field, PageLoader } from '@/components/ui';
import { DocSlot, Uploaded } from '@/components/uploader';
import { api } from '@/lib/api';
import { useMe, useSpecialties } from '@/lib/hooks';
import { isVerified, Me } from '@/lib/types';

const PROFESSIONS = [
  ['DOCTOR', 'Doctor (MBBS)'],
  ['DENTIST', 'Dentist (BDS)'],
  ['NURSE', 'Nurse or midwife'],
  ['PHARMACIST', 'Pharmacist'],
  ['PHYSIOTHERAPIST', 'Physiotherapist'],
  ['PSYCHOLOGIST', 'Psychologist'],
  ['STUDENT', 'Medical or dental student'],
  ['OTHER', 'Other healthcare professional'],
] as const;

interface MyRequest {
  id: string;
  status: 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED';
  reviewNote: string | null;
  createdAt: string;
}

function Verify({ me }: { me: Me }) {
  const { data: req, isLoading, mutate } = useSWR<MyRequest | null>('/verification/me');
  const { mutate: refreshMe } = useMe();
  const specialties = useSpecialties();
  const { data: councils } = useSWR<{ code: string; name: string }[]>('/verification/councils');
  const [form, setForm] = useState({
    profession: 'DOCTOR',
    council: 'PMDC',
    registrationNo: '',
    fullName: me.name ?? '',
    specialtyId: '',
  });
  const [docs, setDocs] = useState<Record<string, Uploaded | undefined>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const student = form.profession === 'STUDENT';

  if (isLoading) return <PageLoader />;

  if (isVerified(me) && me.role !== 'STUDENT') {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <BadgeCheck className="mx-auto h-10 w-10 text-brand" />
        <h1 className="mt-3 text-2xl font-semibold">You’re verified</h1>
        <p className="mt-1 text-ink-3">Your badge is live on your profile.</p>
        <Link href="/feed" className="btn btn-primary mt-5">Go to your feed</Link>
      </Card>
    );
  }

  if (req?.status === 'PENDING') {
    return (
      <Card className="mx-auto max-w-xl text-center">
        <Clock className="mx-auto h-10 w-10 text-brand" />
        <h1 className="mt-3 text-2xl font-semibold">Your request is under review</h1>
        <p className="mt-1 text-ink-3">
          Our team checks every registration by hand, usually within 24–48 hours. We’ll notify you by email and
          here in WishMD.
        </p>
      </Card>
    );
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    try {
      const documents = Object.entries(docs)
        .filter(([, v]) => v)
        .map(([kind, v]) => ({ kind, fileId: v!.id }));
      await api('/verification', {
        method: 'POST',
        json: { ...form, specialtyId: form.specialtyId || undefined, documents },
      });
      await mutate();
      await refreshMe();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const slot = (kind: string, label: string, hint: string, required = false) => (
    <DocSlot
      key={kind}
      label={label}
      hint={hint}
      required={required}
      value={docs[kind]}
      onChange={(v) => setDocs((d) => ({ ...d, [kind]: v }))}
    />
  );

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-6">
        <span className="chip chip-blue"><ShieldCheck className="h-4 w-4" /> For healthcare professionals</span>
        <h1 className="mt-4 text-[30px] font-semibold tracking-tight sm:text-[36px]">Get verified on WishMD</h1>
        <p className="mt-1 text-ink-3">
          We check your registration with your council and a photo ID. Documents are encrypted and seen only by
          our verification team.
        </p>
      </div>

      {req && (req.status === 'NEEDS_INFO' || req.status === 'REJECTED') && (
        <div role="alert" className="mb-5 rounded-3xl border border-warn/30 bg-warning-subtle p-5 text-[15px] text-warn">
          <p className="font-semibold">
            {req.status === 'NEEDS_INFO' ? 'We need a little more information' : 'Your last request was not approved'}
          </p>
          {req.reviewNote && <p className="mt-1">{req.reviewNote}</p>}
          <p className="mt-1">Please correct the details below and send again.</p>
        </div>
      )}

      <form onSubmit={submit} className="glass space-y-6 p-6 sm:p-8">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="I am a">
            <select className="field" value={form.profession} onChange={(e) => setForm({ ...form, profession: e.target.value, council: e.target.value === 'STUDENT' ? 'COLLEGE' : form.council })}>
              {PROFESSIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Full name as on registration">
            <input required minLength={3} maxLength={80} className="field" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </Field>
          <Field label="Registration body">
            <select className="field" value={form.council} onChange={(e) => setForm({ ...form, council: e.target.value })}>
              {(councils ?? []).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
            </select>
          </Field>
          <Field label={student ? 'Student / roll number' : 'Registration number'}>
            <input required minLength={2} maxLength={40} className="field" value={form.registrationNo} onChange={(e) => setForm({ ...form, registrationNo: e.target.value })} />
          </Field>
          <Field label="Specialty" className="sm:col-span-2">
            <select className="field" value={form.specialtyId} onChange={(e) => setForm({ ...form, specialtyId: e.target.value })}>
              <option value="">{student ? 'Not applicable' : 'Choose your specialty'}</option>
              {specialties.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
        </div>

        <div className="space-y-3">
          <p className="label !mb-0">Documents</p>
          {student
            ? slot('STUDENT_ID', 'Student ID card', 'Front side, clear photo', true)
            : slot('LICENSE', 'Registration certificate / licence', 'PMDC certificate or card', true)}
          {!student && slot('DEGREE', 'Degree', 'Optional, helps us verify faster')}
          {slot('CNIC_FRONT', 'CNIC front', 'Must match the name above', true)}
          {slot('CNIC_BACK', 'CNIC back', 'Optional')}
          {slot('SELFIE', 'Selfie', 'A clear photo of your face, matched with your CNIC', true)}
        </div>

        <ErrorText>{error}</ErrorText>
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-line pt-5">
          <p className="max-w-md text-sm text-ink-3">
            By submitting you confirm these documents are yours and accurate. False information leads to a permanent ban.
          </p>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Sending…' : 'Submit for review'}</button>
        </div>
      </form>
    </div>
  );
}

export default function VerifyPage() {
  return <RequireAuth>{(me) => <Verify me={me} />}</RequireAuth>;
}
