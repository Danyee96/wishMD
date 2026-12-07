import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, lt, or, sql, SQL } from 'drizzle-orm';
import { AuthUser, isHcp } from '../common/auth.decorators';
import { authorView, loadAuthors } from '../common/authors';
import { clampLimit, extractTags, paginate, parseCursor } from '../common/util';
import { allowedAudiences, postVisibleTo } from '../common/visibility';
import { Db, InjectDb } from '../db/db.module';
import {
  CaseData,
  comments,
  connections,
  feedPreferences,
  files,
  follows,
  groupMembers,
  groups,
  posts,
  professionalProfiles,
  reactions,
  savedPosts,
  specialties,
  users,
} from '../db/schema';
import { FilesService } from '../files/files.controller';
import { NotificationsService } from '../platform/notifications.service';

export type FeedFilter = 'ALL' | 'GENERAL' | 'SPECIALTY' | 'HCP' | 'FOLLOWING';
export type FeedSort = 'TOP' | 'LATEST';
export type Audience = 'EVERYONE' | 'HCP' | 'SPECIALTY';
export type ReactionType = 'LIKE' | 'INSIGHTFUL' | 'SUPPORT';

export interface CreatePostInput {
  body: string;
  kind?: 'POST' | 'CASE';
  audience?: Audience;
  specialtyId?: string;
  groupId?: string;
  mediaIds?: string[];
  caseData?: CaseData;
  consent?: boolean;
}

type PostRow = typeof posts.$inferSelect;

const HCP_FILTERS: FeedFilter[] = ['ALL', 'GENERAL', 'SPECIALTY', 'HCP', 'FOLLOWING'];
const MEMBER_FILTERS: FeedFilter[] = ['ALL', 'FOLLOWING'];

@Injectable()
export class PostsService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly notifications: NotificationsService,
    private readonly filesService: FilesService,
  ) {}

  // ---------- reading ----------
  /** Turns post rows into what the apps render: author badge, media, counts, my reaction, saved. */
  async views(viewer: AuthUser | undefined, rows: PostRow[]) {
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const originalIds = rows.map((r) => r.repostOfId).filter((x): x is string => !!x);
    const originals = originalIds.length
      ? await this.db.select().from(posts).where(and(inArray(posts.id, originalIds), postVisibleTo(viewer)))
      : [];
    const all = [...rows, ...originals];

    const [authors, media, counts, mine, saved, groupRows, specialtyRows] = await Promise.all([
      loadAuthors(this.db, all.map((r) => r.authorId)),
      this.filesService.views(all.flatMap((p) => p.mediaIds)),
      this.db
        .select({
          postId: posts.id,
          reactions: sql<number>`(select count(*)::int from ${reactions} r where r.post_id = ${posts.id})`,
          comments: sql<number>`(select count(*)::int from ${comments} c where c.post_id = ${posts.id} and c.deleted_at is null)`,
          reposts: sql<number>`(select count(*)::int from ${posts} p2 where p2.repost_of_id = ${posts.id} and p2.deleted_at is null)`,
        })
        .from(posts)
        .where(inArray(posts.id, ids)),
      viewer
        ? this.db.select().from(reactions).where(and(eq(reactions.userId, viewer.id), inArray(reactions.postId, ids)))
        : Promise.resolve([]),
      viewer
        ? this.db.select().from(savedPosts).where(and(eq(savedPosts.userId, viewer.id), inArray(savedPosts.postId, ids)))
        : Promise.resolve([]),
      this.db
        .select({ id: groups.id, name: groups.name, slug: groups.slug, type: groups.type })
        .from(groups)
        .where(inArray(groups.id, all.map((r) => r.groupId).filter((x): x is string => !!x).concat('_'))),
      this.db
        .select({ id: specialties.id, name: specialties.name, slug: specialties.slug })
        .from(specialties)
        .where(inArray(specialties.id, all.map((r) => r.specialtyId).filter((x): x is string => !!x).concat('_'))),
    ]);
    const mediaById = new Map(media.map((m) => [m.id, m]));
    const countBy = new Map(counts.map((c) => [c.postId, c]));
    const myReaction = new Map(mine.map((r) => [r.postId, r.type]));
    const savedSet = new Set(saved.map((s) => s.postId));
    const groupBy = new Map(groupRows.map((g) => [g.id, g]));
    const specialtyBy = new Map(specialtyRows.map((s) => [s.id, s]));

    const base = (p: PostRow) => ({
      id: p.id,
      kind: p.kind,
      audience: p.audience,
      body: p.body,
      tags: p.tags,
      caseData: p.caseData,
      createdAt: p.createdAt,
      editedAt: p.editedAt,
      author: authorView(authors, p.authorId),
      media: p.mediaIds.map((id) => mediaById.get(id)).filter(Boolean),
      group: p.groupId ? (groupBy.get(p.groupId) ?? null) : null,
      specialty: p.specialtyId ? (specialtyBy.get(p.specialtyId) ?? null) : null,
    });
    const originalBy = new Map(originals.map((o) => [o.id, o]));

    return rows.map((p) => {
      const c = countBy.get(p.id);
      const original = p.repostOfId ? originalBy.get(p.repostOfId) : undefined;
      return {
        ...base(p),
        repostOf: p.repostOfId ? (original ? base(original) : { unavailable: true }) : null,
        reactionCount: c?.reactions ?? 0,
        commentCount: c?.comments ?? 0,
        repostCount: c?.reposts ?? 0,
        myReaction: myReaction.get(p.id) ?? null,
        saved: savedSet.has(p.id),
        mine: viewer?.id === p.authorId,
      };
    });
  }

  async preferences(user: AuthUser) {
    const row = await this.db.query.feedPreferences.findFirst({ where: eq(feedPreferences.userId, user.id) });
    return { filter: (row?.filter ?? 'ALL') as FeedFilter, sort: (row?.sort ?? 'TOP') as FeedSort, followedSpecialtyIds: row?.followedSpecialtyIds ?? [] };
  }

  async setPreferences(user: AuthUser, dto: { filter?: FeedFilter; sort?: FeedSort; followedSpecialtyIds?: string[] }) {
    if (dto.filter && !(isHcp(user) ? HCP_FILTERS : MEMBER_FILTERS).includes(dto.filter)) {
      throw new ForbiddenException('This feed filter is for verified healthcare professionals');
    }
    const current = await this.preferences(user);
    const next = { ...current, ...Object.fromEntries(Object.entries(dto).filter(([, v]) => v !== undefined)) };
    await this.db
      .insert(feedPreferences)
      .values({ userId: user.id, ...next })
      .onConflictDoUpdate({ target: feedPreferences.userId, set: next });
    return next;
  }

  /**
   * Home feed (SRS 4.5 and 5.2). The audience rule always applies first; the filter only narrows it.
   * TOP ranks by engagement, closeness and freshness; LATEST is newest first.
   */
  async feed(
    user: AuthUser,
    opts: { filter?: FeedFilter; sort?: FeedSort; cursor?: string; limit?: unknown; groupId?: string; tag?: string },
  ) {
    const prefs = await this.preferences(user);
    const allowed = isHcp(user) ? HCP_FILTERS : MEMBER_FILTERS;
    let filter = opts.filter ?? prefs.filter;
    if (!allowed.includes(filter)) filter = 'ALL';
    const sort = opts.sort ?? prefs.sort;
    // remember the choice (FR-FD-04)
    if ((opts.filter && opts.filter !== prefs.filter) || (opts.sort && opts.sort !== prefs.sort)) {
      await this.setPreferences(user, { filter, sort });
    }
    const limit = clampLimit(opts.limit, 15, 30);
    const conds: SQL[] = [postVisibleTo(user)];

    if (opts.groupId) {
      await this.assertGroupReadable(user, opts.groupId);
      conds.push(eq(posts.groupId, opts.groupId));
    } else {
      // group posts reach the home feed only for the group's members
      conds.push(
        or(
          isNull(posts.groupId),
          sql`exists (select 1 from ${groupMembers} gm where gm.group_id = ${posts.groupId} and gm.user_id = ${user.id})`,
        )!,
      );
    }
    if (opts.tag) conds.push(sql`${opts.tag.toLowerCase()} = any(${posts.tags})`);

    const following = sql`(
      ${posts.authorId} = ${user.id}
      or exists (select 1 from ${follows} f where f.follower_id = ${user.id} and f.following_id = ${posts.authorId})
      or exists (select 1 from ${connections} c where c.status = 'ACCEPTED' and ((c.requester_id = ${user.id} and c.addressee_id = ${posts.authorId}) or (c.addressee_id = ${user.id} and c.requester_id = ${posts.authorId})))
      or (${posts.groupId} is not null and exists (select 1 from ${groupMembers} gm where gm.group_id = ${posts.groupId} and gm.user_id = ${user.id}))
    )`;
    const mySpecialties = [user.specialtyId, ...prefs.followedSpecialtyIds].filter((x): x is string => !!x);

    switch (filter) {
      case 'GENERAL':
        conds.push(eq(posts.audience, 'EVERYONE'));
        break;
      case 'SPECIALTY':
        conds.push(mySpecialties.length ? inArray(posts.specialtyId, mySpecialties) : sql`false`);
        break;
      case 'HCP':
        conds.push(sql`exists (select 1 from ${users} u where u.id = ${posts.authorId} and u.role in ('DOCTOR', 'HCP'))`);
        break;
      case 'FOLLOWING':
        conds.push(following);
        break;
    }

    let rows: PostRow[];
    let nextCursor: string | null = null;
    if (sort === 'LATEST') {
      const before = parseCursor(opts.cursor);
      if (before) conds.push(lt(posts.createdAt, before));
      const found = await this.db.select().from(posts).where(and(...conds)).orderBy(desc(posts.createdAt), desc(posts.id)).limit(limit + 1);
      const page = paginate(found, limit);
      rows = page.items;
      nextCursor = page.nextCursor;
    } else {
      const offset = Number(opts.cursor?.startsWith('o:') ? opts.cursor.slice(2) : 0) || 0;
      const score = sql`(
        (1
          + 2 * (select count(*) from ${reactions} r where r.post_id = ${posts.id})
          + 3 * (select count(*) from ${comments} c where c.post_id = ${posts.id} and c.deleted_at is null))
        * (1 + case when ${following} then 1.5 else 0 end
             + case when ${posts.specialtyId} = ${user.specialtyId ?? ''} then 1 else 0 end
             + case when exists (select 1 from ${professionalProfiles} pp where pp.user_id = ${posts.authorId} and pp.verified) then 0.3 else 0 end)
        / power(extract(epoch from (now() - ${posts.createdAt})) / 3600 + 2, 1.3)
      )`;
      const found = await this.db
        .select()
        .from(posts)
        .where(and(...conds))
        .orderBy(desc(score), desc(posts.createdAt))
        .limit(limit + 1)
        .offset(offset);
      rows = found.slice(0, limit);
      nextCursor = found.length > limit ? `o:${offset + limit}` : null;
    }
    return { filter, sort, filters: allowed, items: await this.views(user, rows), nextCursor };
  }

  async byAuthor(viewer: AuthUser | undefined, handle: string, cursor?: string) {
    const author = await this.db.query.users.findFirst({ where: eq(users.handle, handle.toLowerCase()), columns: { id: true } });
    if (!author) throw new NotFoundException();
    const conds = [eq(posts.authorId, author.id), postVisibleTo(viewer)];
    const before = parseCursor(cursor);
    if (before) conds.push(lt(posts.createdAt, before));
    const found = await this.db.select().from(posts).where(and(...conds)).orderBy(desc(posts.createdAt)).limit(11);
    const page = paginate(found, 10);
    return { items: await this.views(viewer, page.items), nextCursor: page.nextCursor };
  }

  async one(viewer: AuthUser | undefined, id: string) {
    const [row] = await this.db.select().from(posts).where(and(eq(posts.id, id), postVisibleTo(viewer))).limit(1);
    if (!row) throw new NotFoundException('This post is not available');
    const [view] = await this.views(viewer, [row]);
    return view;
  }

  private async visibleRow(viewer: AuthUser | undefined, id: string) {
    const [row] = await this.db.select().from(posts).where(and(eq(posts.id, id), postVisibleTo(viewer))).limit(1);
    if (!row) throw new NotFoundException('This post is not available');
    return row;
  }

  async saved(user: AuthUser) {
    const rows = await this.db
      .select({ post: posts })
      .from(savedPosts)
      .innerJoin(posts, eq(posts.id, savedPosts.postId))
      .where(and(eq(savedPosts.userId, user.id), postVisibleTo(user)))
      .orderBy(desc(savedPosts.createdAt))
      .limit(100);
    return this.views(user, rows.map((r) => r.post));
  }

  // ---------- writing ----------
  private async checkMedia(userId: string, ids: string[]) {
    if (ids.length === 0) return;
    if (ids.length > 10) throw new BadRequestException('Up to 10 attachments per post');
    const rows = await this.db
      .select({ id: files.id, mime: files.mime, status: files.status })
      .from(files)
      .where(and(inArray(files.id, ids), eq(files.ownerId, userId), eq(files.purpose, 'POST_MEDIA')));
    if (rows.length !== new Set(ids).size) throw new BadRequestException('Invalid attachment');
    if (rows.filter((r) => r.mime.startsWith('video/')).length > 1) throw new BadRequestException('Only one video per post');
    if (rows.some((r) => r.status === 'FAILED')) throw new BadRequestException('One of the videos failed to process');
  }

  private async assertGroupReadable(user: AuthUser, groupId: string) {
    const group = await this.db.query.groups.findFirst({ where: eq(groups.id, groupId) });
    if (!group) throw new NotFoundException('Group not found');
    if (group.type === 'PUBLIC') return group;
    const member = await this.db.query.groupMembers.findFirst({
      where: and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id)),
    });
    if (group.type === 'HCP_ONLY' && (isHcp(user) || member)) return group;
    if (member) return group;
    throw new ForbiddenException(group.type === 'HCP_ONLY' ? 'This group is for verified healthcare professionals' : 'This group is private');
  }

  async create(user: AuthUser, dto: CreatePostInput) {
    const kind = dto.kind ?? 'POST';
    const audience = dto.audience ?? (kind === 'CASE' ? 'HCP' : 'EVERYONE');
    if (!allowedAudiences(user).includes(audience)) {
      throw new ForbiddenException('Only verified healthcare professionals can limit who sees a post');
    }
    if (kind === 'CASE') {
      if (!isHcp(user)) throw new ForbiddenException('Clinical cases are for verified healthcare professionals');
      if (!dto.consent) throw new BadRequestException('Confirm the patient gave consent and nothing identifies them');
      if (!dto.caseData?.question?.trim()) throw new BadRequestException('A case needs a question for colleagues');
    }
    let specialtyId = dto.specialtyId ?? null;
    if (audience === 'SPECIALTY') specialtyId = user.specialtyId;
    if (specialtyId) {
      const sp = await this.db.query.specialties.findFirst({ where: eq(specialties.id, specialtyId) });
      if (!sp) throw new BadRequestException('Unknown specialty');
    }
    if (dto.groupId) {
      const member = await this.db.query.groupMembers.findFirst({
        where: and(eq(groupMembers.groupId, dto.groupId), eq(groupMembers.userId, user.id)),
      });
      if (!member) throw new ForbiddenException('Join the group to post in it');
    }
    await this.checkMedia(user.id, dto.mediaIds ?? []);
    const body = dto.body.trim();
    const [post] = await this.db
      .insert(posts)
      .values({
        authorId: user.id,
        kind,
        audience,
        specialtyId,
        groupId: dto.groupId,
        body,
        tags: extractTags(body),
        mediaIds: dto.mediaIds ?? [],
        caseData: kind === 'CASE' ? dto.caseData : null,
      })
      .returning();
    const [view] = await this.views(user, [post]);
    return view;
  }

  async edit(user: AuthUser, id: string, body: string) {
    const post = await this.db.query.posts.findFirst({ where: eq(posts.id, id) });
    if (!post || post.deletedAt) throw new NotFoundException();
    if (post.authorId !== user.id) throw new ForbiddenException();
    const text = body.trim();
    const [row] = await this.db
      .update(posts)
      .set({ body: text, tags: extractTags(text), editedAt: new Date() })
      .where(eq(posts.id, id))
      .returning();
    const [view] = await this.views(user, [row]);
    return view;
  }

  async remove(user: AuthUser, id: string) {
    const post = await this.db.query.posts.findFirst({ where: eq(posts.id, id) });
    if (!post || post.deletedAt) throw new NotFoundException();
    if (post.authorId !== user.id && !user.staffRole) throw new ForbiddenException();
    await this.db.update(posts).set({ deletedAt: new Date() }).where(eq(posts.id, id));
    return { ok: true };
  }

  async repost(user: AuthUser, id: string, body?: string) {
    const original = await this.visibleRow(user, id);
    if (original.audience !== 'EVERYONE' || original.groupId) {
      throw new BadRequestException('Only public posts can be reposted');
    }
    const sourceId = original.repostOfId ?? original.id;
    const text = body?.trim() ?? '';
    const [post] = await this.db
      .insert(posts)
      .values({ authorId: user.id, body: text, tags: extractTags(text), repostOfId: sourceId })
      .returning();
    if (original.authorId !== user.id) {
      await this.notifications.notify(original.authorId, {
        type: 'post.repost',
        title: `${user.name ?? 'Someone'} reposted your post`,
        link: `/p/${post.id}`,
      });
    }
    const [view] = await this.views(user, [post]);
    return view;
  }

  /** Same type again removes the reaction; another type changes it. */
  async react(user: AuthUser, id: string, type: ReactionType) {
    const post = await this.visibleRow(user, id);
    const existing = await this.db.query.reactions.findFirst({
      where: and(eq(reactions.postId, id), eq(reactions.userId, user.id)),
    });
    let mine: ReactionType | null = type;
    if (existing && existing.type === type) {
      await this.db.delete(reactions).where(and(eq(reactions.postId, id), eq(reactions.userId, user.id)));
      mine = null;
    } else if (existing) {
      await this.db.update(reactions).set({ type }).where(and(eq(reactions.postId, id), eq(reactions.userId, user.id)));
    } else {
      await this.db.insert(reactions).values({ postId: id, userId: user.id, type });
      if (post.authorId !== user.id) {
        await this.notifications.notify(post.authorId, {
          type: 'post.reaction',
          title: `${user.name ?? 'Someone'} reacted to your post`,
          link: `/p/${id}`,
        });
      }
    }
    const [c] = await this.db.select({ n: sql<number>`count(*)::int` }).from(reactions).where(eq(reactions.postId, id));
    return { myReaction: mine, reactionCount: c?.n ?? 0 };
  }

  async toggleSave(user: AuthUser, id: string) {
    await this.visibleRow(user, id);
    const existing = await this.db.query.savedPosts.findFirst({
      where: and(eq(savedPosts.postId, id), eq(savedPosts.userId, user.id)),
    });
    if (existing) {
      await this.db.delete(savedPosts).where(and(eq(savedPosts.postId, id), eq(savedPosts.userId, user.id)));
      return { saved: false };
    }
    await this.db.insert(savedPosts).values({ postId: id, userId: user.id });
    return { saved: true };
  }

  // ---------- comments ----------
  async comments(viewer: AuthUser | undefined, postId: string) {
    await this.visibleRow(viewer, postId);
    const rows = await this.db
      .select()
      .from(comments)
      .where(and(eq(comments.postId, postId), isNull(comments.deletedAt)))
      .orderBy(asc(comments.createdAt))
      .limit(300);
    const authors = await loadAuthors(this.db, rows.map((r) => r.authorId));
    return rows.map((c) => ({
      id: c.id,
      body: c.body,
      parentId: c.parentId,
      createdAt: c.createdAt,
      author: authorView(authors, c.authorId),
      mine: viewer?.id === c.authorId,
    }));
  }

  async addComment(user: AuthUser, postId: string, body: string, parentId?: string) {
    const post = await this.visibleRow(user, postId);
    let parentAuthor: string | null = null;
    if (parentId) {
      const parent = await this.db.query.comments.findFirst({ where: and(eq(comments.id, parentId), eq(comments.postId, postId)) });
      if (!parent || parent.deletedAt) throw new BadRequestException('That comment is gone');
      parentAuthor = parent.authorId;
    }
    const [comment] = await this.db
      .insert(comments)
      .values({ postId, authorId: user.id, body: body.trim(), parentId: parentId ?? null })
      .returning();
    const notify = new Set([post.authorId, parentAuthor].filter((x): x is string => !!x && x !== user.id));
    if (notify.size) {
      await this.notifications.notify([...notify], {
        type: 'post.comment',
        title: `${user.name ?? 'Someone'} ${parentAuthor && notify.has(parentAuthor) ? 'replied to you' : 'commented on your post'}`,
        body: body.slice(0, 120),
        link: `/p/${postId}`,
      });
    }
    return comment;
  }

  async deleteComment(user: AuthUser, id: string) {
    const c = await this.db.query.comments.findFirst({ where: eq(comments.id, id) });
    if (!c) throw new NotFoundException();
    if (c.authorId !== user.id && !user.staffRole) throw new ForbiddenException();
    await this.db.update(comments).set({ deletedAt: new Date() }).where(eq(comments.id, id));
    return { ok: true };
  }

  /** Trending hashtags in posts the viewer can see, last 7 days. */
  async trending(viewer: AuthUser | undefined) {
    return this.db
      .select({ tag: sql<string>`t.tag`, n: sql<number>`count(*)::int` })
      .from(sql`${posts}, unnest(${posts.tags}) as t(tag)`)
      .where(and(postVisibleTo(viewer), sql`${posts.createdAt} > now() - interval '7 days'`))
      .groupBy(sql`t.tag`)
      .orderBy(sql`2 desc`)
      .limit(8);
  }
}
