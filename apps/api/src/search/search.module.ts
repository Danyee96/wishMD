import { Controller, Get, Injectable, Module, Query } from '@nestjs/common';
import { and, desc, eq, ilike, or, sql, SQL } from 'drizzle-orm';
import { AuthUser, CurrentUser, isHcp, Public } from '../common/auth.decorators';
import { authorView, loadAuthors } from '../common/authors';
import { postVisibleTo } from '../common/visibility';
import { Db, InjectDb } from '../db/db.module';
import { groupMembers, groups, posts, professionalProfiles, specialties, users } from '../db/schema';
import { PostsModule } from '../posts/posts.module';
import { PostsService } from '../posts/posts.service';

interface PeopleFilters {
  verified?: boolean;
  profession?: string;
  specialty?: string;
  city?: string;
}

/** Search people, posts and groups. Posts follow the audience rule like every other read. */
@Injectable()
export class SearchService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly posts: PostsService,
  ) {}

  async people(q: string, f: PeopleFilters) {
    const conds: SQL[] = [eq(users.status, 'ACTIVE'), sql`${users.onboardedAt} is not null`];
    if (q) {
      const like = `%${q}%`;
      conds.push(or(ilike(users.name, like), ilike(users.headline, like), ilike(users.handle, like), ilike(specialties.name, like))!);
    }
    if (f.verified) conds.push(eq(professionalProfiles.verified, true));
    if (f.profession) conds.push(eq(professionalProfiles.profession, f.profession as 'DOCTOR'));
    if (f.specialty) conds.push(eq(specialties.slug, f.specialty));
    if (f.city) conds.push(ilike(users.city, `%${f.city}%`));
    const rows = await this.db
      .select({ id: users.id })
      .from(users)
      .leftJoin(professionalProfiles, eq(professionalProfiles.userId, users.id))
      .leftJoin(specialties, eq(specialties.id, professionalProfiles.specialtyId))
      .where(and(...conds))
      .orderBy(desc(sql`coalesce(${professionalProfiles.verified}, false)`), users.name)
      .limit(30);
    const people = await loadAuthors(this.db, rows.map((r) => r.id));
    return rows.map((r) => authorView(people, r.id));
  }

  async postsFor(viewer: AuthUser | undefined, q: string) {
    if (!q) return [];
    const tag = q.startsWith('#') ? q.slice(1).toLowerCase() : null;
    const match = tag ? sql`${tag} = any(${posts.tags})` : ilike(posts.body, `%${q}%`);
    const rows = await this.db
      .select()
      .from(posts)
      .where(and(postVisibleTo(viewer), match))
      .orderBy(desc(posts.createdAt))
      .limit(20);
    return this.posts.views(viewer, rows);
  }

  groupsFor(viewer: AuthUser | undefined, q: string) {
    const me = viewer?.id ?? '';
    const like = `%${q}%`;
    return this.db
      .select({
        id: groups.id,
        slug: groups.slug,
        name: groups.name,
        description: groups.description,
        type: groups.type,
        memberCount: sql<number>`(select count(*)::int from ${groupMembers} m where m.group_id = ${groups.id})`,
      })
      .from(groups)
      .where(
        and(
          or(ilike(groups.name, like), ilike(groups.description, like)),
          sql`(${groups.type} = 'PUBLIC' ${isHcp(viewer) ? sql`or ${groups.type} = 'HCP_ONLY'` : sql``}
            or exists (select 1 from ${groupMembers} m where m.group_id = ${groups.id} and m.user_id = ${me}))`,
        ),
      )
      .limit(20);
  }
}

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Public()
  @Get()
  async all(
    @CurrentUser() user: AuthUser | undefined,
    @Query('q') rawQ = '',
    @Query('type') type?: 'people' | 'posts' | 'groups',
    @Query('verified') verified?: string,
    @Query('profession') profession?: string,
    @Query('specialty') specialty?: string,
    @Query('city') city?: string,
  ) {
    const q = rawQ.trim().slice(0, 80);
    const f = { verified: verified === 'true', profession, specialty, city };
    if (type === 'people') return { people: await this.search.people(q, f) };
    if (type === 'posts') return { posts: await this.search.postsFor(user, q) };
    if (type === 'groups') return { groups: await this.search.groupsFor(user, q) };
    const [people, postsFound, groupsFound] = await Promise.all([
      this.search.people(q, f),
      this.search.postsFor(user, q),
      q ? this.search.groupsFor(user, q) : Promise.resolve([]),
    ]);
    return { people: people.slice(0, 8), posts: postsFound, groups: groupsFound };
  }
}

@Module({ imports: [PostsModule], controllers: [SearchController], providers: [SearchService] })
export class SearchModule {}
