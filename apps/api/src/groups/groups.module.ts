import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import { AuthUser, CurrentUser, isHcp, Public } from '../common/auth.decorators';
import { authorView, loadAuthors } from '../common/authors';
import { slugify } from '../common/util';
import { Db, InjectDb } from '../db/db.module';
import { groupMembers, groups, specialties, users } from '../db/schema';
import { NotificationsService } from '../platform/notifications.service';

type GroupType = 'PUBLIC' | 'HCP_ONLY' | 'PRIVATE';

/** Groups: Public (anyone), HCP-only (verified HCPs) and Private (invite only). */
@Injectable()
export class GroupsService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly notifications: NotificationsService,
  ) {}

  private select(viewerId: string) {
    return this.db
      .select({
        id: groups.id,
        slug: groups.slug,
        name: groups.name,
        description: groups.description,
        type: groups.type,
        official: groups.official,
        specialty: specialties.name,
        specialtyId: groups.specialtyId,
        memberCount: sql<number>`(select count(*)::int from ${groupMembers} m where m.group_id = ${groups.id})`,
        myRole: sql<'MEMBER' | 'ADMIN' | null>`(select m.role from ${groupMembers} m where m.group_id = ${groups.id} and m.user_id = ${viewerId})`,
      })
      .from(groups)
      .leftJoin(specialties, eq(specialties.id, groups.specialtyId));
  }

  /** Groups the viewer can see: public, HCP-only for HCPs, and private ones they belong to. */
  list(viewer: AuthUser | undefined) {
    const me = viewer?.id ?? '';
    return this.select(me)
      .where(
        sql`(${groups.type} = 'PUBLIC' ${isHcp(viewer) ? sql`or ${groups.type} = 'HCP_ONLY'` : sql``}
          or exists (select 1 from ${groupMembers} m where m.group_id = ${groups.id} and m.user_id = ${me}))`,
      )
      .orderBy(desc(groups.official), asc(groups.name));
  }

  async bySlug(viewer: AuthUser | undefined, slug: string) {
    const [g] = await this.select(viewer?.id ?? '').where(eq(groups.slug, slug)).limit(1);
    if (!g) throw new NotFoundException('Group not found');
    const canSee = g.type === 'PUBLIC' || (g.type === 'HCP_ONLY' && isHcp(viewer)) || g.myRole;
    if (!canSee) {
      // show the name and type so people know why they cannot enter
      return { ...g, description: null, locked: true };
    }
    return { ...g, locked: false };
  }

  async create(user: AuthUser, dto: { name: string; description?: string; type?: GroupType; specialtyId?: string }) {
    const type = dto.type ?? 'PUBLIC';
    if (type === 'HCP_ONLY' && !isHcp(user)) {
      throw new ForbiddenException('Only verified healthcare professionals can create HCP-only groups');
    }
    const slugBase = slugify(dto.name) || 'group';
    let slug = slugBase;
    for (let i = 2; await this.db.query.groups.findFirst({ where: eq(groups.slug, slug) }); i++) slug = `${slugBase}-${i}`;
    const [group] = await this.db
      .insert(groups)
      .values({ slug, name: dto.name.trim(), description: dto.description, type, specialtyId: dto.specialtyId, createdById: user.id })
      .returning();
    await this.db.insert(groupMembers).values({ groupId: group.id, userId: user.id, role: 'ADMIN' });
    return group;
  }

  async join(user: AuthUser, groupId: string) {
    const group = await this.db.query.groups.findFirst({ where: eq(groups.id, groupId) });
    if (!group) throw new NotFoundException();
    if (group.type === 'PRIVATE') throw new ForbiddenException('Private groups are invite-only');
    if (group.type === 'HCP_ONLY' && !isHcp(user)) {
      throw new ForbiddenException('This group is for verified healthcare professionals');
    }
    await this.db.insert(groupMembers).values({ groupId, userId: user.id }).onConflictDoNothing();
    return { joined: true };
  }

  async leave(user: AuthUser, groupId: string) {
    await this.db.delete(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id)));
    return { joined: false };
  }

  private async assertAdmin(user: AuthUser, groupId: string) {
    const me = await this.db.query.groupMembers.findFirst({
      where: and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, user.id)),
    });
    if (me?.role !== 'ADMIN' && user.staffRole !== 'ADMIN') throw new ForbiddenException('Group admins only');
  }

  async members(viewer: AuthUser, groupId: string) {
    const g = await this.db.query.groups.findFirst({ where: eq(groups.id, groupId) });
    if (!g) throw new NotFoundException();
    const rows = await this.db.select().from(groupMembers).where(eq(groupMembers.groupId, groupId)).limit(500);
    const isMember = rows.some((r) => r.userId === viewer.id);
    if (g.type === 'PRIVATE' && !isMember) throw new ForbiddenException('This group is private');
    const people = await loadAuthors(this.db, rows.map((r) => r.userId));
    return rows.map((r) => ({ ...authorView(people, r.userId), groupRole: r.role }));
  }

  /** Group admins add people (the only way into a private group). */
  async invite(user: AuthUser, groupId: string, handle: string) {
    await this.assertAdmin(user, groupId);
    const g = await this.db.query.groups.findFirst({ where: eq(groups.id, groupId) });
    const target = await this.db.query.users.findFirst({ where: eq(users.handle, handle.toLowerCase()) });
    if (!g || !target) throw new NotFoundException('Member not found');
    if (g.type === 'HCP_ONLY' && !isHcp(target)) throw new BadRequestException('This group is for verified HCPs only');
    await this.db.insert(groupMembers).values({ groupId, userId: target.id }).onConflictDoNothing();
    await this.notifications.notify(target.id, { type: 'group.added', title: `You were added to ${g.name}`, link: `/groups/${g.slug}` });
    return { ok: true };
  }

  async removeMember(user: AuthUser, groupId: string, userId: string) {
    await this.assertAdmin(user, groupId);
    await this.db.delete(groupMembers).where(and(eq(groupMembers.groupId, groupId), eq(groupMembers.userId, userId)));
    return { ok: true };
  }
}

class GroupDto {
  @IsString() @Length(3, 80) name: string;
  @IsOptional() @IsString() @MaxLength(600) description?: string;
  @IsOptional() @IsIn(['PUBLIC', 'HCP_ONLY', 'PRIVATE']) type?: GroupType;
  @IsOptional() @IsString() specialtyId?: string;
}
class InviteDto {
  @IsString() handle: string;
}

@Controller('groups')
export class GroupsController {
  constructor(private readonly groups: GroupsService) {}

  @Public() @Get() list(@CurrentUser() user?: AuthUser) {
    return this.groups.list(user);
  }
  @Public() @Get(':slug') one(@CurrentUser() user: AuthUser | undefined, @Param('slug') slug: string) {
    return this.groups.bySlug(user, slug);
  }
  @Post() create(@CurrentUser() user: AuthUser, @Body() dto: GroupDto) {
    return this.groups.create(user, dto);
  }
  @Post(':id/join') @HttpCode(200) join(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.groups.join(user, id);
  }
  @Post(':id/leave') @HttpCode(200) leave(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.groups.leave(user, id);
  }
  @Get(':id/members') members(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.groups.members(user, id);
  }
  @Post(':id/members') @HttpCode(200) invite(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: InviteDto) {
    return this.groups.invite(user, id, dto.handle);
  }
  @Delete(':id/members/:userId') removeMember(@CurrentUser() user: AuthUser, @Param('id') id: string, @Param('userId') userId: string) {
    return this.groups.removeMember(user, id, userId);
  }
}

@Module({ controllers: [GroupsController], providers: [GroupsService], exports: [GroupsService] })
export class GroupsModule {}
