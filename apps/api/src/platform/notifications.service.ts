import { Injectable } from '@nestjs/common';
import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { Db, InjectDb } from '../db/db.module';
import { auditLogs, notifications } from '../db/schema';
import { RealtimeGateway } from './realtime.gateway';

export interface NotifyInput {
  type: string;
  title: string;
  body?: string;
  link?: string;
}

@Injectable()
export class NotificationsService {
  constructor(
    @InjectDb() private readonly db: Db,
    private readonly realtime: RealtimeGateway,
  ) {}

  async notify(userIds: string | string[], input: NotifyInput) {
    const ids = [...new Set(Array.isArray(userIds) ? userIds : [userIds])];
    if (ids.length === 0) return;
    const rows = await this.db
      .insert(notifications)
      .values(ids.map((userId) => ({ userId, ...input })))
      .returning();
    for (const row of rows) this.realtime.emitToUser(row.userId, 'notification:new', row);
  }

  list(userId: string, limit = 30) {
    return this.db
      .select()
      .from(notifications)
      .where(eq(notifications.userId, userId))
      .orderBy(desc(notifications.createdAt))
      .limit(limit);
  }

  async unreadCount(userId: string) {
    const [row] = await this.db
      .select({ n: count() })
      .from(notifications)
      .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
    return row?.n ?? 0;
  }

  async markRead(userId: string, ids?: string[]) {
    const where = ids?.length
      ? and(eq(notifications.userId, userId), inArray(notifications.id, ids))
      : and(eq(notifications.userId, userId), isNull(notifications.readAt));
    await this.db.update(notifications).set({ readAt: new Date() }).where(where);
  }
}

@Injectable()
export class AuditService {
  constructor(@InjectDb() private readonly db: Db) {}

  async log(
    actorId: string | null,
    action: string,
    targetType?: string,
    targetId?: string,
    meta?: Record<string, unknown>,
  ) {
    await this.db.insert(auditLogs).values({ actorId, action, targetType, targetId, meta });
  }
}
