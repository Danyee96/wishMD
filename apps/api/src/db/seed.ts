/**
 * Seeds reference data. Safe to run more than once.
 *   - specialties (always)
 *   - a system account that owns WishMD's own groups (always; it cannot log in)
 *   - one official HCP-only group per specialty, plus public community groups (always)
 *   - demo members, posts and connections when SEED_DEMO=true (local testing only; never on production)
 *
 * Admins are not seeded: sign up normally with an email listed in ADMIN_EMAILS and the account becomes ADMIN.
 */
import { and, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import { extractTags, hashPassword } from '../common/util';
import * as schema from './schema';

const SPECIALTIES: [string, string][] = [
  ['General Physician', 'جنرل فزیشن'],
  ['Family Medicine', 'فیملی میڈیسن'],
  ['Internal Medicine', 'انٹرنل میڈیسن'],
  ['Cardiology', 'امراض قلب'],
  ['Dermatology', 'جلدی امراض'],
  ['Gynecology & Obstetrics', 'گائناکالوجی'],
  ['Pediatrics', 'بچوں کے امراض'],
  ['Orthopedics', 'ہڈیوں کے امراض'],
  ['ENT', 'ناک کان گلا'],
  ['Ophthalmology', 'امراض چشم'],
  ['Psychiatry', 'نفسیاتی امراض'],
  ['Neurology', 'اعصابی امراض'],
  ['Gastroenterology', 'معدے کے امراض'],
  ['Pulmonology', 'پھیپھڑوں کے امراض'],
  ['Endocrinology & Diabetes', 'ذیابیطس'],
  ['Nephrology', 'گردوں کے امراض'],
  ['Urology', 'یورولوجی'],
  ['General Surgery', 'جنرل سرجری'],
  ['Oncology', 'کینسر'],
  ['Dentistry', 'دانتوں کے امراض'],
  ['Physiotherapy', 'فزیوتھراپی'],
  ['Psychology', 'نفسیات'],
  ['Nutrition', 'غذائیت'],
  ['Pharmacy', 'فارمیسی'],
  ['Nursing', 'نرسنگ'],
];

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

if (!process.env.DATABASE_URL) {
  for (const f of ['.env', '../../.env']) {
    try {
      process.loadEnvFile(f);
      break;
    } catch {
      /* file not found */
    }
  }
}

type DB = ReturnType<typeof drizzle<typeof schema>>;

async function main() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  const db = drizzle(pool, { schema });

  for (const [i, [name, nameUr]] of SPECIALTIES.entries()) {
    await db.insert(schema.specialties).values({ name, nameUr, slug: slug(name), sortOrder: i }).onConflictDoNothing();
  }
  console.log(`Specialties: ${SPECIALTIES.length}`);

  const [system] = await db
    .insert(schema.users)
    .values({ email: 'system@wishmd.internal', name: 'WishMD', handle: 'wishmd' })
    .onConflictDoUpdate({ target: schema.users.email, set: { name: 'WishMD' } })
    .returning();

  const specs = await db.select().from(schema.specialties);
  for (const sp of specs) {
    await db
      .insert(schema.groups)
      .values({
        slug: `${sp.slug}-pakistan`,
        name: `${sp.name} Pakistan`,
        description: `Cases, guidelines and career talk for verified ${sp.name.toLowerCase()} professionals in Pakistan.`,
        specialtyId: sp.id,
        type: 'HCP_ONLY',
        official: true,
        createdById: system.id,
      })
      .onConflictDoNothing();
  }
  const community = [
    ['healthy-pakistan', 'Healthy Pakistan', 'Everyday health, prevention and wellbeing. Open to everyone.'],
    ['medical-students-pakistan', 'Medical Students Pakistan', 'MBBS, BDS and nursing students: exams, electives and careers.'],
    ['careers-in-healthcare', 'Careers in Healthcare', 'Jobs, residencies, house jobs and career advice.'],
  ];
  for (const [s, name, description] of community) {
    await db
      .insert(schema.groups)
      .values({ slug: s, name, description, type: 'PUBLIC', official: true, createdById: system.id })
      .onConflictDoNothing();
  }
  console.log(`Groups: ${specs.length} specialty groups + ${community.length} community groups`);

  if (process.env.SEED_DEMO === 'true') await seedDemo(db, specs);
  await pool.end();
}

async function seedDemo(db: DB, specs: (typeof schema.specialties.$inferSelect)[]) {
  const bySlug = new Map(specs.map((s) => [s.slug, s]));
  const password = await hashPassword('Demo12345');
  const now = new Date();
  const people = [
    { handle: 'ayesha-khan', name: 'Dr. Ayesha Khan', headline: 'Consultant Dermatologist, Services Hospital', city: 'Lahore', spec: 'dermatology', profession: 'DOCTOR' as const },
    { handle: 'bilal-ahmed', name: 'Dr. Bilal Ahmed', headline: 'Interventional Cardiologist, NICVD', city: 'Karachi', spec: 'cardiology', profession: 'DOCTOR' as const },
    { handle: 'sana-malik', name: 'Dr. Sana Malik', headline: 'Paediatrician, PIMS Islamabad', city: 'Islamabad', spec: 'pediatrics', profession: 'DOCTOR' as const },
    { handle: 'hamza-tariq', name: 'Dr. Hamza Tariq', headline: 'Dermatology resident, Mayo Hospital', city: 'Lahore', spec: 'dermatology', profession: 'DOCTOR' as const },
    { handle: 'nadia-hussain', name: 'Nadia Hussain', headline: 'Charge Nurse, ICU', city: 'Lahore', spec: 'nursing', profession: 'NURSE' as const },
    { handle: 'ali-raza', name: 'Ali Raza', headline: 'Final-year MBBS, King Edward Medical University', city: 'Lahore', spec: null, profession: null },
    { handle: 'fatima-noor', name: 'Fatima Noor', headline: 'Health writer and mother of two', city: 'Karachi', spec: null, profession: null },
  ];
  const ids = new Map<string, string>();
  for (const [i, p] of people.entries()) {
    const role = p.profession === 'DOCTOR' ? 'DOCTOR' : p.profession ? 'HCP' : 'MEMBER';
    const [u] = await db
      .insert(schema.users)
      .values({
        email: `demo.${p.handle}@wishmd.test`,
        handle: p.handle,
        name: p.name,
        headline: p.headline,
        city: p.city,
        role,
        passwordHash: password,
        emailVerifiedAt: now,
        onboardedAt: now,
        about: p.profession ? `${p.headline}. Interested in teaching and evidence-based practice.` : null,
      })
      .onConflictDoUpdate({ target: schema.users.email, set: { role, passwordHash: password, onboardedAt: now } })
      .returning();
    ids.set(p.handle, u.id);
    if (p.profession && p.spec) {
      const sp = bySlug.get(p.spec)!;
      await db
        .insert(schema.professionalProfiles)
        .values({ userId: u.id, profession: p.profession, specialtyId: sp.id, council: p.profession === 'NURSE' ? 'PNMC' : 'PMDC', registrationNo: `DEMO-${1000 + i}`, verified: true, verifiedAt: now })
        .onConflictDoNothing();
      const g = await db.query.groups.findFirst({ where: and(eq(schema.groups.specialtyId, sp.id), eq(schema.groups.official, true)) });
      if (g) await db.insert(schema.groupMembers).values({ groupId: g.id, userId: u.id }).onConflictDoNothing();
    }
    await db.delete(schema.experiences).where(eq(schema.experiences.userId, u.id));
    await db.insert(schema.experiences).values({ userId: u.id, title: p.headline.split(',')[0], organization: p.headline.split(', ')[1] ?? 'WishMD', location: p.city, startDate: '2021-01', current: true });
  }
  const id = (h: string) => ids.get(h)!;

  const posts: { by: string; body: string; audience?: 'EVERYONE' | 'HCP' | 'SPECIALTY'; spec?: string; kind?: 'CASE'; caseData?: schema.CaseData }[] = [
    { by: 'ayesha-khan', body: 'Summer is here. Sunscreen SPF 30+, reapplied every 2 hours, is the single best thing you can do for your skin. #skincare #summer' },
    { by: 'bilal-ahmed', body: 'Updated ESC guidance on dual antiplatelet duration after PCI: a short summary thread for colleagues. #cardiology', audience: 'HCP', spec: 'cardiology' },
    { by: 'ayesha-khan', body: '28F with annular plaques on both shins for 6 months, no itch. Biopsy pending. Granuloma annulare vs necrobiosis lipoidica? Thoughts welcome.', audience: 'SPECIALTY', spec: 'dermatology', kind: 'CASE', caseData: { ageBand: '18-29', sex: 'FEMALE', history: 'No diabetes. HbA1c 5.4.', findings: 'Annular plaques, raised border, both shins.', question: 'Which would you favour while the biopsy is pending?' } },
    { by: 'sana-malik', body: 'Parents: a fever in a baby under 3 months always needs a doctor the same day. Please share. #parenting #fever' },
    { by: 'nadia-hussain', body: 'Nurses of Pakistan: what is your ICU nurse-to-patient ratio at night? Ours is 1:3 and it is not enough.', audience: 'HCP' },
    { by: 'ali-raza', body: 'Anyone else preparing for the NLE? Sharing my study plan for the next 8 weeks. #nle #medstudents' },
    { by: 'fatima-noor', body: 'Grateful to the paediatric team at PIMS for the care my son received last week. Thank you, doctors and nurses.' },
  ];
  for (const p of posts) {
    await db.insert(schema.posts).values({
      authorId: id(p.by),
      body: p.body,
      tags: extractTags(p.body),
      audience: p.audience ?? 'EVERYONE',
      specialtyId: p.spec ? bySlug.get(p.spec)!.id : null,
      kind: p.kind ?? 'POST',
      caseData: p.caseData ?? null,
    });
  }
  const pairs: [string, string][] = [
    ['ayesha-khan', 'hamza-tariq'],
    ['ayesha-khan', 'bilal-ahmed'],
    ['sana-malik', 'fatima-noor'],
    ['nadia-hussain', 'ayesha-khan'],
  ];
  for (const [a, b] of pairs) {
    await db.insert(schema.connections).values({ requesterId: id(a), addresseeId: id(b), status: 'ACCEPTED', respondedAt: now }).onConflictDoNothing();
  }
  console.log(`Demo: ${people.length} members (password Demo12345), ${posts.length} posts`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
