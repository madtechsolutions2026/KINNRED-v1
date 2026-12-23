import { Inject, Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BlocksService } from '../../common/blocks/blocks.service';
import {
  CircleMembershipStatus,
  CircleTier,
} from '../../generated/prisma/enums';
import {
  PUSH_PROVIDER,
  type PushProvider,
} from './push/push-provider.interface';
import type { PushJob, PushMessage } from './notifications.types';

/** Text for one push, before it is addressed to devices. */
interface Composed {
  recipientIds: string[];
  actorId: string | null;
  title: string;
  body: string;
  data: Record<string, string>;
}

const MAX_TITLE = 60;
const MAX_BODY = 140;

/**
 * The worker-side half of S10 (D-076): turns a job into device pushes.
 *
 * Every rule is re-applied HERE, at send time, not trusted from enqueue time:
 *   - blocks between actor and recipient (CLAUDE.md §2.5 — "notifications"
 *     is named explicitly as a surface that must honour blocks);
 *   - suspended recipients and suspended actors (D-077);
 *   - the referenced ping / post / plan still existing.
 *
 * ⚠ LOCK-SCREEN RULE: a push is readable by anyone holding the phone. Titles
 * and bodies therefore never carry message text, opening messages, photos or
 * an INCOGNITO circle's name. They say WHO did WHAT, and the app shows the
 * content once unlocked.
 */
@Injectable()
export class NotificationsDispatcher {
  private readonly logger = new Logger(NotificationsDispatcher.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlocksService,
    @Inject(PUSH_PROVIDER) private readonly provider: PushProvider,
  ) {}

  async dispatch(job: PushJob): Promise<{ sent: number; pruned: number }> {
    const composed = await this.compose(job);
    if (!composed) return { sent: 0, pruned: 0 };

    const recipients = await this.deliverableRecipients(composed);
    if (recipients.length === 0) return { sent: 0, pruned: 0 };

    const tokens = await this.prisma.deviceToken.findMany({
      where: { userId: { in: recipients } },
      select: { token: true },
    });
    if (tokens.length === 0) return { sent: 0, pruned: 0 };

    const messages: PushMessage[] = tokens.map(({ token }) => ({
      token,
      title: clip(composed.title, MAX_TITLE),
      body: clip(composed.body, MAX_BODY),
      data: composed.data,
    }));

    const { invalidTokens } = await this.provider.send(messages);

    let pruned = 0;
    if (invalidTokens.length > 0) {
      ({ count: pruned } = await this.prisma.deviceToken.deleteMany({
        where: { token: { in: invalidTokens } },
      }));
    }

    return { sent: messages.length - invalidTokens.length, pruned };
  }

  /** Drops suspended users, and anyone blocked either way with the actor. */
  private async deliverableRecipients(c: Composed): Promise<string[]> {
    const ids = [...new Set(c.recipientIds)].filter((id) => id !== c.actorId);
    if (ids.length === 0) return [];

    if (c.actorId) {
      const actor = await this.prisma.user.findUnique({
        where: { id: c.actorId },
        select: { suspendedAt: true },
      });
      if (!actor || actor.suspendedAt) return [];
    }

    const active = await this.prisma.user.findMany({
      where: { id: { in: ids }, suspendedAt: null },
      select: { id: true },
    });
    let result = active.map((u) => u.id);

    if (c.actorId && result.length > 0) {
      const blocked = await this.blocks.blockedIdsAmong(c.actorId, result);
      result = result.filter((id) => !blocked.has(id));
    }
    return result;
  }

  private async nameOf(userId: string): Promise<string> {
    const u = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { username: true, profile: { select: { displayName: true } } },
    });
    return (
      u?.profile?.displayName?.trim() ||
      (u?.username ? `@${u.username}` : 'Someone')
    );
  }

  private async compose(job: PushJob): Promise<Composed | null> {
    switch (job.kind) {
      case 'PING_RECEIVED':
      case 'PING_ACCEPTED':
      case 'MESSAGE_NEW': {
        const ping = await this.prisma.ping.findUnique({
          where: { id: job.pingId },
          select: { id: true },
        });
        if (!ping) return null; // withdrawn or gone
        const name = await this.nameOf(job.actorId);
        const text = {
          PING_RECEIVED: {
            title: 'New ping',
            body: `${name} wants to connect`,
          },
          PING_ACCEPTED: {
            title: 'Ping accepted',
            body: `${name} accepted your ping — say hi`,
          },
          // Never the message body: lock screens are public (see class doc).
          MESSAGE_NEW: { title: name, body: 'Sent you a message' },
        }[job.kind];
        return {
          recipientIds: [job.recipientId],
          actorId: job.actorId,
          ...text,
          data: { type: job.kind, pingId: job.pingId },
        };
      }

      case 'CIRCLE_POST': {
        const post = await this.prisma.circlePost.findUnique({
          where: { id: job.postId },
          select: {
            circle: {
              select: { id: true, publicShortId: true, name: true, tier: true },
            },
          },
        });
        if (!post) return null; // deleted before delivery (D-066)
        const members = await this.prisma.circleMembership.findMany({
          where: {
            circleId: post.circle.id,
            status: CircleMembershipStatus.ACTIVE,
          },
          select: { userId: true },
        });
        // An INCOGNITO circle's existence is itself private: its name never
        // goes on a lock screen.
        const title =
          post.circle.tier === CircleTier.INCOGNITO
            ? 'Your circle'
            : post.circle.name;
        return {
          recipientIds: members.map((m) => m.userId),
          actorId: job.actorId,
          title,
          body: job.reminder
            ? 'Reminder: a post needs your attention'
            : 'New post',
          data: {
            type: job.reminder ? 'CIRCLE_POST_REMINDER' : 'CIRCLE_POST',
            circleShortId: post.circle.publicShortId,
          },
        };
      }

      case 'PLAN_REQUEST':
      case 'PLAN_DECIDED': {
        const plan = await this.prisma.plan.findUnique({
          where: { id: job.planId },
          select: { publicShortId: true, title: true, cancelled: true },
        });
        if (!plan || plan.cancelled) return null;
        const name = await this.nameOf(job.actorId);
        const text =
          job.kind === 'PLAN_REQUEST'
            ? { title: plan.title, body: `${name} asked to join` }
            : job.accepted
              ? {
                  title: plan.title,
                  body: `${name} approved your request — you're in`,
                }
              : { title: plan.title, body: 'Your request was declined' };
        return {
          recipientIds: [job.recipientId],
          actorId: job.actorId,
          ...text,
          data: { type: job.kind, planShortId: plan.publicShortId },
        };
      }

      case 'PROFILE_LIKE': {
        // Re-checked at send time: an unlike before the push goes out
        // cancels it, so nobody is told about a like that no longer exists.
        const still = await this.prisma.profileLike.findUnique({
          where: {
            likerId_likedId: { likerId: job.actorId, likedId: job.recipientId },
          },
          select: { likerId: true },
        });
        if (!still) return null;
        const name = await this.nameOf(job.actorId);
        return {
          recipientIds: [job.recipientId],
          actorId: job.actorId,
          title: 'New like ❤️',
          body: `${name} liked your profile`,
          data: { type: job.kind },
        };
      }

      case 'VERIFICATION_DECIDED':
        return {
          recipientIds: [job.recipientId],
          actorId: null,
          title: job.approved ? "You're verified" : 'Verification update',
          body: job.approved
            ? 'You can now create Circles.'
            : "Your verification wasn't approved. Open the app for details.",
          data: { type: job.kind },
        };

      case 'ADMIN_TEST': {
        const row = await this.prisma.adminAuditLog.findUnique({
          where: { id: job.auditId },
          select: { action: true, metadata: true },
        });
        const meta = (row?.metadata ?? {}) as { title?: unknown; body?: unknown };
        if (row?.action !== 'notification.test' || typeof meta.title !== 'string' || typeof meta.body !== 'string') {
          this.logger.warn(`ADMIN_TEST push ${job.auditId}: audit row missing or malformed`);
          return null;
        }
        return {
          recipientIds: [job.recipientId],
          actorId: null,
          title: meta.title,
          body: meta.body,
          data: { type: job.kind },
        };
      }

      default: {
        const unknown: never = job;
        this.logger.warn(`Unknown push kind ${JSON.stringify(unknown)}`);
        return null;
      }
    }
  }
}

function clip(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`;
}
