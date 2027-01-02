import { Injectable, Logger, NotFoundException, BadRequestException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { BlocksService } from '../../common/blocks/blocks.service';
import {
  PhotoAccess,
  VisibilityService,
} from '../../common/visibility/visibility.service';
import { MediaService } from '../media/media.service';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Profile likes (D-091): "who liked my account", behind the logo button.
 *
 * A like is a signal and nothing more. It never unlocks photos — CLAUDE.md
 * 2.1 names the only two ways, both actions the owner takes — and it is
 * hidden in both directions while either person has blocked the other
 * (2.5): a blocked liker disappears from the list and from the count, and a
 * blocked target is "not found", exactly like a missing profile.
 */
@Injectable()
export class LikesService {
  private readonly logger = new Logger(LikesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly blocks: BlocksService,
    private readonly visibility: VisibilityService,
    private readonly media: MediaService,
    private readonly notifications: NotificationsService,
  ) {}

  private async target(userId: string, publicShortId: string) {
    const t = await this.prisma.user.findUnique({
      where: { publicShortId },
      select: { id: true, suspendedAt: true },
    });
    if (!t || t.suspendedAt) throw new NotFoundException('Profile not found');
    if (t.id === userId) throw new BadRequestException('You can’t like your own profile.');
    if (await this.blocks.isBlockedEitherWay(userId, t.id)) {
      throw new NotFoundException('Profile not found');
    }
    return t;
  }

  async like(userId: string, publicShortId: string) {
    const t = await this.target(userId, publicShortId);
    let created = false;
    try {
      await this.prisma.profileLike.create({ data: { likerId: userId, likedId: t.id } });
      created = true;
    } catch (e) {
      // Already liked: liking is idempotent and never notifies twice.
      if ((e as { code?: string }).code !== 'P2002') throw e;
    }
    if (created) {
      await this.notifications.enqueue({
        kind: 'PROFILE_LIKE',
        recipientId: t.id,
        actorId: userId,
      });
    }
    return { liked: true };
  }

  async unlike(userId: string, publicShortId: string) {
    const t = await this.target(userId, publicShortId);
    await this.prisma.profileLike.deleteMany({ where: { likerId: userId, likedId: t.id } });
    return { liked: false };
  }

  async likedByMe(userId: string, targetId: string) {
    const row = await this.prisma.profileLike.findUnique({
      where: { likerId_likedId: { likerId: userId, likedId: targetId } },
      select: { likerId: true },
    });
    return row !== null;
  }

  /** Likes since the list was last opened, leaving out blocked people. */
  async unseenCount(userId: string) {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { likesSeenAt: true },
    });
    const rows = await this.prisma.profileLike.findMany({
      where: {
        likedId: userId,
        ...(me?.likesSeenAt ? { createdAt: { gt: me.likesSeenAt } } : {}),
        liker: { suspendedAt: null },
      },
      select: { likerId: true },
      take: 200,
    });
    const blocked = await this.blocks.blockedIdsAmong(
      userId,
      rows.map((r) => r.likerId),
    );
    return { unseen: rows.filter((r) => !blocked.has(r.likerId)).length };
  }

  /**
   * Who liked me, newest first. Each person's picture follows the Grid rule:
   * their photo only if it is unlocked for me, otherwise an aesthetic.
   * Reading the list marks everything seen.
   */
  async list(userId: string) {
    const me = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { likesSeenAt: true },
    });
    const rows = await this.prisma.profileLike.findMany({
      where: { likedId: userId, liker: { suspendedAt: null } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        likerId: true,
        createdAt: true,
        liker: {
          select: {
            publicShortId: true,
            isVerified: true,
            dateOfBirth: true,
            profile: { select: { displayName: true } },
          },
        },
      },
    });
    const blocked = await this.blocks.blockedIdsAmong(
      userId,
      rows.map((r) => r.likerId),
    );
    const visible = rows.filter((r) => !blocked.has(r.likerId));
    const ids = visible.map((r) => r.likerId);

    const [decisions, mine] = await Promise.all([
      this.visibility.resolveMany(userId, ids),
      this.prisma.profileLike.findMany({
        where: { likerId: userId, likedId: { in: ids } },
        select: { likedId: true },
      }),
    ]);
    const likedBack = new Set(mine.map((m) => m.likedId));
    const avatars = await Promise.all(
      visible.map(async (r) => {
        const d = decisions.get(r.likerId);
        if (d?.access === PhotoAccess.UNLOCKED) {
          const photos = await this.media.listViewablePhotos(r.likerId, PhotoAccess.UNLOCKED);
          if (photos[0] && !photos[0].blurred) return photos[0].url;
        }
        const a = await this.media.listViewableAesthetics(r.likerId, d?.aestheticsVisible ?? false);
        return a[0]?.url ?? null;
      }),
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: { likesSeenAt: new Date() },
    });

    return visible.map((r, i) => ({
      publicShortId: r.liker.publicShortId,
      displayName: r.liker.profile?.displayName ?? null,
      age: ageFrom(r.liker.dateOfBirth),
      isVerified: r.liker.isVerified,
      avatar: avatars[i],
      likedAt: r.createdAt,
      isNew: !me?.likesSeenAt || r.createdAt > me.likesSeenAt,
      likedBack: likedBack.has(r.likerId),
    }));
  }

  /**
   * Profiles I have liked, newest first. Honours symmetric blocks (§2.5) and
   * photo-lock visibility (§2.1) identically to `list()`.
   */
  async listSent(userId: string) {
    const rows = await this.prisma.profileLike.findMany({
      where: { likerId: userId, liked: { suspendedAt: null } },
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: {
        likedId: true,
        createdAt: true,
        liked: {
          select: {
            publicShortId: true,
            isVerified: true,
            dateOfBirth: true,
            profile: { select: { displayName: true } },
          },
        },
      },
    });
    const blocked = await this.blocks.blockedIdsAmong(
      userId,
      rows.map((r) => r.likedId),
    );
    const visible = rows.filter((r) => !blocked.has(r.likedId));
    const ids = visible.map((r) => r.likedId);

    const [decisions, mutual] = await Promise.all([
      this.visibility.resolveMany(userId, ids),
      this.prisma.profileLike.findMany({
        where: { likedId: userId, likerId: { in: ids } },
        select: { likerId: true },
      }),
    ]);
    const likedMeBack = new Set(mutual.map((m) => m.likerId));
    const avatars = await Promise.all(
      visible.map(async (r) => {
        const d = decisions.get(r.likedId);
        if (d?.access === PhotoAccess.UNLOCKED) {
          const photos = await this.media.listViewablePhotos(r.likedId, PhotoAccess.UNLOCKED);
          if (photos[0] && !photos[0].blurred) return photos[0].url;
        }
        const a = await this.media.listViewableAesthetics(r.likedId, d?.aestheticsVisible ?? false);
        return a[0]?.url ?? null;
      }),
    );

    return visible.map((r, i) => ({
      publicShortId: r.liked.publicShortId,
      displayName: r.liked.profile?.displayName ?? null,
      age: ageFrom(r.liked.dateOfBirth),
      isVerified: r.liked.isVerified,
      avatar: avatars[i],
      likedAt: r.createdAt,
      likedBack: likedMeBack.has(r.likedId),
    }));
  }
}

function ageFrom(dob: Date | null): number | null {
  if (!dob) return null;
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}
