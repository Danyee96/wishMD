import { and, eq, isNull, or, sql, SQL } from 'drizzle-orm';
import { blocks, groupMembers, groups, posts } from '../db/schema';
import { AuthUser, isHcp } from './auth.decorators';

/**
 * The single audience rule for posts (SRS section 5). Every read path — feed, profile, search,
 * single post, comments, media files — filters with this condition.
 *
 *  - EVERYONE   : anyone, including guests
 *  - HCP        : verified HCPs only (doctors, dentists, nurses, other licensed HCPs; not students)
 *  - SPECIALTY  : verified HCPs whose specialty equals the post's specialty
 *
 * Group posts also follow the group type: PUBLIC → anyone, HCP_ONLY → HCPs, PRIVATE → members only.
 * Authors always see their own posts. Blocks hide content both ways.
 */
export function postVisibleTo(viewer?: AuthUser | null): SQL {
  const hcp = isHcp(viewer);
  const me = viewer?.id ?? '';

  const audienceOk = hcp
    ? or(
        eq(posts.audience, 'EVERYONE'),
        eq(posts.audience, 'HCP'),
        and(eq(posts.audience, 'SPECIALTY'), eq(posts.specialtyId, viewer?.specialtyId ?? '')),
      )!
    : eq(posts.audience, 'EVERYONE');

  const groupOk = or(
    isNull(posts.groupId),
    sql`${posts.groupId} in (
      select g.id from ${groups} g
      where g.type = 'PUBLIC'
        ${hcp ? sql`or g.type = 'HCP_ONLY'` : sql``}
        or exists (select 1 from ${groupMembers} gm where gm.group_id = g.id and gm.user_id = ${me})
    )`,
  )!;

  const conds: SQL[] = [isNull(posts.deletedAt)];
  if (viewer) {
    conds.push(or(eq(posts.authorId, me), and(audienceOk, groupOk)!)!);
    conds.push(
      sql`not exists (select 1 from ${blocks} b where (b.blocker_id = ${me} and b.blocked_id = ${posts.authorId}) or (b.blocker_id = ${posts.authorId} and b.blocked_id = ${me}))`,
    );
  } else {
    conds.push(audienceOk, groupOk);
  }
  return and(...conds)!;
}

/** Audiences a person may choose when posting. */
export function allowedAudiences(user: AuthUser): ('EVERYONE' | 'HCP' | 'SPECIALTY')[] {
  if (!isHcp(user)) return ['EVERYONE'];
  return user.specialtyId ? ['EVERYONE', 'HCP', 'SPECIALTY'] : ['EVERYONE', 'HCP'];
}
