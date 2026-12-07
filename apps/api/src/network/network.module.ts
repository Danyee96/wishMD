import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
} from '@nestjs/common';
import { and, desc, eq, or, sql } from 'drizzle-orm';
import { AuthUser, CurrentUser } from '../common/auth.decorators';
import { authorView, loadAuthors } from '../common/authors';
import { Db, InjectDb } from '../db/db.module';
import { blocks, connections, follows, professionalProfiles, users } from '../db/schema';
import { NotificationsService } from '../platform/notifications.service';
import { ProfilesService } from '../users/users.service';
import { UsersModule } from '../users/users.module';

const pair = (a: string, b: string) =>
  or(
    and(eq(connections.requesterId, a), eq(connections.addresseeId, b)),
    and(eq(connections.requesterId, b), eq(connections.addresseeId, a)),
  );

/** Connections (two-way, need acceptance), follows (one-way) and blocks. */
@Injectable()
export class NetworkService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly notifications: NotificationsService,
    private readonly profiles: ProfilesService,
  ) {}

  private async other(me: AuthUser, id: string) {
    if (id === me.id) throw new BadRequestException('That is you');
    const u = await this.db.query.users.findFirst({ where: and(eq(users.id, id), eq(users.status, 'ACTIVE')) });
    if (!u || !u.onboardedAt) throw new NotFoundException('Member not found');
    const blocked = await this.db.query.blocks.findFirst({
      where: or(
        and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, id)),
        and(eq(blocks.blockerId, id), eq(blocks.blockedId, me.id)),
      ),
    });
    if (blocked) throw new BadRequestException('You cannot connect with this member');
    return u;
  }

  async request(me: AuthUser, id: string) {
    const other = await this.other(me, id);
    const existing = await this.db.query.connections.findFirst({ where: pair(me.id, id) });
    if (existing) {
      // they had already asked me: accept instead
      if (existing.status === 'PENDING' && existing.addresseeId === me.id) return this.accept(me, id);
      return { state: await this.profiles.connectionState(me.id, id) };
    }
    await this.db.insert(connections).values({ requesterId: me.id, addresseeId: id });
    // a connection request also follows them
    await this.db.insert(follows).values({ followerId: me.id, followingId: id }).onConflictDoNothing();
    await this.notifications.notify(other.id, {
      type: 'connection.request',
      title: `${me.name ?? 'Someone'} wants to connect`,
      link: '/network',
    });
    return { state: 'PENDING_OUT' };
  }

  async accept(me: AuthUser, id: string) {
    const row = await this.db.query.connections.findFirst({
      where: and(eq(connections.requesterId, id), eq(connections.addresseeId, me.id), eq(connections.status, 'PENDING')),
    });
    if (!row) throw new NotFoundException('No request from this member');
    await this.db
      .update(connections)
      .set({ status: 'ACCEPTED', respondedAt: new Date() })
      .where(and(eq(connections.requesterId, id), eq(connections.addresseeId, me.id)));
    await this.db.insert(follows).values({ followerId: me.id, followingId: id }).onConflictDoNothing();
    await this.notifications.notify(id, {
      type: 'connection.accepted',
      title: `${me.name ?? 'Someone'} accepted your request`,
      link: me.handle ? `/in/${me.handle}` : '/network',
    });
    return { state: 'CONNECTED' };
  }

  /** Withdraw, decline or remove — whichever applies. */
  async remove(me: AuthUser, id: string) {
    await this.db.delete(connections).where(pair(me.id, id));
    return { state: 'NONE' };
  }

  async list(me: AuthUser) {
    const rows = await this.db
      .select()
      .from(connections)
      .where(and(eq(connections.status, 'ACCEPTED'), or(eq(connections.requesterId, me.id), eq(connections.addresseeId, me.id))))
      .orderBy(desc(connections.respondedAt))
      .limit(500);
    const ids = rows.map((r) => (r.requesterId === me.id ? r.addresseeId : r.requesterId));
    const people = await loadAuthors(this.db, ids);
    return ids.map((id, i) => ({ ...authorView(people, id), since: rows[i].respondedAt }));
  }

  async requests(me: AuthUser) {
    const rows = await this.db
      .select()
      .from(connections)
      .where(and(eq(connections.status, 'PENDING'), or(eq(connections.requesterId, me.id), eq(connections.addresseeId, me.id))))
      .orderBy(desc(connections.createdAt))
      .limit(200);
    const people = await loadAuthors(this.db, rows.flatMap((r) => [r.requesterId, r.addresseeId]));
    return {
      incoming: rows.filter((r) => r.addresseeId === me.id).map((r) => ({ ...authorView(people, r.requesterId), at: r.createdAt })),
      outgoing: rows.filter((r) => r.requesterId === me.id).map((r) => ({ ...authorView(people, r.addresseeId), at: r.createdAt })),
    };
  }

  async follow(me: AuthUser, id: string) {
    await this.other(me, id);
    const inserted = await this.db
      .insert(follows)
      .values({ followerId: me.id, followingId: id })
      .onConflictDoNothing()
      .returning();
    if (inserted.length) {
      await this.notifications.notify(id, {
        type: 'follow.new',
        title: `${me.name ?? 'Someone'} started following you`,
        link: me.handle ? `/in/${me.handle}` : undefined,
      });
    }
    return { following: true };
  }

  async unfollow(me: AuthUser, id: string) {
    await this.db.delete(follows).where(and(eq(follows.followerId, me.id), eq(follows.followingId, id)));
    return { following: false };
  }

  async block(me: AuthUser, id: string) {
    if (id === me.id) throw new BadRequestException();
    await this.db.insert(blocks).values({ blockerId: me.id, blockedId: id }).onConflictDoNothing();
    await this.db.delete(connections).where(pair(me.id, id));
    await this.db
      .delete(follows)
      .where(or(and(eq(follows.followerId, me.id), eq(follows.followingId, id)), and(eq(follows.followerId, id), eq(follows.followingId, me.id))));
    return { blocked: true };
  }

  async unblock(me: AuthUser, id: string) {
    await this.db.delete(blocks).where(and(eq(blocks.blockerId, me.id), eq(blocks.blockedId, id)));
    return { blocked: false };
  }

  /** People you may know: shared connections first, then same specialty, then same city. */
  async suggestions(me: AuthUser) {
    const rows = await this.db
      .select({
        id: users.id,
        score: sql<number>`(
          (select count(*) from ${connections} a join ${connections} b
             on (case when a.requester_id = ${me.id} then a.addressee_id else a.requester_id end)
              = (case when b.requester_id = ${users.id} then b.addressee_id else b.requester_id end)
           where a.status = 'ACCEPTED' and b.status = 'ACCEPTED'
             and (a.requester_id = ${me.id} or a.addressee_id = ${me.id})
             and (b.requester_id = ${users.id} or b.addressee_id = ${users.id})) * 3
          + (case when ${me.specialtyId ?? ''} <> '' and ${professionalProfiles.specialtyId} = ${me.specialtyId ?? ''} then 2 else 0 end)
          + (case when ${me.city ?? ''} <> '' and lower(${users.city}) = lower(${me.city ?? ''}) then 1 else 0 end)
          + (case when ${professionalProfiles.verified} then 1 else 0 end)
        )::int`,
      })
      .from(users)
      .leftJoin(professionalProfiles, eq(professionalProfiles.userId, users.id))
      .where(
        and(
          sql`${users.id} <> ${me.id}`,
          eq(users.status, 'ACTIVE'),
          sql`${users.onboardedAt} is not null`,
          sql`not exists (select 1 from ${connections} c where (c.requester_id = ${me.id} and c.addressee_id = ${users.id}) or (c.addressee_id = ${me.id} and c.requester_id = ${users.id}))`,
          sql`not exists (select 1 from ${blocks} b where (b.blocker_id = ${me.id} and b.blocked_id = ${users.id}) or (b.blocked_id = ${me.id} and b.blocker_id = ${users.id}))`,
        ),
      )
      .orderBy(sql`2 desc`, desc(users.createdAt))
      .limit(12);
    const people = await loadAuthors(this.db, rows.map((r) => r.id));
    return rows.map((r) => authorView(people, r.id));
  }
}

@Controller('network')
export class NetworkController {
  constructor(private readonly network: NetworkService) {}

  @Get('connections') list(@CurrentUser() me: AuthUser) {
    return this.network.list(me);
  }
  @Get('requests') requests(@CurrentUser() me: AuthUser) {
    return this.network.requests(me);
  }
  @Get('suggestions') suggestions(@CurrentUser() me: AuthUser) {
    return this.network.suggestions(me);
  }
  @Post('connect/:id') @HttpCode(200) connect(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.request(me, id);
  }
  @Post('connect/:id/accept') @HttpCode(200) accept(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.accept(me, id);
  }
  @Delete('connect/:id') remove(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.remove(me, id);
  }
  @Post('follow/:id') @HttpCode(200) follow(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.follow(me, id);
  }
  @Delete('follow/:id') unfollow(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.unfollow(me, id);
  }
  @Post('block/:id') @HttpCode(200) block(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.block(me, id);
  }
  @Delete('block/:id') unblock(@CurrentUser() me: AuthUser, @Param('id') id: string) {
    return this.network.unblock(me, id);
  }
}

@Module({
  imports: [UsersModule],
  controllers: [NetworkController],
  providers: [NetworkService],
})
export class NetworkModule {}
