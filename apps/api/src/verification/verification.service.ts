import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { and, asc, desc, eq, inArray, ne } from 'drizzle-orm';
import { Db, InjectDb } from '../db/db.module';
import {
  groupMembers,
  groups,
  professionalProfiles,
  files,
  specialties,
  users,
  verificationDocuments,
  verificationRequests,
} from '../db/schema';
import { AuditService, NotificationsService } from '../platform/notifications.service';

type Profession = (typeof professionalProfiles.$inferSelect)['profession'];
type DocKind = (typeof verificationDocuments.$inferSelect)['kind'];

export const COUNCILS = [
    { code: 'PMDC', name: 'Pakistan Medical & Dental Council' },
    { code: 'PNMC', name: 'Pakistan Nursing & Midwifery Council' },
    { code: 'PCP', name: 'Pharmacy Council of Pakistan' },
    { code: 'AHPC', name: 'Allied Health Professionals Council' },
    { code: 'COLLEGE', name: 'Medical or dental college (students)' },
    { code: 'OTHER', name: 'Other registration body' },
];

export interface SubmitVerification {
  profession: Profession;
  council: string;
  registrationNo: string;
  specialtyId?: string;
  fullName: string;
  documents: { kind: DocKind; fileId: string }[];
}

@Injectable()
export class VerificationService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  async submit(userId: string, dto: SubmitVerification) {
    const user = await this.db.query.users.findFirst({ where: eq(users.id, userId) });
    if (!user) throw new NotFoundException();
    if (user.role !== 'MEMBER' && user.role !== 'STUDENT') {
      throw new BadRequestException('You are already verified');
    }
    const open = await this.db.query.verificationRequests.findFirst({
      where: and(eq(verificationRequests.userId, userId), eq(verificationRequests.status, 'PENDING')),
    });
    if (open) throw new ConflictException('Your previous request is still under review');

    const kinds = new Set(dto.documents.map((d) => d.kind));
    const needs: DocKind[] =
      dto.profession === 'STUDENT' ? ['STUDENT_ID', 'CNIC_FRONT', 'SELFIE'] : ['LICENSE', 'CNIC_FRONT', 'SELFIE'];
    const missing = needs.filter((k) => !kinds.has(k));
    if (missing.length) throw new BadRequestException(`Missing documents: ${missing.join(', ')}`);

    const fileIds = dto.documents.map((d) => d.fileId);
    const owned = await this.db
      .select({ id: files.id })
      .from(files)
      .where(and(inArray(files.id, fileIds), eq(files.ownerId, userId), eq(files.purpose, 'VERIFICATION')));
    if (owned.length !== new Set(fileIds).size) throw new BadRequestException('Invalid document upload');

    if (dto.specialtyId) {
      const sp = await this.db.query.specialties.findFirst({ where: eq(specialties.id, dto.specialtyId) });
      if (!sp) throw new BadRequestException('Unknown specialty');
    }

    const regNo = dto.registrationNo.trim().toUpperCase();
    const duplicate = await this.db.query.professionalProfiles.findFirst({
      where: and(
        eq(professionalProfiles.council, dto.council),
        eq(professionalProfiles.registrationNo, regNo),
        ne(professionalProfiles.userId, userId),
      ),
    });
    if (duplicate) {
      throw new ConflictException('This registration number is already linked to another account');
    }

    const request = await this.db.transaction(async (tx) => {
      const [req] = await tx
        .insert(verificationRequests)
        .values({
          userId,
          profession: dto.profession,
          council: dto.council,
          registrationNo: regNo,
          specialtyId: dto.specialtyId,
          fullName: dto.fullName.trim(),
        })
        .returning();
      await tx
        .insert(verificationDocuments)
        .values(dto.documents.map((d) => ({ requestId: req.id, kind: d.kind, fileId: d.fileId })));
      return req;
    });

    await this.audit.log(userId, 'verification.submit', 'verification', request.id);
    const reviewers = await this.db
      .select({ id: users.id })
      .from(users)
      .where(inArray(users.staffRole, ['ADMIN', 'VERIFIER']));
    await this.notifications.notify(
      reviewers.map((r) => r.id),
      {
        type: 'verification.new',
        title: 'New verification request',
        body: `${request.fullName} · ${request.council}`,
        link: `/admin/verifications/${request.id}`,
      },
    );
    return request;
  }

  mine(userId: string) {
    return this.db.query.verificationRequests.findFirst({
      where: eq(verificationRequests.userId, userId),
      orderBy: desc(verificationRequests.createdAt),
      with: { documents: { with: { file: { columns: { id: true, name: true, mime: true } } } }, specialty: true },
    });
  }

  // ---------- staff ----------
  queue(status: (typeof verificationRequests.$inferSelect)['status'] = 'PENDING') {
    return this.db.query.verificationRequests.findMany({
      where: eq(verificationRequests.status, status),
      orderBy: status === 'PENDING' ? asc(verificationRequests.createdAt) : desc(verificationRequests.createdAt),
      with: {
        user: { columns: { id: true, email: true, name: true, city: true, createdAt: true } },
        specialty: true,
      },
      limit: 100,
    });
  }

  async detail(id: string) {
    const req = await this.db.query.verificationRequests.findFirst({
      where: eq(verificationRequests.id, id),
      with: {
        user: { columns: { id: true, email: true, name: true, city: true, phone: true, createdAt: true } },
        specialty: true,
        documents: { with: { file: { columns: { id: true, name: true, mime: true, size: true } } } },
      },
    });
    if (!req) throw new NotFoundException();
    const history = await this.db.query.verificationRequests.findMany({
      where: and(eq(verificationRequests.userId, req.userId), ne(verificationRequests.id, id)),
      columns: { id: true, status: true, reviewNote: true, createdAt: true },
      orderBy: desc(verificationRequests.createdAt),
    });
    return { ...req, history };
  }

  async decide(
    reviewerId: string,
    id: string,
    decision: 'APPROVED' | 'REJECTED' | 'NEEDS_INFO',
    note?: string,
  ) {
    const req = await this.db.query.verificationRequests.findFirst({
      where: eq(verificationRequests.id, id),
    });
    if (!req) throw new NotFoundException();
    if (req.status !== 'PENDING') throw new BadRequestException('Already decided');
    if (decision !== 'APPROVED' && !note?.trim()) {
      throw new BadRequestException('Add a note so the applicant knows what to fix');
    }

    await this.db.transaction(async (tx) => {
      await tx
        .update(verificationRequests)
        .set({ status: decision, reviewerId, reviewNote: note ?? null, reviewedAt: new Date() })
        .where(eq(verificationRequests.id, id));

      if (decision !== 'APPROVED') return;

      const role =
        req.profession === 'DOCTOR' || req.profession === 'DENTIST'
          ? 'DOCTOR'
          : req.profession === 'STUDENT'
            ? 'STUDENT'
            : 'HCP';
      const user = await tx.query.users.findFirst({ where: eq(users.id, req.userId) });
      await tx
        .update(users)
        .set({ role, name: user?.name || req.fullName })
        .where(eq(users.id, req.userId));

      const existing = await tx.query.professionalProfiles.findFirst({
        where: eq(professionalProfiles.userId, req.userId),
      });
      const base = {
        profession: req.profession,
        council: req.council,
        registrationNo: req.registrationNo,
        specialtyId: req.specialtyId,
        verified: true,
        verifiedAt: new Date(),
      };
      if (existing) {
        await tx.update(professionalProfiles).set(base).where(eq(professionalProfiles.userId, req.userId));
      } else {
        await tx.insert(professionalProfiles).values({ userId: req.userId, ...base });
      }
      // join the official group of their specialty
      if (req.specialtyId && role !== 'STUDENT') {
        const official = await tx.query.groups.findFirst({
          where: and(eq(groups.specialtyId, req.specialtyId), eq(groups.official, true)),
        });
        if (official) {
          await tx.insert(groupMembers).values({ groupId: official.id, userId: req.userId }).onConflictDoNothing();
        }
      }
    });

    await this.audit.log(reviewerId, `verification.${decision.toLowerCase()}`, 'verification', id, {
      note,
    });
    const messages = {
      APPROVED: {
        title: 'You are verified on WishMD',
        body: 'Your badge is live. Try the specialty and HCP-only feed filters.',
        link: '/feed',
      },
      REJECTED: { title: 'Verification not approved', body: note, link: '/verify' },
      NEEDS_INFO: { title: 'We need more information', body: note, link: '/verify' },
    } as const;
    await this.notifications.notify(req.userId, { type: `verification.${decision}`, ...messages[decision] });
    return { ok: true };
  }
}
