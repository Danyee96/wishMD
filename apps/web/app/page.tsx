import {
  BadgeCheck,
  ClipboardList,
  Eye,
  Filter,
  Globe,
  GraduationCap,
  HeartPulse,
  Lock,
  MessageCircle,
  ShieldCheck,
  Stethoscope,
  ThumbsUp,
  UserRound,
  UsersRound,
} from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SignedInRedirect } from '@/components/landing-bits';
import { SiteFooter } from '@/components/site-footer';
import { ThemeToggle } from '@/components/theme';
import { Logo } from '@/components/ui';

export const metadata: Metadata = {
  title: 'WishMD — Pakistan’s professional network for healthcare',
  description:
    'Join WishMD, the social network for healthcare in Pakistan. Verified doctors, nurses and healthcare professionals share cases, research and careers, and choose exactly whose content they see.',
};

const FEATURES = [
  { icon: BadgeCheck, title: 'Verified badges', body: 'Every professional badge is checked by a person against a licence, CNIC and selfie. No badge, no HCP access.' },
  { icon: Filter, title: 'You choose your feed', body: 'Verified HCPs switch between General, My specialty and HCPs-only content with one tap.' },
  { icon: Lock, title: 'Control who sees a post', body: 'Share with everyone, with verified HCPs only, or with your specialty only. The rule is enforced on our servers.' },
  { icon: ClipboardList, title: 'Clinical cases', body: 'A structured case template with a patient-consent check, shared only with colleagues.' },
  { icon: UsersRound, title: 'Specialty groups', body: 'An HCP-only group for every specialty, plus open communities and private groups.' },
  { icon: MessageCircle, title: 'Messaging', body: 'Real-time chat with connections. Messages from strangers arrive as requests you approve.' },
];

const AUDIENCES = [
  { icon: Stethoscope, title: 'Doctors and dentists', body: 'Discuss cases, follow your specialty and build your professional profile.' },
  { icon: HeartPulse, title: 'Nurses and allied health', body: 'Pharmacists, physiotherapists, psychologists and nurses get the same verified badge.' },
  { icon: GraduationCap, title: 'Students', body: 'Medical and dental students verify with their college ID and join student groups.' },
  { icon: UserRound, title: 'Everyone else', body: 'Follow trusted professionals, read health posts and join open health communities.' },
];

function FeedMock() {
  return (
    <div className="relative mx-auto w-full max-w-[460px]">
      <div className="absolute inset-0 -z-10 rounded-[3rem] bg-gradient-to-br from-brand/25 via-sky-300/25 to-violet-300/20 blur-2xl sm:-inset-6" />
      <div className="glass-strong rounded-[2rem] p-4">
        <div className="flex flex-wrap gap-1 rounded-2xl bg-surface/70 p-1 text-[12px] font-semibold">
          {['All', 'General', 'My specialty', 'HCPs only'].map((t, i) => (
            <span key={t} className={`rounded-full px-3 py-1.5 ${i === 2 ? 'bg-surface text-ink shadow-sm' : 'text-ink-3'}`}>{t}</span>
          ))}
        </div>
        <div className="mt-3 rounded-3xl bg-surface/80 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-brand/20 to-sky-300/30 font-semibold text-brand">AK</span>
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold">
                Dr. Ayesha Khan <BadgeCheck className="h-4 w-4 text-brand" />
              </p>
              <p className="text-[12px] text-ink-3">Consultant Dermatologist · 2 h</p>
            </div>
            <span className="chip chip-blue ml-auto !h-6 !px-2 text-[11px]"><Lock className="h-3 w-3" /> Dermatology only</span>
          </div>
          <div className="mt-3 rounded-2xl border border-brand/15 bg-brand/[0.05] p-3 text-[13px]">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-brand">Clinical case</p>
            <p className="mt-1 text-ink-2">28F, annular plaques on both shins for 6 months. Biopsy pending.</p>
            <p className="mt-2 rounded-xl bg-surface/80 px-2.5 py-1.5 font-medium">Which would you favour while we wait?</p>
          </div>
          <div className="mt-3 flex gap-4 text-[12px] text-ink-3">
            <span className="flex items-center gap-1"><ThumbsUp className="h-3.5 w-3.5" /> 24</span>
            <span className="flex items-center gap-1"><MessageCircle className="h-3.5 w-3.5" /> 9 comments</span>
          </div>
        </div>
        <div className="mt-3 rounded-3xl bg-surface/80 p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-full bg-gradient-to-br from-emerald-200/60 to-sky-200/60 font-semibold text-good">SM</span>
            <div>
              <p className="flex items-center gap-1.5 text-sm font-semibold">Dr. Sana Malik <BadgeCheck className="h-4 w-4 text-brand" /></p>
              <p className="text-[12px] text-ink-3">Paediatrician · 5 h</p>
            </div>
            <Globe className="ml-auto h-4 w-4 text-ink-3" />
          </div>
          <p className="mt-2 text-[13px] text-ink-2">Parents: a fever in a baby under 3 months always needs a doctor the same day. <span className="text-brand">#fever</span></p>
        </div>
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <>
      <SignedInRedirect />
      <header className="sticky top-0 z-50 px-3 pt-3 sm:px-6">
        <div className="glass-strong mx-auto flex h-16 max-w-7xl items-center gap-2 rounded-full px-3 sm:gap-3 sm:px-6">
          <Logo className="text-[28px]" />
          <nav className="ml-8 hidden gap-6 text-sm font-medium text-ink-2 md:flex">
            <a href="#features" className="hover:text-ink">Features</a>
            <a href="#who" className="hover:text-ink">Who it’s for</a>
            <a href="#trust" className="hover:text-ink">Trust</a>
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <ThemeToggle />
            <Link href="/login" className="btn btn-ghost btn-sm">Log in</Link>
            <Link href="/signup" className="btn btn-primary btn-sm">Join free</Link>
          </div>
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 pb-16 pt-14 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:pt-20">
          <div>
            <span className="chip chip-blue"><ShieldCheck className="h-4 w-4" /> Built for Pakistan’s healthcare community</span>
            <h1 className="h-display mt-5 text-[46px] leading-[1.04] sm:text-[64px]">
              Pakistan’s professional network for <span className="italic text-brand">healthcare.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-ink-2">
              Join as a member in two minutes. Healthcare professionals verify their licence to earn a badge,
              unlock HCP-only spaces and choose exactly whose content fills their feed.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/signup" className="btn btn-primary h-12 px-7 text-base">Join WishMD</Link>
              <Link href="/login" className="btn btn-glass h-12 px-7 text-base">I have an account</Link>
            </div>
            <p className="mt-6 flex items-center gap-2 text-sm text-ink-3">
              <BadgeCheck className="h-4 w-4 text-brand" /> Doctors, dentists, nurses, pharmacists, allied health and students
            </p>
          </div>
          <FeedMock />
        </section>

        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="glass-tint grid gap-6 rounded-[2rem] p-8 sm:grid-cols-3 sm:p-10">
            <div>
              <p className="font-display text-5xl">366,443</p>
              <p className="mt-1 text-white/80">doctors and dentists registered with PMDC</p>
            </div>
            <div>
              <p className="font-display text-5xl">3 feeds</p>
              <p className="mt-1 text-white/80">General, My specialty and HCPs only, for verified professionals</p>
            </div>
            <div>
              <p className="font-display text-5xl">1 badge</p>
              <p className="mt-1 text-white/80">checked by a person, never self-declared</p>
            </div>
            <p className="text-xs text-white/60 sm:col-span-3">Source for registered practitioners: PMDC register, pmdc.pk.</p>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">How it works</p>
          <h2 className="h-display mt-2 text-4xl sm:text-5xl">From sign-up to verified in three steps</h2>
          <ol className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              ['Confirm your email', 'Enter your email and the 6-digit code we send. That is the only code you need.'],
              ['Set up your profile', 'Add your name, password, photo, headline, experience and education.'],
              ['Verify as a professional', 'Upload your licence, CNIC and a selfie. Our team checks them, usually within 48 hours.'],
            ].map(([t, b], i) => (
              <li key={t} className="glass p-6">
                <span className="font-display text-5xl text-brand/40">{i + 1}</span>
                <h3 className="mt-2 text-lg font-semibold">{t}</h3>
                <p className="mt-1 text-ink-2">{b}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="features" className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-20 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">Features</p>
          <h2 className="h-display mt-2 text-4xl sm:text-5xl">A social network that knows who is a professional</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="glass p-6">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-solid text-white shadow-lg shadow-brand/25"><Icon className="h-6 w-6" /></span>
                <h3 className="mt-4 text-lg font-semibold">{title}</h3>
                <p className="mt-1 text-ink-2">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
          <div className="glass grid gap-8 p-8 sm:p-10 lg:grid-cols-2 lg:items-center">
            <div>
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">Who sees what</p>
              <h2 className="h-display mt-2 text-4xl">Every post has an audience</h2>
              <p className="mt-3 text-ink-2">
                Verified HCPs pick who can see each post. Members and guests never see HCP-only content, in the feed,
                in search or through a shared link.
              </p>
            </div>
            <div className="overflow-hidden rounded-3xl border border-line bg-surface/70">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#0b1a4a] text-white">
                  <tr><th className="px-4 py-3 font-semibold">Post shared with</th><th className="px-4 py-3 font-semibold">Members</th><th className="px-4 py-3 font-semibold">Verified HCPs</th></tr>
                </thead>
                <tbody className="divide-y divide-line">
                  <tr><td className="px-4 py-3 font-medium">Everyone</td><td className="px-4 py-3">Yes</td><td className="px-4 py-3">Yes</td></tr>
                  <tr><td className="px-4 py-3 font-medium">Verified HCPs only</td><td className="px-4 py-3">No</td><td className="px-4 py-3">Yes</td></tr>
                  <tr><td className="px-4 py-3 font-medium">My specialty only</td><td className="px-4 py-3">No</td><td className="px-4 py-3">Same specialty only</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </section>

        <section id="who" className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-20 sm:px-6">
          <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">Who it’s for</p>
          <h2 className="h-display mt-2 text-4xl sm:text-5xl">Open to everyone, built around professionals</h2>
          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {AUDIENCES.map(({ icon: Icon, title, body }) => (
              <div key={title} className="glass p-6">
                <Icon className="h-7 w-7 text-brand" />
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-ink-2">{body}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="trust" className="mx-auto max-w-7xl scroll-mt-28 px-4 pt-20 sm:px-6">
          <div className="grid gap-5 lg:grid-cols-3">
            <div className="lg:col-span-1">
              <p className="text-sm font-bold uppercase tracking-[0.16em] text-brand">Trust and safety</p>
              <h2 className="h-display mt-2 text-4xl">Safe for patients, serious for professionals</h2>
            </div>
            {[
              [ShieldCheck, 'Human verification', 'Licence documents are seen only by our verification team and deleted after review.'],
              [Eye, 'No patient details', 'Case posts need a consent check. Names, faces and record numbers are not allowed.'],
            ].map(([Icon, t, b]) => {
              const I = Icon as typeof ShieldCheck;
              return (
                <div key={t as string} className="glass p-6">
                  <I className="h-7 w-7 text-brand" />
                  <h3 className="mt-3 font-semibold">{t as string}</h3>
                  <p className="mt-1 text-sm text-ink-2">{b as string}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-4 pt-20 sm:px-6">
          <div className="glass-tint flex flex-col items-start gap-6 rounded-[2rem] p-10 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-4xl">Your professional home in healthcare.</h2>
              <p className="mt-2 text-white/80">Free to join. Verification is free for every licensed professional.</p>
            </div>
            <Link href="/signup" className="btn h-12 bg-white px-7 text-base text-[#1e3fd0] hover:bg-white/90">Join WishMD</Link>
          </div>
        </section>
      </main>
      <SiteFooter />
    </>
  );
}
