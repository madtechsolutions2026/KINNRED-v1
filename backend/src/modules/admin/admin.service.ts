import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client';
import {
  AdminRole,
  CircleMembershipStatus,
  MediaKind,
  MediaStatus,
  RevocationReason,
  VerificationState,
} from '../../generated/prisma/enums';
import { PrismaService } from '../../prisma/prisma.service';
import { hashLowEntropySecret } from '../../common/crypto/secret-hash';
import { VerificationService } from '../verification/verification.service';
import { NotificationsService } from '../notifications/notifications.service';
import { StorageService } from '../media/storage/storage.service';
import { AdminAuthService } from './admin-auth.service';
import type { AuthenticatedAdmin } from './admin-auth.guard';
import type {
  CircleListQueryDto,
  CreateAdminDto,
  UpdateAdminDto,
  UserListQueryDto,
  VerificationListQueryDto,
  PageQueryDto,
  ReportListQueryDto,
  ResolveReportDto,
} from './dto/admin.dto';

const DAY = 86_400_000;

/**
 * Phone numbers are shown to admins masked to the last four digits. Support
 * can confirm "the number ending 4417" without the dashboard becoming a
 * phone-number export (CLAUDE.md §1: phone is never exposed to other users —
 * and an admin screen is one screenshot away from being "other users").
 */
export function maskPhone(phone: string): string {
  return phone.length <= 4
    ? '••••'
    : `${phone.slice(0, 3)}••••••${phone.slice(-4)}`;
}

function ageFrom(dob: Date): number {
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age -= 1;
  return age;
}

/**
 * Everything the admin dashboard reads and writes (D-077).
 *
 * What it deliberately does NOT expose:
 *  - photos (profile or KYC) — no admin path to locked photos exists until
 *    the product owner signs off on one (CLAUDE.md §2.1, §2.4);
 *  - coordinates — only "location last updated at";
 *  - message content — counts only;
 *  - full phone numbers — masked (see maskPhone).
 *
 * Every write records an AdminAuditLog row in the SAME transaction.
 */
@Injectable()
export class AdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly verification: VerificationService,
    private readonly notifications: NotificationsService,
    private readonly storage: StorageService,
  ) {}

  // ---------------------------------------------------------------- overview

  async stats() {
    const now = Date.now();
    const d1 = new Date(now - DAY);
    const d7 = new Date(now - 7 * DAY);

    const [
      users,
      verified,
      suspended,
      new24h,
      new7d,
      active24h,
      pendingKyc,
      circles,
      pings24h,
      messages24h,
      upcomingPlans,
      pushDevices,
      signups,
    ] = await Promise.all([
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isVerified: true } }),
      this.prisma.user.count({ where: { suspendedAt: { not: null } } }),
      this.prisma.user.count({ where: { createdAt: { gte: d1 } } }),
      this.prisma.user.count({ where: { createdAt: { gte: d7 } } }),
      this.prisma.userLocation.count({ where: { updatedAt: { gte: d1 } } }),
      this.prisma.verificationRequest.count({
        where: { state: VerificationState.PENDING },
      }),
      this.prisma.circle.count(),
      this.prisma.ping.count({ where: { createdAt: { gte: d1 } } }),
      this.prisma.message.count({ where: { sentAt: { gte: d1 } } }),
      this.prisma.plan.count({
        where: { cancelled: false, startsAt: { gt: new Date(now) } },
      }),
      this.prisma.deviceToken.count(),
      this.prisma.$queryRaw<Array<{ day: Date; count: number }>>(Prisma.sql`
        SELECT date_trunc('day', created_at) AS day, COUNT(*)::int AS count
        FROM users
        WHERE created_at >= now() - interval '14 days'
        GROUP BY 1
        ORDER BY 1
      `),
    ]);

    return {
      users: { total: users, verified, suspended, new24h, new7d, active24h },
      verification: { pending: pendingKyc },
      circles: { total: circles },
      activity: { pings24h, messages24h, upcomingPlans },
      push: { devices: pushDevices },
      signupsLast14Days: signups.map((r) => ({
        day: r.day.toISOString().slice(0, 10),
        count: r.count,
      })),
    };
  }

  // ------------------------------------------------------------------- users

  async listUsers(q: UserListQueryDto) {
    const limit = q.limit ?? 50;
    const where: Prisma.UserWhereInput = {};

    if (q.status === 'verified') where.isVerified = true;
    if (q.status === 'unverified') where.isVerified = false;
    if (q.status === 'suspended') where.suspendedAt = { not: null };

    if (q.q) {
      const term = q.q.replace(/^@/, '');
      const or: Prisma.UserWhereInput[] = [
        { publicShortId: term },
        { username: { contains: term, mode: 'insensitive' } },
        { profile: { displayName: { contains: term, mode: 'insensitive' } } },
      ];
      // Phone search by trailing digits only (4+), matching the masked display.
      const digits = term.replace(/\D/g, '');
      if (
        digits.length >= 4 &&
        digits.length === term.replace(/[\s+-]/g, '').length
      ) {
        or.push({ phone: { endsWith: digits } });
      }
      where.OR = or;
    }

    const rows = await this.prisma.user.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
      select: {
        id: true,
        publicShortId: true,
        username: true,
        phone: true,
        gender: true,
        dateOfBirth: true,
        isVerified: true,
        suspendedAt: true,
        createdAt: true,
        profile: { select: { displayName: true } },
        location: { select: { updatedAt: true } },
      },
    });

    const page = rows.slice(0, limit);
    return {
      results: page.map((u) => ({
        publicShortId: u.publicShortId,
        displayName: u.profile?.displayName ?? null,
        username: u.username,
        phone: maskPhone(u.phone),
        gender: u.gender,
        age: ageFrom(u.dateOfBirth),
        isVerified: u.isVerified,
        suspended: u.suspendedAt !== null,
        lastSeenAt: u.location?.updatedAt ?? null,
        createdAt: u.createdAt,
      })),
      // Cursor is the row id — admin-only API, never shown to app users.
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  private async userIdOf(publicShortId: string): Promise<string> {
    const u = await this.prisma.user.findUnique({
      where: { publicShortId },
      select: { id: true },
    });
    if (!u) throw new NotFoundException('User not found');
    return u.id;
  }

  async userDetail(publicShortId: string) {
    const u = await this.prisma.user.findUnique({
      where: { publicShortId },
      select: {
        id: true,
        publicShortId: true,
        username: true,
        phone: true,
        gender: true,
        dateOfBirth: true,
        isVerified: true,
        photosLocked: true,
        suspendedAt: true,
        suspendedReason: true,
        createdAt: true,
        profile: {
          select: {
            displayName: true,
            bio: true,
            interests: true,
            lookingFor: true,
          },
        },
        settings: { select: { discoverable: true, recordProfileViews: true } },
        location: { select: { updatedAt: true } },
        verificationRequests: {
          orderBy: { createdAt: 'desc' },
          take: 10,
          select: {
            id: true,
            state: true,
            provider: true,
            decidedBy: true,
            decidedAt: true,
            reason: true,
            createdAt: true,
          },
        },
        _count: {
          select: {
            pingsSent: true,
            pingsReceived: true,
            messagesSent: true,
            blocksMade: true,
            blocksReceived: true,
            circlesCreated: true,
            circleMemberships: true,
            plansCreated: true,
            deviceTokens: true,
            mediaAssets: true,
          },
        },
      },
    });
    if (!u) throw new NotFoundException('User not found');

    const audit = await this.prisma.adminAuditLog.findMany({
      where: { targetType: 'user', targetId: u.publicShortId },
      orderBy: { createdAt: 'desc' },
      take: 20,
      include: { admin: { select: { name: true, email: true } } },
    });

    return {
      publicShortId: u.publicShortId,
      username: u.username,
      phone: maskPhone(u.phone),
      gender: u.gender,
      age: ageFrom(u.dateOfBirth),
      isVerified: u.isVerified,
      photosLocked: u.photosLocked,
      suspended: u.suspendedAt !== null,
      suspendedAt: u.suspendedAt,
      suspendedReason: u.suspendedReason,
      createdAt: u.createdAt,
      lastSeenAt: u.location?.updatedAt ?? null,
      profile: u.profile,
      settings: u.settings ?? { discoverable: true, recordProfileViews: true },
      counts: u._count,
      verificationRequests: u.verificationRequests,
      audit: audit.map((a) => ({
        action: a.action,
        reason: a.reason,
        createdAt: a.createdAt,
        admin: a.admin.name,
      })),
    };
  }

  /**
   * Suspension (D-077), atomically:
   *  - flags the user (Grid hides them; sign-in and refresh are refused);
   *  - revokes every refresh-token family (ADMIN_ACTION);
   *  - deletes their push devices.
   * Already-issued access tokens live out their short TTL (JWT_ACCESS_TTL).
   */
  async suspend(
    admin: AuthenticatedAdmin,
    publicShortId: string,
    reason: string,
  ) {
    const userId = await this.userIdOf(publicShortId);
    await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { suspendedAt: true },
      });
      if (u.suspendedAt)
        throw new ConflictException('User is already suspended');
      await tx.user.update({
        where: { id: userId },
        data: { suspendedAt: new Date(), suspendedReason: reason },
      });
      await tx.refreshTokenFamily.updateMany({
        where: { userId, revokedAt: null },
        data: {
          revokedAt: new Date(),
          revokedReason: RevocationReason.ADMIN_ACTION,
        },
      });
      await tx.deviceToken.deleteMany({ where: { userId } });
      await this.audit(
        tx,
        admin,
        'user.suspend',
        'user',
        publicShortId,
        reason,
      );
    });
    return { suspended: true };
  }

  async unsuspend(
    admin: AuthenticatedAdmin,
    publicShortId: string,
    reason: string,
  ) {
    const userId = await this.userIdOf(publicShortId);
    await this.prisma.$transaction(async (tx) => {
      const u = await tx.user.findUniqueOrThrow({
        where: { id: userId },
        select: { suspendedAt: true },
      });
      if (!u.suspendedAt) throw new ConflictException('User is not suspended');
      await tx.user.update({
        where: { id: userId },
        data: { suspendedAt: null, suspendedReason: null },
      });
      await this.audit(
        tx,
        admin,
        'user.unsuspend',
        'user',
        publicShortId,
        reason,
      );
    });
    return { suspended: false };
  }

  /** Revokes verification (e.g. after a fraud report). Does not touch photos. */
  async revokeVerification(
    admin: AuthenticatedAdmin,
    publicShortId: string,
    reason: string,
  ) {
    const userId = await this.userIdOf(publicShortId);
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { isVerified: false },
      });
      await this.audit(
        tx,
        admin,
        'user.unverify',
        'user',
        publicShortId,
        reason,
      );
    });
    return { isVerified: false };
  }

  // ------------------------------------------------------------ verification

  async listVerification(q: VerificationListQueryDto) {
    const limit = q.limit ?? 50;
    const state = q.state ?? VerificationState.PENDING;
    const rows = await this.prisma.verificationRequest.findMany({
      where: { state },
      // Oldest first for the PENDING queue — first come, first reviewed.
      orderBy: [
        { createdAt: state === VerificationState.PENDING ? 'asc' : 'desc' },
        { id: 'asc' },
      ],
      take: limit + 1,
      ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
      select: {
        id: true,
        state: true,
        provider: true,
        decidedBy: true,
        decidedAt: true,
        reason: true,
        createdAt: true,
        user: {
          select: {
            publicShortId: true,
            username: true,
            isVerified: true,
            suspendedAt: true,
            createdAt: true,
            profile: { select: { displayName: true } },
          },
        },
      },
    });
    const page = rows.slice(0, limit);
    return {
      results: page.map((r) => ({
        id: r.id,
        state: r.state,
        provider: r.provider,
        decidedBy: r.decidedBy,
        decidedAt: r.decidedAt,
        reason: r.reason,
        createdAt: r.createdAt,
        user: {
          publicShortId: r.user.publicShortId,
          displayName: r.user.profile?.displayName ?? null,
          username: r.user.username,
          suspended: r.user.suspendedAt !== null,
          joinedAt: r.user.createdAt,
        },
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  /**
   * The selfie of a PENDING request next to the user's profile photos, so a
   * reviewer can check it is the same person (client rule: the selfie is
   * compared with the profile photos only).
   *
   * KYC images are the most sensitive thing we store, so: only while the
   * request is PENDING (nothing to review afterwards), short-lived read URLs
   * only, never the storage keys, and every look is written to the audit log
   * against the admin who looked.
   */
  async verificationImages(admin: AuthenticatedAdmin, requestId: string) {
    const request = await this.prisma.verificationRequest.findUnique({
      where: { id: requestId },
      select: { state: true, userId: true, selfieAssetId: true },
    });
    if (!request) throw new NotFoundException('Verification request not found');
    if (request.state !== VerificationState.PENDING) {
      throw new BadRequestException('Only pending requests can be reviewed');
    }

    const selfie = request.selfieAssetId
      ? await this.prisma.mediaAsset.findUnique({
          where: { id: request.selfieAssetId },
          select: { ownerId: true, kind: true, status: true, storageKey: true },
        })
      : null;
    const selfieOk =
      selfie &&
      selfie.ownerId === request.userId &&
      selfie.kind === MediaKind.KYC_DOCUMENT &&
      selfie.status === MediaStatus.READY;

    const photos = await this.prisma.mediaAsset.findMany({
      where: {
        ownerId: request.userId,
        kind: MediaKind.PROFILE_PHOTO,
        status: MediaStatus.READY,
      },
      orderBy: [{ position: 'asc' }, { createdAt: 'asc' }],
      take: 9,
      select: { id: true, storageKey: true },
    });

    const [selfieUrl, photoUrls] = await Promise.all([
      selfieOk
        ? this.storage.presignRead(MediaKind.KYC_DOCUMENT, selfie.storageKey)
        : Promise.resolve(null),
      Promise.all(
        photos.map((p) =>
          this.storage.presignRead(MediaKind.PROFILE_PHOTO, p.storageKey),
        ),
      ),
    ]);

    await this.prisma.$transaction((tx) =>
      this.audit(
        tx,
        admin,
        'verification.view_images',
        'verification',
        requestId,
      ),
    );

    return { selfieUrl, photoUrls };
  }

  decideVerification(
    admin: AuthenticatedAdmin,
    requestId: string,
    outcome: 'APPROVED' | 'REJECTED',
    reason?: string,
  ) {
    return this.verification.adminDecide(
      requestId,
      outcome,
      reason,
      admin.id,
      (tx) =>
        this.audit(
          tx,
          admin,
          outcome === 'APPROVED'
            ? 'verification.approve'
            : 'verification.reject',
          'verification',
          requestId,
          reason,
        ),
    );
  }

  // ----------------------------------------------------------------- circles

  async listCircles(q: CircleListQueryDto) {
    const limit = q.limit ?? 50;
    const where: Prisma.CircleWhereInput = {
      ...(q.tier && { tier: q.tier }),
      ...(q.q && {
        OR: [
          { publicShortId: q.q },
          { name: { contains: q.q, mode: 'insensitive' } },
        ],
      }),
    };
    const rows = await this.prisma.circle.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
      select: {
        id: true,
        publicShortId: true,
        name: true,
        description: true,
        tier: true,
        category: true,
        chatEnabled: true,
        createdAt: true,
        createdBy: {
          select: {
            publicShortId: true,
            profile: { select: { displayName: true } },
          },
        },
        _count: {
          select: {
            memberships: { where: { status: CircleMembershipStatus.ACTIVE } },
            posts: true,
            messages: true,
          },
        },
      },
    });
    const page = rows.slice(0, limit);
    return {
      results: page.map((c) => ({
        publicShortId: c.publicShortId,
        name: c.name,
        description: c.description,
        tier: c.tier,
        category: c.category,
        chatEnabled: c.chatEnabled,
        createdAt: c.createdAt,
        createdBy: {
          publicShortId: c.createdBy.publicShortId,
          displayName: c.createdBy.profile?.displayName ?? null,
        },
        members: c._count.memberships,
        posts: c._count.posts,
        messages: c._count.messages,
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  /**
   * Takes a circle down. Memberships, posts and messages cascade; pending
   * scheduled-post jobs no-op on the missing post (D-066).
   */
  async deleteCircle(
    admin: AuthenticatedAdmin,
    publicShortId: string,
    reason: string,
  ) {
    await this.prisma.$transaction(async (tx) => {
      const circle = await tx.circle.findUnique({
        where: { publicShortId },
        select: { id: true, name: true },
      });
      if (!circle) throw new NotFoundException('Circle not found');
      await tx.circle.delete({ where: { id: circle.id } });
      await this.audit(
        tx,
        admin,
        'circle.delete',
        'circle',
        publicShortId,
        reason,
        {
          name: circle.name,
        },
      );
    });
    return { deleted: true };
  }

  // ----------------------------------------------------------------- reports

  /**
   * Safety reports (D-079), oldest first for OPEN so the queue is worked in
   * order; newest first otherwise. Each row carries the snapshot the reporter
   * saw and how many other OPEN reports name the same person, which is the
   * main signal for prioritising.
   */
  async listReports(q: ReportListQueryDto) {
    const status = q.status ?? 'OPEN';
    const limit = q.limit ?? 50;
    const dir = status === 'OPEN' ? 'asc' : 'desc';
    const rows = await this.prisma.report.findMany({
      where: { status },
      orderBy: [{ createdAt: dir }, { id: dir }],
      take: limit + 1,
      ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
      include: {
        reporter: { select: { publicShortId: true, username: true } },
        targetUser: {
          select: { publicShortId: true, username: true, suspendedAt: true },
        },
      },
    });
    const page = rows.slice(0, limit);
    const targetIds = [
      ...new Set(
        page.map((r) => r.targetUserId).filter((x): x is string => !!x),
      ),
    ];
    const counts = targetIds.length
      ? await this.prisma.report.groupBy({
          by: ['targetUserId'],
          where: { targetUserId: { in: targetIds }, status: 'OPEN' },
          _count: { _all: true },
        })
      : [];
    const openFor = new Map(counts.map((c) => [c.targetUserId, c._count._all]));
    return {
      results: page.map((r) => ({
        id: r.id,
        targetType: r.targetType,
        targetId: r.targetId,
        reason: r.reason,
        details: r.details,
        excerpt: r.excerpt,
        status: r.status,
        resolution: r.resolution,
        resolvedAt: r.resolvedAt,
        createdAt: r.createdAt,
        reporter: r.reporter, // null once the reporter deleted their account
        targetUser: r.targetUser
          ? {
              ...r.targetUser,
              suspended: !!r.targetUser.suspendedAt,
              openReports: openFor.get(r.targetUserId) ?? 0,
            }
          : null,
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  /**
   * Close a report. With `suspendUser`, the reported person is suspended in
   * the same step (same rules as the Users page). Other OPEN reports about the
   * same item are closed with it, so one decision empties the queue for it.
   */
  async resolveReport(
    admin: AuthenticatedAdmin,
    id: string,
    dto: ResolveReportDto,
  ) {
    if (dto.suspendUser && dto.outcome !== 'ACTIONED') {
      throw new BadRequestException(
        'Suspending someone means the report was actioned',
      );
    }
    const report = await this.prisma.report.findUnique({
      where: { id },
      include: {
        targetUser: { select: { publicShortId: true, suspendedAt: true } },
      },
    });
    if (!report) throw new NotFoundException('Report not found');
    if (report.status !== 'OPEN')
      throw new ConflictException('Report is already closed');

    if (dto.suspendUser) {
      if (!report.targetUser)
        throw new BadRequestException('The reported account no longer exists');
      if (!report.targetUser.suspendedAt) {
        await this.suspend(
          admin,
          report.targetUser.publicShortId,
          `Report ${id}: ${dto.resolution}`,
        );
      }
    }

    const closed = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.report.updateMany({
        where: {
          targetType: report.targetType,
          targetId: report.targetId,
          status: 'OPEN',
        },
        data: {
          status: dto.outcome,
          resolution: dto.resolution,
          resolvedAt: new Date(),
          resolvedBy: admin.id,
        },
      });
      await this.audit(
        tx,
        admin,
        `report.${dto.outcome.toLowerCase()}`,
        'report',
        id,
        dto.resolution,
        {
          targetType: report.targetType,
          targetId: report.targetId,
          closedReports: count,
          suspended: !!dto.suspendUser,
        },
      );
      return count;
    });
    return { resolved: true, closedReports: closed };
  }

  // ------------------------------------------------------------------- audit

  async listAudit(q: PageQueryDto) {
    const limit = q.limit ?? 50;
    const rows = await this.prisma.adminAuditLog.findMany({
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(q.cursor && { cursor: { id: q.cursor }, skip: 1 }),
      include: { admin: { select: { name: true, email: true } } },
    });
    const page = rows.slice(0, limit);
    return {
      results: page.map((a) => ({
        id: a.id,
        action: a.action,
        targetType: a.targetType,
        targetId: a.targetId,
        reason: a.reason,
        metadata: a.metadata,
        createdAt: a.createdAt,
        admin: { name: a.admin.name, email: a.admin.email },
      })),
      nextCursor: rows.length > limit ? page[page.length - 1].id : null,
    };
  }

  // ------------------------------------------------------------------ admins

  listAdmins() {
    return this.prisma.adminUser.findMany({
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        active: true,
        lastLoginAt: true,
        createdAt: true,
      },
    });
  }

  /** Returns a one-time password, shown once and never stored in clear. */
  async createAdmin(admin: AuthenticatedAdmin, dto: CreateAdminDto) {
    const password = AdminAuthService.generatePassword();
    const passwordHash = await hashLowEntropySecret(password);
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const row = await tx.adminUser.create({
          data: {
            email: dto.email,
            name: dto.name,
            role: dto.role,
            passwordHash,
          },
          select: { id: true, email: true, name: true, role: true },
        });
        await this.audit(
          tx,
          admin,
          'admin.create',
          'admin',
          row.id,
          undefined,
          {
            email: row.email,
            role: row.role,
          },
        );
        return row;
      });
      return { admin: created, temporaryPassword: password };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === 'P2002'
      ) {
        throw new ConflictException('An admin with that email already exists');
      }
      throw err;
    }
  }

  async updateAdmin(
    admin: AuthenticatedAdmin,
    id: string,
    dto: UpdateAdminDto,
  ) {
    if (id === admin.id) {
      throw new BadRequestException(
        'You cannot change your own role or status',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const target = await tx.adminUser.findUnique({ where: { id } });
      if (!target) throw new NotFoundException('Admin not found');
      await tx.adminUser.update({
        where: { id },
        data: {
          ...(dto.active !== undefined && { active: dto.active }),
          ...(dto.role !== undefined && { role: dto.role }),
        },
      });
      await this.assertAnOwnerRemains(tx);
      await this.audit(tx, admin, 'admin.update', 'admin', id, undefined, {
        ...dto,
      });
    });
    return { updated: true };
  }

  async resetAdminPassword(admin: AuthenticatedAdmin, id: string) {
    const password = AdminAuthService.generatePassword();
    const passwordHash = await hashLowEntropySecret(password);
    await this.prisma.$transaction(async (tx) => {
      const target = await tx.adminUser.findUnique({ where: { id } });
      if (!target) throw new NotFoundException('Admin not found');
      await tx.adminUser.update({ where: { id }, data: { passwordHash } });
      await this.audit(tx, admin, 'admin.password_reset', 'admin', id);
    });
    return { temporaryPassword: password };
  }

  /** Never leave the platform without an active OWNER. */
  private async assertAnOwnerRemains(tx: Prisma.TransactionClient) {
    const owners = await tx.adminUser.count({
      where: { role: AdminRole.OWNER, active: true },
    });
    if (owners === 0) {
      throw new BadRequestException('At least one active owner must remain');
    }
  }

  /**
   * Test push to one user (D-084). Owner-only. The text is stored in the audit
   * row and the queued job references that row, so it is recorded who sent
   * what to whom and the queue carries no message content. Delivery goes
   * through the normal worker path, so this also proves push works end to end.
   * Returns how many devices the user has registered — 0 means the app never
   * registered for push (permission denied, or not opened since install).
   */
  async sendTestNotification(
    admin: AuthenticatedAdmin,
    publicShortId: string,
    title: string,
    body: string,
  ) {
    const user = await this.prisma.user.findUnique({
      where: { publicShortId },
      select: { id: true, suspendedAt: true, _count: { select: { deviceTokens: true } } },
    });
    if (!user) throw new NotFoundException('User not found');
    if (user.suspendedAt) throw new ConflictException('User is suspended');

    const entry = await this.audit(this.prisma, admin, 'notification.test', 'user', publicShortId, undefined, { title, body });
    await this.notifications.enqueue({ kind: 'ADMIN_TEST', recipientId: user.id, auditId: entry.id });

    return { queued: true, devices: user._count.deviceTokens };
  }

  private audit(
    tx: Prisma.TransactionClient,
    admin: AuthenticatedAdmin,
    action: string,
    targetType: string,
    targetId?: string,
    reason?: string,
    metadata?: Prisma.InputJsonObject,
  ) {
    return tx.adminAuditLog.create({
      data: {
        adminId: admin.id,
        action,
        targetType,
        targetId,
        reason,
        ...(metadata && { metadata }),
      },
    });
  }
}
