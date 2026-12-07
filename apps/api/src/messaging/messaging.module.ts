import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { IsOptional, IsString, Length } from 'class-validator';
import { and, desc, eq, inArray, lt, ne, or, sql } from 'drizzle-orm';
import { AuthUser, CurrentUser } from '../common/auth.decorators';
import { clampLimit, parseCursor } from '../common/util';
import { Db, InjectDb } from '../db/db.module';
import { blocks, connections, conversationMembers, conversations, files, messages, users } from '../db/schema';
import { RealtimeGateway } from '../platform/realtime.gateway';
import { authorView, loadAuthors } from '../common/authors';
import { NotificationsService } from '../platform/notifications.service';
import { FilesModule, FilesService } from '../files/files.controller';

@Injectable()
export class MessagingService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly realtime: RealtimeGateway,
    private readonly filesService: FilesService,
    private readonly notifications: NotificationsService,
  ) {}

  private async assertMember(userId: string, conversationId: string) {
    const m = await this.db.query.conversationMembers.findFirst({
      where: and(
        eq(conversationMembers.conversationId, conversationId),
        eq(conversationMembers.userId, userId),
      ),
    });
    if (!m) throw new NotFoundException('Conversation not found');
    return m;
  }

  async list(user: AuthUser) {
    const mine = await this.db
      .select({
        id: conversations.id,
        status: conversations.status,
        createdById: conversations.createdById,
        lastMessageAt: conversations.lastMessageAt,
        lastReadAt: conversationMembers.lastReadAt,
        lastMessage: sql<string | null>`(select m.body from ${messages} m where m.conversation_id = ${conversations.id} and m.deleted_at is null order by m.created_at desc limit 1)`,
        unread: sql<number>`(select count(*)::int from ${messages} m where m.conversation_id = ${conversations.id} and m.sender_id <> ${user.id} and (${conversationMembers.lastReadAt} is null or m.created_at > ${conversationMembers.lastReadAt}))`,
      })
      .from(conversationMembers)
      .innerJoin(conversations, eq(conversations.id, conversationMembers.conversationId))
      .where(eq(conversationMembers.userId, user.id))
      .orderBy(desc(conversations.lastMessageAt))
      .limit(100);
    if (mine.length === 0) return [];
    const others = await this.db
      .select({ conversationId: conversationMembers.conversationId, userId: conversationMembers.userId })
      .from(conversationMembers)
      .where(
        and(
          inArray(
            conversationMembers.conversationId,
            mine.map((c) => c.id),
          ),
          ne(conversationMembers.userId, user.id),
        ),
      );
    const authors = await loadAuthors(this.db, others.map((o) => o.userId));
    return mine.map((c) => ({
      ...c,
      /** A request someone else sent me that I have not accepted yet. */
      isRequest: c.status === 'REQUEST' && c.createdById !== user.id,
      with: others
        .filter((o) => o.conversationId === c.id)
        .map((o) => authorView(authors, o.userId)),
    }));
  }

  async messages(user: AuthUser, conversationId: string, cursor?: string, limit?: unknown) {
    await this.assertMember(user.id, conversationId);
    const take = clampLimit(limit, 40, 100);
    const before = parseCursor(cursor);
    const conds = [eq(messages.conversationId, conversationId)];
    if (before) conds.push(lt(messages.createdAt, before));
    const rows = await this.db
      .select()
      .from(messages)
      .where(and(...conds))
      .orderBy(desc(messages.createdAt))
      .limit(take + 1);
    const hasMore = rows.length > take;
    const items = (hasMore ? rows.slice(0, take) : rows).reverse();
    const atts = await this.filesService.views(items.filter((m) => m.fileId && !m.deletedAt).map((m) => m.fileId!));
    const attById = new Map(atts.map((a) => [a.id, a]));
    return {
      items: items.map((m) => ({
        ...m,
        body: m.deletedAt ? 'Message removed' : m.body,
        file: m.fileId && !m.deletedAt ? (attById.get(m.fileId) ?? null) : null,
        mine: m.senderId === user.id,
      })),
      nextCursor: hasMore && items[0] ? `${items[0].createdAt.toISOString()}_${items[0].id}` : null,
    };
  }

  async send(user: AuthUser, conversationId: string, body: string, fileId?: string) {
    await this.assertMember(user.id, conversationId);
    const conv = await this.db.query.conversations.findFirst({ where: eq(conversations.id, conversationId) });
    // replying to a message request accepts it
    if (conv?.status === 'REQUEST' && conv.createdById !== user.id) {
      await this.db.update(conversations).set({ status: 'ACTIVE' }).where(eq(conversations.id, conversationId));
    }
    if (fileId) {
      const f = await this.db.query.files.findFirst({ where: eq(files.id, fileId) });
      if (!f || f.ownerId !== user.id || f.purpose !== 'MESSAGE_ATTACHMENT') {
        throw new BadRequestException('Invalid attachment');
      }
    }
    const [msg] = await this.db
      .insert(messages)
      .values({ conversationId, senderId: user.id, body: body.trim(), fileId })
      .returning();
    const now = new Date();
    await this.db.update(conversations).set({ lastMessageAt: now }).where(eq(conversations.id, conversationId));
    await this.db
      .update(conversationMembers)
      .set({ lastReadAt: now })
      .where(
        and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, user.id)),
      );
    const members = await this.db
      .select({ userId: conversationMembers.userId })
      .from(conversationMembers)
      .where(eq(conversationMembers.conversationId, conversationId));
    const [file] = fileId ? await this.filesService.views([fileId]) : [];
    this.realtime.emitToUsers(
      members.map((m) => m.userId),
      'message:new',
      { ...msg, file: file ?? null, senderName: user.name },
    );
    return { ...msg, file: file ?? null, mine: true };
  }

  async markRead(user: AuthUser, conversationId: string) {
    await this.assertMember(user.id, conversationId);
    await this.db
      .update(conversationMembers)
      .set({ lastReadAt: new Date() })
      .where(
        and(eq(conversationMembers.conversationId, conversationId), eq(conversationMembers.userId, user.id)),
      );
    return { ok: true };
  }

  async accept(user: AuthUser, conversationId: string) {
    await this.assertMember(user.id, conversationId);
    await this.db
      .update(conversations)
      .set({ status: 'ACTIVE' })
      .where(and(eq(conversations.id, conversationId), ne(conversations.createdById, user.id)));
    return { ok: true };
  }

  /**
   * Anyone can message anyone they have not blocked. Between connections the chat opens straight away;
   * otherwise it arrives as a message request the other person accepts (or answers).
   */
  async openDirect(user: AuthUser, otherId: string) {
    if (otherId === user.id) throw new BadRequestException();
    const other = await this.db.query.users.findFirst({ where: eq(users.id, otherId) });
    if (!other || !other.onboardedAt || other.status !== 'ACTIVE') throw new NotFoundException('Member not found');
    const blocked = await this.db.query.blocks.findFirst({
      where: or(
        and(eq(blocks.blockerId, user.id), eq(blocks.blockedId, otherId)),
        and(eq(blocks.blockerId, otherId), eq(blocks.blockedId, user.id)),
      ),
    });
    if (blocked) throw new ForbiddenException('You cannot message this member');

    const existing = await this.db
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          sql`exists(select 1 from ${conversationMembers} a where a.conversation_id = ${conversations.id} and a.user_id = ${user.id})`,
          sql`exists(select 1 from ${conversationMembers} b where b.conversation_id = ${conversations.id} and b.user_id = ${otherId})`,
        ),
      )
      .limit(1);
    if (existing[0]) return { id: existing[0].id };

    const connected = await this.db.query.connections.findFirst({
      where: and(
        eq(connections.status, 'ACCEPTED'),
        or(
          and(eq(connections.requesterId, user.id), eq(connections.addresseeId, otherId)),
          and(eq(connections.requesterId, otherId), eq(connections.addresseeId, user.id)),
        ),
      ),
    });
    const [conv] = await this.db
      .insert(conversations)
      .values({ status: connected ? 'ACTIVE' : 'REQUEST', createdById: user.id })
      .returning();
    await this.db.insert(conversationMembers).values([
      { conversationId: conv.id, userId: user.id },
      { conversationId: conv.id, userId: otherId },
    ]);
    if (!connected) {
      await this.notifications.notify(otherId, {
        type: 'message.request',
        title: `${user.name ?? 'Someone'} sent you a message request`,
        link: `/messages/${conv.id}`,
      });
    }
    return { id: conv.id };
  }
}

class SendDto {
  @IsString() @Length(1, 4000) body: string;
  @IsOptional() @IsString() fileId?: string;
}

class DirectDto {
  @IsString() userId: string;
}

@Controller('conversations')
export class MessagingController {
  constructor(private readonly service: MessagingService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.service.list(user);
  }

  @Post('direct')
  direct(@CurrentUser() user: AuthUser, @Body() dto: DirectDto) {
    return this.service.openDirect(user, dto.userId);
  }

  @Get(':id/messages')
  messages(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Query('cursor') cursor?: string,
  ) {
    return this.service.messages(user, id, cursor);
  }

  @Post(':id/messages')
  send(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SendDto) {
    return this.service.send(user, id, dto.body, dto.fileId);
  }

  @Post(':id/accept')
  accept(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.accept(user, id);
  }

  @Post(':id/read')
  read(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.service.markRead(user, id);
  }
}

@Module({
  imports: [FilesModule],
  controllers: [MessagingController],
  providers: [MessagingService],
  exports: [MessagingService],
})
export class MessagingModule {}
