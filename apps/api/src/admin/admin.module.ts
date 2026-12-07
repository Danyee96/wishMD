import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { IsIn, IsInt, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { and, count, desc, eq, gte, ilike, or, sql } from 'drizzle-orm';
import { AuthUser, CurrentUser, Staff } from '../common/auth.decorators';
import { slugify } from '../common/util';
import { Db, InjectDb } from '../db/db.module';
import {
  articles,
  auditLogs,
  comments,
  groups,
  messages,
  posts,
  professionalProfiles,
  reports,
  specialties,
  users,
  verificationRequests,
} from '../db/schema';
import { AuditService, NotificationsService } from '../platform/notifications.service';
import { VerificationModule } from '../verification/verification.module';
import { VerificationService } from '../verification/verification.service';

@Injectable()
export class AdminService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async stats() {
    const weekAgo = new Date(Date.now() - 7 * 24 * 3600 * 1000);
    const one = async (q: Promise<{ n: number }[]>) => (await q)[0]?.n ?? 0;
    const dayAgo = new Date(Date.now() - 24 * 3600 * 1000);
    const [usersTotal, usersWeek, professionals, pendingVerifications, openReports, postsTotal, groupsTotal, activeToday] =
      await Promise.all([
        one(this.db.select({ n: count() }).from(users)),
        one(this.db.select({ n: count() }).from(users).where(gte(users.createdAt, weekAgo))),
        one(this.db.select({ n: count() }).from(professionalProfiles).where(eq(professionalProfiles.verified, true))),
        one(this.db.select({ n: count() }).from(verificationRequests).where(eq(verificationRequests.status, 'PENDING'))),
        one(this.db.select({ n: count() }).from(reports).where(eq(reports.status, 'OPEN'))),
        one(this.db.select({ n: count() }).from(posts).where(sql`${posts.deletedAt} is null`)),
        one(this.db.select({ n: count() }).from(groups)),
        one(this.db.select({ n: count() }).from(users).where(gte(users.lastLoginAt, dayAgo))),
      ]);
    const signups = await this.db
      .select({
        day: sql<string>`to_char(date_trunc('day', ${users.createdAt}), 'YYYY-MM-DD')`,
        n: sql<number>`count(*)::int`,
      })
      .from(users)
      .where(gte(users.createdAt, new Date(Date.now() - 30 * 24 * 3600 * 1000)))
      .groupBy(sql`1`)
      .orderBy(sql`1`);
    return {
      usersTotal,
      usersWeek,
      professionals,
      pendingVerifications,
      openReports,
      postsTotal,
      groupsTotal,
      activeToday,
      signups,
    };
  }

  // users
  listUsers(q?: string, role?: string) {
    const conds = [];
    if (q) conds.push(or(ilike(users.email, `%${q}%`), ilike(users.name, `%${q}%`)));
    if (role) conds.push(eq(users.role, role as 'MEMBER'));
    return this.db
      .select({
        id: users.id,
        email: users.email,
        name: users.name,
        role: users.role,
        staffRole: users.staffRole,
        status: users.status,
        city: users.city,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
      })
      .from(users)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(users.createdAt))
      .limit(100);
  }

  async setStatus(actor: AuthUser, id: string, status: 'ACTIVE' | 'SUSPENDED', reason?: string) {
    if (actor.id === id) throw new BadRequestException('You cannot change your own status');
    const [u] = await this.db.update(users).set({ status }).where(eq(users.id, id)).returning();
    if (!u) throw new NotFoundException();
    await this.audit.log(actor.id, `user.${status.toLowerCase()}`, 'user', id, { reason });
    return u;
  }

  async setStaffRole(actor: AuthUser, id: string, staffRole: 'ADMIN' | 'VERIFIER' | 'MODERATOR' | null) {
    if (actor.id === id) throw new BadRequestException('You cannot change your own staff role');
    const [u] = await this.db.update(users).set({ staffRole }).where(eq(users.id, id)).returning();
    if (!u) throw new NotFoundException();
    await this.audit.log(actor.id, 'user.staff_role', 'user', id, { staffRole });
    return u;
  }

  // reports
  async listReports(status: 'OPEN' | 'ACTIONED' | 'DISMISSED' = 'OPEN') {
    const rows = await this.db
      .select({
        id: reports.id,
        targetType: reports.targetType,
        targetId: reports.targetId,
        reason: reports.reason,
        status: reports.status,
        note: reports.note,
        createdAt: reports.createdAt,
        reporterEmail: users.email,
      })
      .from(reports)
      .innerJoin(users, eq(users.id, reports.reporterId))
      .where(eq(reports.status, status))
      .orderBy(desc(reports.createdAt))
      .limit(100);
    return Promise.all(rows.map(async (r) => ({ ...r, preview: await this.preview(r.targetType, r.targetId) })));
  }

  private async preview(type: string, id: string): Promise<string | null> {
    const pick = async (q: Promise<{ t: string | null }[]>) => (await q)[0]?.t ?? null;
    switch (type) {
      case 'POST':
        return pick(this.db.select({ t: posts.body }).from(posts).where(eq(posts.id, id)));
      case 'COMMENT':
        return pick(this.db.select({ t: comments.body }).from(comments).where(eq(comments.id, id)));
      case 'MESSAGE':
        return pick(this.db.select({ t: messages.body }).from(messages).where(eq(messages.id, id)));
      case 'GROUP':
        return pick(this.db.select({ t: groups.name }).from(groups).where(eq(groups.id, id)));
      case 'USER':
        return pick(this.db.select({ t: users.email }).from(users).where(eq(users.id, id)));
      default:
        return null;
    }
  }

  /** ACTIONED removes the reported content (or suspends the reported user). */
  async handleReport(actor: AuthUser, id: string, action: 'ACTIONED' | 'DISMISSED', note?: string) {
    const report = await this.db.query.reports.findFirst({ where: eq(reports.id, id) });
    if (!report) throw new NotFoundException();
    if (action === 'ACTIONED') {
      const now = new Date();
      const t = report.targetId;
      switch (report.targetType) {
        case 'POST':
          await this.db.update(posts).set({ deletedAt: now }).where(eq(posts.id, t));
          break;
        case 'COMMENT':
          await this.db.update(comments).set({ deletedAt: now }).where(eq(comments.id, t));
          break;
        case 'MESSAGE':
          await this.db.update(messages).set({ deletedAt: now }).where(eq(messages.id, t));
          break;
        case 'GROUP':
          await this.db.delete(groups).where(eq(groups.id, t));
          break;
        case 'USER':
          await this.db.update(users).set({ status: 'SUSPENDED' }).where(eq(users.id, t));
          break;
      }
    }
    await this.db
      .update(reports)
      .set({ status: action, note, handledById: actor.id, handledAt: new Date() })
      .where(eq(reports.id, id));
    await this.audit.log(actor.id, `report.${action.toLowerCase()}`, report.targetType, report.targetId, { note });
    return { ok: true };
  }

  // specialties
  async createSpecialty(actor: AuthUser, dto: { name: string; nameUr?: string; sortOrder?: number }) {
    const [row] = await this.db
      .insert(specialties)
      .values({ ...dto, slug: slugify(dto.name) })
      .onConflictDoNothing()
      .returning();
    if (!row) throw new BadRequestException('A specialty with this name exists');
    await this.audit.log(actor.id, 'specialty.create', 'specialty', row.id);
    return row;
  }

  async updateSpecialty(actor: AuthUser, id: string, dto: { name?: string; nameUr?: string; sortOrder?: number }) {
    const [row] = await this.db.update(specialties).set(dto).where(eq(specialties.id, id)).returning();
    if (!row) throw new NotFoundException();
    await this.audit.log(actor.id, 'specialty.update', 'specialty', id);
    return row;
  }

  // articles
  articlesInReview() {
    return this.db
      .select({
        id: articles.id,
        title: articles.title,
        summary: articles.summary,
        body: articles.body,
        lang: articles.lang,
        status: articles.status,
        updatedAt: articles.updatedAt,
        authorName: users.name,
      })
      .from(articles)
      .innerJoin(users, eq(users.id, articles.authorId))
      .where(eq(articles.status, 'IN_REVIEW'))
      .orderBy(articles.updatedAt);
  }

  async reviewArticle(actor: AuthUser, id: string, decision: 'PUBLISHED' | 'DRAFT') {
    const [row] = await this.db
      .update(articles)
      .set({
        status: decision,
        reviewedById: actor.id,
        publishedAt: decision === 'PUBLISHED' ? new Date() : null,
      })
      .where(eq(articles.id, id))
      .returning();
    if (!row) throw new NotFoundException();
    await this.notifications.notify(row.authorId, {
      type: 'article.review',
      title: decision === 'PUBLISHED' ? 'Your article is live' : 'Your article needs changes',
      body: row.title,
      link: decision === 'PUBLISHED' ? `/articles/${row.slug}` : undefined,
    });
    await this.audit.log(actor.id, `article.${decision.toLowerCase()}`, 'article', id);
    return row;
  }

  auditLog() {
    return this.db
      .select({
        id: auditLogs.id,
        action: auditLogs.action,
        targetType: auditLogs.targetType,
        targetId: auditLogs.targetId,
        meta: auditLogs.meta,
        createdAt: auditLogs.createdAt,
        actorEmail: users.email,
      })
      .from(auditLogs)
      .leftJoin(users, eq(users.id, auditLogs.actorId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(200);
  }
}

class DecideDto {
  @IsIn(['APPROVED', 'REJECTED', 'NEEDS_INFO']) decision: 'APPROVED' | 'REJECTED' | 'NEEDS_INFO';
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}
class StatusDto {
  @IsIn(['ACTIVE', 'SUSPENDED']) status: 'ACTIVE' | 'SUSPENDED';
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}
class StaffRoleDto {
  @IsOptional() @IsIn(['ADMIN', 'VERIFIER', 'MODERATOR']) staffRole: 'ADMIN' | 'VERIFIER' | 'MODERATOR' | null;
}
class HandleReportDto {
  @IsIn(['ACTIONED', 'DISMISSED']) action: 'ACTIONED' | 'DISMISSED';
  @IsOptional() @IsString() @MaxLength(500) note?: string;
}
class SpecialtyDto {
  @IsString() @Length(2, 60) name: string;
  @IsOptional() @IsString() @MaxLength(60) nameUr?: string;
  @IsOptional() @IsInt() sortOrder?: number;
}
class ArticleDecisionDto {
  @IsIn(['PUBLISHED', 'DRAFT']) decision: 'PUBLISHED' | 'DRAFT';
}

@Controller('admin')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly verification: VerificationService,
  ) {}

  @Staff('VERIFIER', 'MODERATOR')
  @Get('stats')
  stats() {
    return this.admin.stats();
  }

  // verification — verifiers
  @Staff('VERIFIER')
  @Get('verifications')
  queue(@Query('status') status?: 'PENDING' | 'NEEDS_INFO' | 'APPROVED' | 'REJECTED') {
    return this.verification.queue(status ?? 'PENDING');
  }

  @Staff('VERIFIER')
  @Get('verifications/:id')
  verificationDetail(@Param('id') id: string) {
    return this.verification.detail(id);
  }

  @Staff('VERIFIER')
  @Post('verifications/:id/decide')
  decide(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: DecideDto) {
    return this.verification.decide(user.id, id, dto.decision, dto.note);
  }

  // moderation — moderators
  @Staff('MODERATOR')
  @Get('reports')
  reports(@Query('status') status?: 'OPEN' | 'ACTIONED' | 'DISMISSED') {
    return this.admin.listReports(status ?? 'OPEN');
  }

  @Staff('MODERATOR')
  @Post('reports/:id')
  handleReport(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: HandleReportDto) {
    return this.admin.handleReport(user, id, dto.action, dto.note);
  }

  @Staff('MODERATOR')
  @Get('articles')
  articles() {
    return this.admin.articlesInReview();
  }

  @Staff('MODERATOR')
  @Post('articles/:id')
  reviewArticle(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ArticleDecisionDto) {
    return this.admin.reviewArticle(user, id, dto.decision);
  }

  // admin only
  @Staff('ADMIN')
  @Get('users')
  users(@Query('q') q?: string, @Query('role') role?: string) {
    return this.admin.listUsers(q, role);
  }

  @Staff('ADMIN')
  @Patch('users/:id/status')
  setStatus(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: StatusDto) {
    return this.admin.setStatus(user, id, dto.status, dto.reason);
  }

  @Staff('ADMIN')
  @Patch('users/:id/staff-role')
  setStaff(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: StaffRoleDto) {
    return this.admin.setStaffRole(user, id, dto.staffRole ?? null);
  }

  @Staff('ADMIN')
  @Post('specialties')
  createSpecialty(@CurrentUser() user: AuthUser, @Body() dto: SpecialtyDto) {
    return this.admin.createSpecialty(user, dto);
  }

  @Staff('ADMIN')
  @Patch('specialties/:id')
  updateSpecialty(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SpecialtyDto) {
    return this.admin.updateSpecialty(user, id, dto);
  }

  @Staff('ADMIN')
  @Get('audit')
  audit() {
    return this.admin.auditLog();
  }
}

@Module({
  imports: [VerificationModule],
  controllers: [AdminController],
  providers: [AdminService],
})
export class AdminModule {}
