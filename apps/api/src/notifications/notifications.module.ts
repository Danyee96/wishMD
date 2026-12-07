import { Body, Controller, Get, Module, Post } from '@nestjs/common';
import { IsArray, IsIn, IsOptional, IsString, Length } from 'class-validator';
import { AuthUser, CurrentUser } from '../common/auth.decorators';
import { Db, InjectDb } from '../db/db.module';
import { reports } from '../db/schema';
import { NotificationsService } from '../platform/notifications.service';

class MarkReadDto {
  @IsOptional() @IsArray() @IsString({ each: true }) ids?: string[];
}

const TARGETS = ['POST', 'COMMENT', 'MESSAGE', 'USER', 'GROUP'] as const;

class ReportDto {
  @IsIn(TARGETS as unknown as string[]) targetType: (typeof TARGETS)[number];
  @IsString() targetId: string;
  @IsString() @Length(3, 500) reason: string;
}

@Controller()
export class NotificationsController {
  constructor(
    private readonly notifications: NotificationsService,
    @InjectDb() private readonly db: Db,
  ) {}

  @Get('notifications')
  async list(@CurrentUser() user: AuthUser) {
    const [items, unread] = await Promise.all([
      this.notifications.list(user.id),
      this.notifications.unreadCount(user.id),
    ]);
    return { items, unread };
  }

  @Post('notifications/read')
  async read(@CurrentUser() user: AuthUser, @Body() dto: MarkReadDto) {
    await this.notifications.markRead(user.id, dto.ids);
    return { ok: true };
  }

  /** Anyone signed in can report content; moderators act on it in the admin console. */
  @Post('reports')
  async report(@CurrentUser() user: AuthUser, @Body() dto: ReportDto) {
    await this.db.insert(reports).values({ ...dto, reporterId: user.id });
    return { ok: true };
  }
}

@Module({ controllers: [NotificationsController] })
export class NotificationsModule {}
