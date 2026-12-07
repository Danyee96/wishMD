import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, count, desc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { AuthUser } from '../common/auth.decorators';
import { Db, InjectDb } from '../db/db.module';
import {
  articles,
  blocks,
  connections,
  educations,
  experiences,
  feedPreferences,
  follows,
  notifications,
  professionalProfiles,
  specialties,
  users,
  verificationRequests,
} from '../db/schema';

export interface ExperienceInput {
  title: string;
  organization: string;
  location?: string;
  startDate: string;
  endDate?: string | null;
  current?: boolean;
  description?: string;
}
export interface EducationInput {
  school: string;
  degree?: string;
  field?: string;
  startYear?: number;
  endYear?: number;
  description?: string;
}

/** Relationship between the viewer and another member, as the profile page shows it. */
export type ConnectionState = 'NONE' | 'PENDING_OUT' | 'PENDING_IN' | 'CONNECTED';

@Injectable()
export class ProfilesService {
  constructor(@InjectDb() private readonly db: Db) {}

  async me(userId: string) {
    const user = await this.db.query.users.findFirst({
      where: eq(users.id, userId),
      columns: { passwordHash: false },
      with: {
        professional: { with: { specialty: true } },
        experiences: { orderBy: [asc(experiences.sortOrder)] },
        educations: { orderBy: [asc(educations.sortOrder)] },
      },
    });
    if (!user) throw new NotFoundException();
    const [verification, unread, prefs, pendingIn] = await Promise.all([
      this.db.query.verificationRequests.findFirst({
        where: eq(verificationRequests.userId, userId),
        orderBy: desc(verificationRequests.createdAt),
        columns: { id: true, status: true, reviewNote: true, createdAt: true },
      }),
      this.db
        .select({ n: count() })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt))),
      this.db.query.feedPreferences.findFirst({ where: eq(feedPreferences.userId, userId) }),
      this.db
        .select({ n: count() })
        .from(connections)
        .where(and(eq(connections.addresseeId, userId), eq(connections.status, 'PENDING'))),
    ]);
    return {
      ...user,
      verification: verification ?? null,
      unreadNotifications: unread[0]?.n ?? 0,
      pendingConnections: pendingIn[0]?.n ?? 0,
      feed: { filter: prefs?.filter ?? 'ALL', sort: prefs?.sort ?? 'TOP', followedSpecialtyIds: prefs?.followedSpecialtyIds ?? [] },
    };
  }

  async updateMe(
    userId: string,
    dto: Partial<{
      name: string;
      headline: string | null;
      about: string | null;
      city: string | null;
      phone: string | null;
      showPhone: boolean;
      avatarFileId: string | null;
      coverFileId: string | null;
      handle: string;
    }>,
  ) {
    if (dto.handle) {
      const handle = dto.handle.toLowerCase();
      const taken = await this.db.query.users.findFirst({
        where: and(eq(users.handle, handle), ne(users.id, userId)),
        columns: { id: true },
      });
      if (taken) throw new ConflictException('That profile link is taken');
      dto.handle = handle;
    }
    const patch = Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined));
    if (Object.keys(patch).length) await this.db.update(users).set(patch).where(eq(users.id, userId));
    return this.me(userId);
  }

  async setExperiences(userId: string, list: ExperienceInput[]) {
    for (const e of list) {
      if (!e.current && e.endDate && e.endDate < e.startDate) throw new BadRequestException('An end date is before its start date');
    }
    await this.db.transaction(async (tx) => {
      await tx.delete(experiences).where(eq(experiences.userId, userId));
      if (list.length) {
        await tx.insert(experiences).values(
          list.map((e, i) => ({
            userId,
            title: e.title.trim(),
            organization: e.organization.trim(),
            location: e.location?.trim() || null,
            startDate: e.startDate,
            endDate: e.current ? null : e.endDate || null,
            current: !!e.current,
            description: e.description?.trim() || null,
            sortOrder: i,
          })),
        );
      }
    });
    return this.me(userId);
  }

  async setEducations(userId: string, list: EducationInput[]) {
    await this.db.transaction(async (tx) => {
      await tx.delete(educations).where(eq(educations.userId, userId));
      if (list.length) {
        await tx.insert(educations).values(
          list.map((e, i) => ({
            userId,
            school: e.school.trim(),
            degree: e.degree?.trim() || null,
            field: e.field?.trim() || null,
            startYear: e.startYear ?? null,
            endYear: e.endYear ?? null,
            description: e.description?.trim() || null,
            sortOrder: i,
          })),
        );
      }
    });
    return this.me(userId);
  }

  async connectionState(viewerId: string, otherId: string): Promise<ConnectionState> {
    const row = await this.db.query.connections.findFirst({
      where: or(
        and(eq(connections.requesterId, viewerId), eq(connections.addresseeId, otherId)),
        and(eq(connections.requesterId, otherId), eq(connections.addresseeId, viewerId)),
      ),
    });
    if (!row) return 'NONE';
    if (row.status === 'ACCEPTED') return 'CONNECTED';
    return row.requesterId === viewerId ? 'PENDING_OUT' : 'PENDING_IN';
  }

  /** Public profile by handle. Email and registration number are never shown. */
  async profile(viewer: AuthUser | undefined, handle: string) {
    const user = await this.db.query.users.findFirst({
      where: and(eq(users.handle, handle.toLowerCase()), eq(users.status, 'ACTIVE')),
      columns: { email: false, passwordHash: false, emailVerifiedAt: false, lastLoginAt: false },
      with: {
        professional: { with: { specialty: true } },
        experiences: { orderBy: [asc(experiences.sortOrder)] },
        educations: { orderBy: [asc(educations.sortOrder)] },
      },
    });
    if (!user || !user.onboardedAt) throw new NotFoundException('Profile not found');

    if (viewer && viewer.id !== user.id) {
      const blocked = await this.db.query.blocks.findFirst({
        where: or(
          and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, viewer.id)),
          and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, user.id)),
        ),
      });
      if (blocked?.blockerId === user.id) throw new NotFoundException('Profile not found');
    }

    const [conn, followers, following] = await Promise.all([
      this.db
        .select({ n: count() })
        .from(connections)
        .where(
          and(
            eq(connections.status, 'ACCEPTED'),
            or(eq(connections.requesterId, user.id), eq(connections.addresseeId, user.id)),
          ),
        ),
      this.db.select({ n: count() }).from(follows).where(eq(follows.followingId, user.id)),
      viewer
        ? this.db.query.follows.findFirst({
            where: and(eq(follows.followerId, viewer.id), eq(follows.followingId, user.id)),
          })
        : Promise.resolve(undefined),
    ]);
    const isMe = viewer?.id === user.id;
    const relation = viewer && !isMe ? await this.connectionState(viewer.id, user.id) : 'NONE';
    const iBlocked =
      viewer && !isMe
        ? !!(await this.db.query.blocks.findFirst({
            where: and(eq(blocks.blockerId, viewer.id), eq(blocks.blockedId, user.id)),
          }))
        : false;
    const p = user.professional;
    return {
      ...user,
      phone: user.showPhone && viewer ? user.phone : null,
      professional:
        p && p.verified
          ? {
              profession: p.profession,
              specialty: p.specialty,
              council: p.council,
              verifiedAt: p.verifiedAt,
            }
          : null,
      counts: { connections: conn[0]?.n ?? 0, followers: followers[0]?.n ?? 0 },
      viewer: { isMe, connection: relation, following: !!following, blocked: iBlocked },
    };
  }

  specialties() {
    return this.db.select().from(specialties).orderBy(asc(specialties.sortOrder), asc(specialties.name));
  }

  async sitemap() {
    const people = await this.db
      .select({ handle: users.handle, updatedAt: users.updatedAt })
      .from(users)
      .where(and(eq(users.status, 'ACTIVE'), sql`${users.onboardedAt} is not null`, sql`${users.handle} is not null`))
      .limit(50000);
    const posts = await this.db
      .select({ slug: articles.slug, updatedAt: articles.updatedAt })
      .from(articles)
      .where(eq(articles.status, 'PUBLISHED'))
      .limit(50000);
    return { people, articles: posts };
  }

  /** Verified profile summary for HCP badges (used by verification). */
  professionalOf(userId: string) {
    return this.db.query.professionalProfiles.findFirst({ where: eq(professionalProfiles.userId, userId) });
  }
}
