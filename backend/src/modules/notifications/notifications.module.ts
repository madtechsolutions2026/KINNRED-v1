import { Global, Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';

/**
 * S10 API side. Global so pings, circles, plans and verification can enqueue a
 * push without each importing this module — the same treatment as the other
 * cross-cutting services (blocks, visibility, realtime).
 */
@Global()
@Module({
  controllers: [NotificationsController],
  providers: [NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
