import { Injectable, Logger } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { PrismaService } from '../../prisma/prisma.service';
import { QUEUES } from '../../queue/queue.constants';
import type { PushPlatform } from '../../generated/prisma/enums';
import { PUSH_JOB, type PushJob } from './notifications.types';

/**
 * The API-side half of S10 (D-076).
 *
 * Two jobs: keep the device-token table current, and ENQUEUE pushes. It never
 * calls a push vendor — that happens only in the worker (CLAUDE.md §5).
 *
 * `enqueue` swallows queue errors on purpose. A push is a side effect of the
 * user's action, not part of it: a Redis hiccup must not turn "send message"
 * into a 500 after the message was already written.
 */
/** Which adapter understands a token: Expo's are bracketed, FCM's are not. */
function providerFor(token: string): string {
  return /^(ExponentPushToken|ExpoPushToken)\[/.test(token) ? 'expo' : 'fcm';
}

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUES.NOTIFICATIONS) private readonly queue: Queue,
  ) {}

  /**
   * Registers (or re-registers) this device for the caller.
   *
   * Upsert on the token, which is unique: if the token belonged to another
   * account (someone else signed in on this phone before), it MOVES to the
   * caller. The previous account stops receiving pushes on a device it no
   * longer holds (D-076).
   */
  async registerDevice(userId: string, token: string, platform: PushPlatform) {
    await this.prisma.deviceToken.upsert({
      where: { token },
      create: { userId, token, platform, provider: providerFor(token) },
      update: { userId, platform, lastSeenAt: new Date() },
    });
    return { registered: true };
  }

  /**
   * Removes a token — only if it is the caller's. Someone else's token is a
   * silent no-op rather than an error, so the endpoint cannot be used to test
   * whether a token is registered.
   */
  async unregisterDevice(userId: string, token: string) {
    await this.prisma.deviceToken.deleteMany({ where: { userId, token } });
    return { unregistered: true };
  }

  /** Every device of a user — used on suspension (D-077). */
  async removeAllDevices(userId: string): Promise<number> {
    const { count } = await this.prisma.deviceToken.deleteMany({
      where: { userId },
    });
    return count;
  }

  async enqueue(job: PushJob): Promise<void> {
    try {
      await this.queue.add(PUSH_JOB, job, {
        // At most one retry: a retried batch can re-deliver to the devices
        // that succeeded the first time, and a duplicate push is worse than
        // a missing one for a chat app.
        attempts: 2,
        backoff: { type: 'exponential', delay: 5000 },
      });
    } catch (err) {
      this.logger.warn(
        `Could not enqueue ${job.kind} push: ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
    }
  }
}
