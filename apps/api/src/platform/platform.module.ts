import { Global, Module } from '@nestjs/common';
import { MailService } from './mail.service';
import { AuditService, NotificationsService } from './notifications.service';
import { RealtimeGateway } from './realtime.gateway';
import { StorageService } from './storage.service';

@Global()
@Module({
  providers: [MailService, NotificationsService, AuditService, StorageService, RealtimeGateway],
  exports: [MailService, NotificationsService, AuditService, StorageService, RealtimeGateway],
})
export class PlatformModule {}
