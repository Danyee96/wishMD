/** Populate a local WishMD workspace with fictional people and activity. */
import { ConfigService } from '@nestjs/config';
import { and, eq, exists, isNull, or, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/node-postgres';
import path from 'node:path';
import { Pool } from 'pg';
import { extractTags } from '../common/util';
import { StorageService } from '../platform/storage.service';
import * as s from './schema';

const doctors = [
  ['ayesha-khan', 'Dr. Ayesha Khan', 'Dermatology', 'Lahore', 'Patient-friendly explanations and chronic skin care'],
  ['bilal-ahmed', 'Dr. Bilal Ahmed', 'Cardiology', 'Karachi', 'Cardiac rehabilitation and referral coordination'],
  ['sana-malik', 'Dr. Sana Malik', 'Pediatrics', 'Islamabad', 'Family-centred clinic visits and school health'],
  ['hamza-tariq', 'Dr. Hamza Tariq', 'Dermatology', 'Lahore', 'Resident teaching and clinical photography workflows'],
  ['dr-dani-ahmed', 'Dr. Dani Ahmed', 'General Physician', 'Lahore', 'Primary care, patient education and interdisciplinary referrals'],
  ['mariam-qureshi', 'Dr. Mariam Qureshi', 'Family Medicine', 'Multan', 'Continuity of care for families and community outreach'],
  ['omer-farooqi', 'Dr. Omer Farooqi', 'Internal Medicine', 'Karachi', 'Complex care coordination and discharge communication'],
  ['hiba-naeem', 'Dr. Hiba Naeem', 'Gynecology & Obstetrics', 'Faisalabad', 'Respectful maternity care and accessible appointment information'],
  ['saba-javed', 'Dr. Saba Javed', 'Psychiatry', 'Islamabad', 'Community mental health and collaborative referrals'],
  ['rayyan-mir', 'Dr. Rayyan Mir', 'Orthopedics', 'Rawalpindi', 'Rehabilitation planning and patient handovers'],
  ['leena-shah', 'Dr. Leena Shah', 'Pediatrics', 'Peshawar', 'Communication with caregivers and continuity after discharge'],
  ['faraz-siddiqui', 'Dr. Faraz Siddiqui', 'Pulmonology', 'Karachi', 'Clinic workflows for long-term respiratory care'],
  ['amna-rehman', 'Dr. Amna Rehman', 'Nutrition', 'Lahore', 'Culturally relevant patient resources and public education'],
] as const;

const members = [
  ['nadia-hussain', 'Nadia Hussain', 'Lahore', 'Charge nurse interested in safer handovers'],
  ['dani-ahmed-patient', 'Dani Ahmed', 'Lahore', 'Member interested in health literacy and community resources'],
  ['fatima-noor', 'Fatima Noor', 'Karachi', 'Health writer and community discussion host'],
  ['ali-raza', 'Ali Raza', 'Lahore', 'Final-year medical student exploring clinical placements'],
  ['maham-zafar', 'Maham Zafar', 'Multan', 'Caregiver and community resource volunteer'],
  ['asad-khan', 'Asad Khan', 'Rawalpindi', 'Public health graduate and patient experience researcher'],
  ['noor-sheikh', 'Noor Sheikh', 'Lahore', 'Medical student interested in clinical skills and mentoring'],
  ['sadia-waseem', 'Sadia Waseem', 'Faisalabad', 'Community health workshop organiser'],
  ['usman-baig', 'Usman Baig', 'Karachi', 'Health information designer and caregiver'],
] as const;

const communities = [
  ['clinic-workflow-exchange', 'Clinic Workflow Exchange', 'Practical discussions about clinic intake, handovers and follow-up communication.', 'HCP_ONLY', 4],
  ['patient-questions-club', 'Patient Questions Club', 'A place to share appointment preparation tips and ask how healthcare services work.', 'PUBLIC', 15],
  ['healthcare-mentorship-circle', 'Healthcare Mentorship Circle', 'Mentoring, placements and early-career conversations.', 'PUBLIC', 3],
  ['caregiver-support-network', 'Caregiver Support Network', 'Share organisational tips and community resources for caregivers.', 'PUBLIC', 16],
  ['journal-club-roundtable', 'Journal Club Roundtable', 'Discuss how to read research, present evidence and run a journal club.', 'HCP_ONLY', 1],
] as const;

const discussion = [
  [4, 'clinic-workflow-exchange', 'We shortened our visit summary to three boxes: what we discussed, what happens next, and who to call. What do you include in yours? #clinicworkflow', 'We put the follow-up contact next to the date. It saves families from hunting through the rest of the sheet.'],
  [14, 'patient-questions-club', 'I started carrying a short list of questions to appointments. How do you choose which ones to ask first when there is limited time? #healthliteracy', 'I put the main reason for the visit first, then anything that affects what happens after the appointment.'],
  [0, 'dermatology-pakistan', 'What is your process for recording consent when patient photographs are needed for follow-up? I am comparing how different clinics document it. #dermatology', 'We keep the consent discussion in the same record as the photograph and confirm who can access it.'],
  [1, 'journal-club-roundtable', 'Next journal club, I’m trying a format with one figure, a short methods recap, and a discussion of who was left out of the study. What other prompts have worked for you? #journalclub', 'Asking what would change the decision helps our group move from summarising the paper to discussing it.'],
  [2, 'pediatrics-pakistan', 'What has made written follow-up instructions easier for caregivers to share with the rest of the family? I’m collecting examples for our team. #pediatrics', 'A short checklist with a named contact is easier to pass along than a full set of visit notes.'],
  [3, 'healthcare-mentorship-circle', 'For new residents, I’m planning a drop-in mentoring hour about getting useful feedback on rounds. Which questions would you want to bring? #mentorship', 'I would like to hear how to ask for feedback on a specific skill when everyone is busy.'],
  [5, 'healthy-pakistan', 'Our team is testing appointment instructions in plain Urdu and English. We’re asking people to try finding the arrival time and what documents to bring. #healthliteracy', 'Including a phone number with the clinic hours would help people confirm before travelling.'],
  [6, 'internal-medicine-pakistan', 'We’re trialling a named point of contact at discharge. How do your teams hand over questions that come in before the first follow-up? #handover', 'Our team keeps an inbox for the first week and assigns one person to check it each morning.'],
  [7, 'gynecology-and-obstetrics-pakistan', 'We made a separate area for families to write down questions before antenatal visits. Caregivers told us it helped them remember what they wanted to ask. #caregivers', 'We’ve had similar feedback about leaving space for questions before the visit.'],
  [8, 'psychiatry-pakistan', 'When a referral crosses services, who checks that the patient knows how to get to the next appointment? I’m interested in how teams divide up that work. #carecoordination', 'We include that step in the handoff checklist and name the team responsible for confirmation.'],
  [9, 'orthopedics-pakistan', 'Our rehabilitation handover now includes the patient’s own goal for the next visit. It changed the first conversation with the receiving team. #rehabilitation', 'I like that it gives the receiving team a starting point in the patient’s own words.'],
  [10, 'caregiver-support-network', 'At a parent listening session, families asked for a one-page calendar with follow-up dates. What format is easiest to share at home? #caregivers', 'A phone photo of a single page is easiest for our family. A date and time on each line helps.'],
  [11, 'pulmonology-pakistan', 'We moved the contact information for follow-up questions to the top of our clinic handout. Has anyone tried translating just the action steps first? #clinicworkflow', 'We asked a separate reader to test the steps instead of asking the translation team to mark its own work.'],
  [12, 'healthy-pakistan', 'When we make public resources, we ask community readers to point out unfamiliar wording. The biggest win has been replacing clinical terms in headings. #healtheducation', 'Also test the title by asking what someone expects to find before they read the first paragraph.'],
  [13, 'careers-in-healthcare', 'A tip for a first ward placement: find out who will answer questions and where your handover notes belong before your first shift starts. #healthcarecareers', 'This would have helped on my first rotation. Knowing how to contact the team made a huge difference.'],
  [15, 'patient-questions-club', 'I’m putting together a checklist for booking a first appointment. So far it includes fees, the clinic location, and what records to bring. What would you add?', 'Ask whether someone can accompany you and how to reschedule if travel plans change.'],
  [16, 'medical-students-pakistan', 'Does anyone have a simple format for reflecting on a rotation without including any patient details? I’m building a weekly habit. #medstudents', 'I write one thing I understood better, one question, and one action for the next week.'],
] as const;

const articleCopy = [
  [4, 'preparing-for-a-first-appointment', 'Preparing for a first appointment', 'A few things to organise before you leave home.', 'Confirm the clinic location, time and fee. Write down the main reason for the visit and two questions you want answered. Ask the clinic which records to bring. Before leaving, write down who to contact and when to follow up.'],
  [2, 'keeping-track-of-family-appointments', 'Keeping track of family appointments', 'An approach to sharing visit details across a household.', 'Pick one calendar or notebook that everyone who helps can use. Record the original appointment, where to go and any follow-up dates. Share only the information each person needs and keep private notes somewhere separate.'],
  [12, 'plain-language-health-information', 'Making health information easier to read', 'How to test whether a handout answers the reader’s questions.', 'Start with the task the reader needs to do. Put dates, phone numbers and actions where they are easy to find. Ask a reader to explain what they would do next. Their answer will show where you need to clarify the wording.'],
  [5, 'questions-to-ask-before-an-online-appointment', 'Questions to ask before an online appointment', 'Make the practical arrangements before your visit starts.', 'Ask which tool you will use and whether you need to upload records. Confirm the fee and who to contact if the call drops. Choose a private place where you can speak comfortably and keep your questions nearby.'],
] as const;

const hoursAgo = (hours: number) => new Date(Date.now() - hours * 60 * 60 * 1000);
const id = (...parts: (string | number)[]) => ['community', ...parts].join('-');
const mediaDir = path.resolve(__dirname, '../../../demo-media');

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  if (process.env.NODE_ENV === 'production' || process.env.S3_ENDPOINT || !databaseUrl ||
    !['localhost', '127.0.0.1', '[::1]'].includes(new URL(databaseUrl).hostname)) {
    throw new Error('Run this seed with a local DATABASE_URL, local uploads, and a non-production NODE_ENV.');
  }
  const storage = new StorageService(new ConfigService());
  const pool = new Pool({ connectionString: databaseUrl });
  const db = drizzle(pool, { schema: s });

  try {
    const info = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(617540863)`);
      const specialties = await tx.select().from(s.specialties);
      const existingPeople = await tx.select().from(s.users);
      const existingByHandle = new Map(existingPeople.map((person) => [person.handle, person]));
      const doctorProfiles = await tx.select().from(s.professionalProfiles);
      const profilesByUser = new Map(doctorProfiles.map((profile) => [profile.userId, profile]));
      const people = [
        ...doctors.map(([handle, name, specialty, city, interest]) => ({
          handle, name, specialty, city, interest, role: 'DOCTOR' as const,
          email: handle === 'dr-dani-ahmed'
            ? process.env.COMMUNITY_DOCTOR_EMAIL?.trim().toLowerCase() || `demo.${handle}@wishmd.test`
            : `demo.${handle}@wishmd.test`,
        })),
        ...members.map(([handle, name, city, interest]) => ({
          handle, name, city, interest, specialty: null, role: 'MEMBER' as const,
          email: handle === 'dani-ahmed-patient'
            ? process.env.COMMUNITY_MEMBER_EMAIL?.trim().toLowerCase() || `demo.${handle}@wishmd.test`
            : `demo.${handle}@wishmd.test`,
        })),
      ];

      for (const [index, person] of people.entries()) {
        const existing = existingByHandle.get(person.handle);
        if (existing && existing.email !== person.email) throw new Error(`Handle already used: ${person.handle}`);
        const isPersonalAccount = !person.email.endsWith('@wishmd.test');
        const current = existing ?? existingPeople.find((row) => row.email === person.email);
        if (isPersonalAccount && (!current || current.status !== 'ACTIVE' || current.role !== person.role)) {
          throw new Error(`Expected the active local account ${person.email} to exist with its assigned role.`);
        }
        const [user] = current ? [current] : await tx.insert(s.users).values({
          id: id('person', person.handle), email: person.email, handle: person.handle,
          name: person.name, role: person.role, emailVerifiedAt: hoursAgo(720), onboardedAt: hoursAgo(720),
        }).returning();
        const specialtyId = specialties.find(({ name }) => name === person.specialty)?.id;
        if (person.specialty && !specialtyId) throw new Error(`Missing specialty: ${person.specialty}`);
        if (person.specialty && !profilesByUser.has(user.id)) {
          await tx.insert(s.professionalProfiles).values({
            userId: user.id, profession: 'DOCTOR', specialtyId, council: 'PMDC',
            registrationNo: `LOCAL-COMMUNITY-${index + 1}`, verified: true, verifiedAt: hoursAgo(360),
          });
        }

        async function addImage(purpose: 'AVATAR' | 'COVER', number: number) {
          const name = `${purpose === 'AVATAR' ? 'portrait' : 'cover'}-${String(number).padStart(2, '0')}.webp`;
          const fileId = id(person.handle, purpose.toLowerCase());
          const key = `community/${person.handle}/${name}`;
          const size = await storage.putFile(key, path.join(mediaDir, name), 'image/webp');
          await tx.insert(s.files).values({
            id: fileId, ownerId: user.id, name, key, mime: 'image/webp', size, purpose,
          }).onConflictDoNothing();
          return fileId;
        }

        const headline = person.specialty ? `${person.specialty} · ${person.city}` : person.interest;
        await tx.update(s.users).set({
          headline: user.headline ?? headline,
          about: user.about ?? (person.specialty
            ? `Based in ${person.city}. My interests include ${person.interest.toLowerCase()}. I use WishMD to exchange ideas with colleagues and help make healthcare information clearer.`
            : `Based in ${person.city}. ${person.interest}. I’m here to learn from the community and share resources.`),
          city: user.city ?? person.city,
          avatarFileId: user.avatarFileId ?? (index < 16 ? await addImage('AVATAR', index + 1) : null),
          coverFileId: user.coverFileId ?? (index < 16 ? await addImage('COVER', (index % 6) + 1) : null),
        }).where(eq(s.users.id, user.id));
        if (person.specialty) {
          const experience = await tx.query.experiences.findFirst({ where: eq(s.experiences.userId, user.id) });
          if (!experience) await tx.insert(s.experiences).values({
            id: id(person.handle, 'experience'), userId: user.id,
            title: person.specialty, organization: `${person.city} Community Health Centre`,
            location: person.city, startDate: '2021-08', current: true, description: person.interest,
          }).onConflictDoNothing();
          await tx.insert(s.educations).values({
            id: id(person.handle, 'education'), userId: user.id, school: 'Crescent Medical College',
            degree: 'MBBS', field: 'Medicine', startYear: 2011 + (index % 5), endYear: 2016 + (index % 5),
          }).onConflictDoNothing();
        }
        existingByHandle.set(person.handle, user);
      }

      const personId = (index: number) => existingByHandle.get(people[index].handle)!.id;
      const blocked = await tx.select().from(s.blocks);
      const pairKey = (a: string, b: string) => [a, b].sort().join(':');
      const blockedPairs = new Set(blocked.map((row) => pairKey(row.blockerId, row.blockedId)));
      const existingConnections = await tx.select().from(s.connections);
      const connectionsByPair = new Map(existingConnections.map((row) => [pairKey(row.requesterId, row.addresseeId), row.status]));

      async function connect(left: number, right: number, status: 'ACCEPTED' | 'PENDING' = 'ACCEPTED') {
        const requesterId = personId(left);
        const addresseeId = personId(right);
        const key = pairKey(requesterId, addresseeId);
        if (requesterId === addresseeId || blockedPairs.has(key) || connectionsByPair.has(key)) return;
        await tx.insert(s.connections).values({
          requesterId, addresseeId, status, createdAt: hoursAgo(96),
          respondedAt: status === 'ACCEPTED' ? hoursAgo(94) : null,
        }).onConflictDoNothing();
        connectionsByPair.set(key, status);
      }

      for (const [a, b] of [[4, 14], [4, 0], [4, 5], [4, 6], [4, 13], [14, 2], [14, 15], [14, 17], [14, 18]]) {
        await connect(a, b);
      }
      for (const [a, b] of [[7, 4], [20, 14], [14, 21], [4, 11]]) await connect(a, b, 'PENDING');
      for (const [index] of people.entries()) {
        if (index === 4 || index === 14) continue;
        await connect(index, (index + 2) % people.length);
        await connect(index, (index + 5) % people.length);
      }

      const followRows = people.flatMap((_, index) => {
        const targets = new Set([(index + 1) % people.length, (index + 4) % people.length, (index * 3 + 7) % people.length]);
        if ([0, 2, 5, 6, 9, 13, 14, 18].includes(index)) targets.add(4);
        if ([4, 2, 5, 15, 17, 18, 20].includes(index)) targets.add(14);
        return [...targets].filter((target) => target !== index && !blockedPairs.has(pairKey(personId(index), personId(target))))
          .map((target) => ({ followerId: personId(index), followingId: personId(target), createdAt: hoursAgo(84) }));
      });
      await tx.insert(s.follows).values(followRows).onConflictDoNothing();

      for (const [slug, name, description, type, owner] of communities) {
        await tx.insert(s.groups).values({ id: id('group', slug), slug, name, description, type, createdById: personId(owner) }).onConflictDoNothing();
      }
      const groups = await tx.select().from(s.groups)
        .where(or(eq(s.groups.official, true), sql`${s.groups.id} like 'community-group-%'`))
        .orderBy(s.groups.slug);
      const groupsBySlug = new Map(groups.map((group) => [group.slug, group]));
      for (const [position, group] of groups.entries()) {
        const roster = new Set<number>();
        const eligible = group.type === 'HCP_ONLY' ? 14 : people.length;
        for (let i = 0; i < 6; i++) roster.add((position + i * 3) % eligible);
        const sameSpecialty = specialties.find((specialty) => specialty.id === group.specialtyId)?.name;
        doctors.forEach((doctor, index) => { if (doctor[2] === sameSpecialty) roster.add(index); });
        if (group.type === 'PUBLIC') roster.add(14);
        if (group.slug === 'clinic-workflow-exchange' || sameSpecialty === 'General Physician') roster.add(4);
        const owner = communities.find((entry) => entry[0] === group.slug)?.[4];
        if (owner !== undefined) roster.add(owner);
        discussion.forEach(([author, slug]) => { if (slug === group.slug) roster.add(author); });
        await tx.insert(s.groupMembers).values([...roster].map((index) => ({
          groupId: group.id, userId: personId(index), role: index === owner ? 'ADMIN' as const : 'MEMBER' as const,
        }))).onConflictDoNothing();
      }

      for (const [index, [author, slug, body, reply]] of discussion.entries()) {
        const group = groupsBySlug.get(slug);
        if (!group) throw new Error(`Missing group: ${slug}`);
        const postId = id('post', index);
        await tx.insert(s.posts).values({
          id: postId, authorId: personId(author), groupId: group.id, specialtyId: group.specialtyId,
          audience: group.type === 'HCP_ONLY' ? 'HCP' : 'EVERYONE', body, tags: extractTags(body), createdAt: hoursAgo(6 + index * 3),
        }).onConflictDoNothing();
        const roster = await tx.select().from(s.groupMembers).where(eq(s.groupMembers.groupId, group.id));
        const readers = roster.map((member) => member.userId).filter((member) =>
          member !== personId(author) && !blockedPairs.has(pairKey(member, personId(author))),
        );
        const especiallyRelevant = [personId(4), personId(14)].find((member) => readers.includes(member));
        const commenter = especiallyRelevant ?? readers[index % readers.length];
        if (commenter) await tx.insert(s.comments).values({
          id: id('reply', index), postId, authorId: commenter, body: reply, createdAt: hoursAgo(5 + index * 3),
        }).onConflictDoNothing();
        if (readers.length) await tx.insert(s.reactions).values(readers.slice(0, 4).map((userId, position) => ({
          userId, postId, type: position % 2 ? 'INSIGHTFUL' as const : 'LIKE' as const,
          createdAt: hoursAgo(4 + index * 3),
        }))).onConflictDoNothing();
      }

      for (const group of groups) {
        if (discussion.some((entry) => entry[1] === group.slug)) continue;
        const existing = await tx.query.posts.findFirst({ where: and(eq(s.posts.groupId, group.id), isNull(s.posts.deletedAt)) });
        if (existing) continue;
        const member = await tx.query.groupMembers.findFirst({ where: eq(s.groupMembers.groupId, group.id) });
        if (!member) continue;
        await tx.insert(s.posts).values({
          id: id('group-post', group.slug), authorId: member.userId, groupId: group.id,
          audience: group.type === 'HCP_ONLY' ? 'HCP' : 'EVERYONE', specialtyId: group.specialtyId,
          body: group.specialtyId
            ? `For colleagues in ${group.name}: what resource would you give someone starting their first rotation in this area? Share one you’ve used and what made it useful.`
            : `What would you like to discuss in ${group.name} this month? Share a topic or a resource you’ve found helpful.`,
          createdAt: hoursAgo(42),
        }).onConflictDoNothing();
      }

      await tx.insert(s.posts).values([
        {
          id: id('case', 'handover'), authorId: personId(4), kind: 'CASE', audience: 'HCP',
          body: 'A fictional case for discussing handovers between primary care and outpatient teams. #carecoordination',
          caseData: {
            ageBand: '50-59',
            history: 'A patient attending two outpatient services received separate follow-up instructions.',
            findings: 'The appointment dates and who to contact were listed in separate documents.',
            question: 'How would you consolidate follow-up instructions across the two teams?',
          },
          createdAt: hoursAgo(18),
        },
        {
          id: id('case', 'caregiver'), authorId: personId(2), kind: 'CASE', audience: 'HCP',
          body: 'A fictional communication case for the paediatric team’s teaching discussion. #pediatrics',
          caseData: {
            history: 'Two caregivers alternate attending clinic and have difficulty keeping track of visit notes.',
            findings: 'Both caregivers prefer a short written summary with the next date and clinic contact.',
            question: 'What approach would you use to check that follow-up instructions are understood?',
          },
          createdAt: hoursAgo(29),
        },
        {
          id: id('public', 'appointments'), authorId: personId(14),
          body: 'I’m trying a simple appointment notebook with three sections: questions, dates, and follow-up contacts. I’d love to hear what has worked for other people. #healthliteracy',
          tags: ['healthliteracy'], createdAt: hoursAgo(24),
        },
        {
          id: id('public', 'workshop'), authorId: personId(20),
          body: 'At this month’s community workshop, we’re collecting examples of clear appointment reminder messages. Which details do you look for first? #communityhealth',
          tags: ['communityhealth'], createdAt: hoursAgo(33),
        },
      ]).onConflictDoNothing();

      for (const [author, slug, title, summary, body] of articleCopy) {
        await tx.insert(s.articles).values({
          id: id('article', slug), authorId: personId(author), slug, title, summary, body,
          status: 'PUBLISHED', publishedAt: hoursAgo(72),
        }).onConflictDoNothing();
      }

      await tx.insert(s.savedPosts).values([
        { userId: personId(4), postId: id('post', 3) }, { userId: personId(4), postId: id('post', 7) },
        { userId: personId(14), postId: id('post', 6) }, { userId: personId(14), postId: id('post', 15) },
      ]).onConflictDoNothing();

      const chats = [
        [4, 14, 'I shared a question in the Patient Questions Club about preparing for appointments.', 'I saw it. The suggestions on keeping the main question at the top were useful.', 'I’ll update the checklist and share it with the group.'],
        [0, 4, 'Would you be interested in comparing follow-up sheet layouts at the workflow group this week?', 'Yes. I can bring the three-box version and walk through how we introduce it.', 'Perfect. Let’s use blank examples so the group can focus on the layout.'],
        [15, 14, 'Thanks for sharing your checklist idea. Did anyone mention how they keep track of visits for two people?', 'A shared calendar came up a few times. I’m going to try it with separate reminders.', 'That would make a good follow-up in the group.'],
        [13, 4, 'I’m collecting a few examples of useful first-day handover notes for students.', 'I can share a blank version of ours at the mentoring session.', 'Thanks. A version with space for the point of contact would be especially helpful.'],
        [2, 14, 'The public article on family appointments is up now. Thanks for suggesting a shared calendar.', 'I’ve saved the idea for our family. The reminder about keeping private notes separate was helpful.', 'Glad it helped. Feel free to add your experience in the caregiver group.'],
      ] as const;
      for (const [index, [left, right, opening, reply, closing]] of chats.entries()) {
        const a = personId(left);
        const b = personId(right);
        const conversationId = id('chat', index);
        if (connectionsByPair.get(pairKey(a, b)) !== 'ACCEPTED' || blockedPairs.has(pairKey(a, b))) continue;
        const current = await tx.query.conversations.findFirst({
          where: and(
            exists(tx.select({ one: sql`1` }).from(s.conversationMembers).where(and(eq(s.conversationMembers.conversationId, s.conversations.id), eq(s.conversationMembers.userId, a)))),
            exists(tx.select({ one: sql`1` }).from(s.conversationMembers).where(and(eq(s.conversationMembers.conversationId, s.conversations.id), eq(s.conversationMembers.userId, b)))),
          ),
        });
        if (current) continue;
        await tx.insert(s.conversations).values({
          id: conversationId, createdById: a, createdAt: hoursAgo(16 + index), lastMessageAt: hoursAgo(2 + index),
        });
        await tx.insert(s.conversationMembers).values([
          { conversationId, userId: a, lastReadAt: hoursAgo(2 + index) },
          { conversationId, userId: b, lastReadAt: hoursAgo(6 + index) },
        ]);
        await tx.insert(s.messages).values([opening, reply, closing].map((body, messageIndex) => ({
          id: id('message', index, messageIndex), conversationId, senderId: messageIndex === 1 ? b : a,
          body, createdAt: hoursAgo([16, 6, 2][messageIndex] + index),
        })));
      }

      for (const [recipient, actor, postIndex] of [[4, 13, 0], [14, 15, 1]]) {
        const userId = personId(recipient);
        const body = `${people[actor].name} is following you on WishMD.`;
        await tx.insert(s.notifications).values([
          { id: id('alert', recipient, 'follow'), userId, type: 'follow.new', title: 'New follower',
            body, link: `/in/${people[actor].handle}`, createdAt: hoursAgo(8) },
          { id: id('alert', recipient, 'discussion'), userId, type: 'post.comment', title: 'New activity on your discussion',
            link: `/p/${id('post', postIndex)}`, createdAt: hoursAgo(3) },
        ]).onConflictDoNothing();
      }
      return { doctors: doctors.length, members: members.length, groups: groups.length, followLinks: followRows.length };
    });
    console.log('Local WishMD community seeded', info);
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
