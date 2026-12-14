import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CircleTier, ReportTarget } from '../../generated/prisma/enums';
import { CreateReportDto } from './dto/create-report.dto';

const EXCERPT_MAX = 500;
const excerpt = (text: string | null | undefined) =>
  text ? text.slice(0, EXCERPT_MAX) : null;

/** What the report is about, resolved from the request. */
interface ResolvedTarget {
  targetUserId: string | null;
  excerpt: string | null;
}

/**
 * Safety reports (D-079).
 *
 * A person can only report what they can actually see. Every lookup below
 * answers "not found" both for an id that does not exist and for one the
 * reporter has no access to (an incognito circle they are not in, a chat they
 * are not part of), so the report endpoint cannot be used to probe for
 * private content.
 *
 * Reporting does not block anyone by itself — the app offers Block next to
 * Report, and BlocksService stays the single place blocks are made.
 */
@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(
    reporterId: string,
    dto: CreateReportDto,
  ): Promise<{ reported: true }> {
    const target = await this.resolve(reporterId, dto.targetType, dto.targetId);

    if (
      target.targetUserId === reporterId &&
      dto.targetType === ReportTarget.USER
    ) {
      throw new BadRequestException('You cannot report yourself');
    }

    // One open report per reporter per item. A second tap is a no-op rather
    // than an error: the reporter's intent is already recorded.
    const existing = await this.prisma.report.findFirst({
      where: {
        reporterId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        status: 'OPEN',
      },
      select: { id: true },
    });
    if (existing) return { reported: true };

    await this.prisma.report.create({
      data: {
        reporterId,
        targetType: dto.targetType,
        targetId: dto.targetId,
        targetUserId: target.targetUserId,
        excerpt: target.excerpt,
        reason: dto.reason,
        details: dto.details?.trim() || null,
      },
    });
    this.logger.log(
      `Report filed: ${dto.targetType} ${dto.targetId} (${dto.reason})`,
    );
    return { reported: true };
  }

  private async resolve(
    reporterId: string,
    type: ReportTarget,
    id: string,
  ): Promise<ResolvedTarget> {
    const notFound = () => new NotFoundException('Nothing to report here');

    switch (type) {
      case ReportTarget.USER: {
        const user = await this.prisma.user.findUnique({
          where: { publicShortId: id },
          select: { id: true, username: true },
        });
        if (!user) throw notFound();
        // §2.5: if THEY blocked the reporter, the reporter must not learn the
        // account exists. (The reporter blocking them is fine — "block and
        // report" is the normal flow, and they already know.)
        const blockedByThem = await this.prisma.block.findFirst({
          where: { blockerId: user.id, blockedId: reporterId },
          select: { id: true },
        });
        if (blockedByThem) throw notFound();
        return { targetUserId: user.id, excerpt: excerpt(user.username) };
      }

      case ReportTarget.CIRCLE: {
        const circle = await this.prisma.circle.findUnique({
          where: { publicShortId: id },
          select: {
            id: true,
            name: true,
            description: true,
            tier: true,
            createdById: true,
          },
        });
        if (!circle) throw notFound();
        if (circle.tier === CircleTier.INCOGNITO)
          await this.requireAnyMembership(reporterId, circle.id, notFound);
        return {
          targetUserId: circle.createdById,
          excerpt: excerpt(
            [circle.name, circle.description].filter(Boolean).join(' — '),
          ),
        };
      }

      case ReportTarget.CIRCLE_POST: {
        const post = await this.prisma.circlePost.findUnique({
          where: { id },
          select: { circleId: true, authorId: true, body: true },
        });
        if (!post) throw notFound();
        await this.requireActiveMember(reporterId, post.circleId, notFound);
        return { targetUserId: post.authorId, excerpt: excerpt(post.body) };
      }

      case ReportTarget.CIRCLE_MESSAGE: {
        const msg = await this.prisma.circleMessage.findUnique({
          where: { id },
          select: { circleId: true, senderId: true, body: true },
        });
        if (!msg) throw notFound();
        await this.requireActiveMember(reporterId, msg.circleId, notFound);
        return { targetUserId: msg.senderId, excerpt: excerpt(msg.body) };
      }

      case ReportTarget.MESSAGE: {
        const msg = await this.prisma.message.findUnique({
          where: { id },
          select: {
            senderId: true,
            body: true,
            ping: { select: { fromId: true, toId: true } },
          },
        });
        if (
          !msg ||
          (msg.ping.fromId !== reporterId && msg.ping.toId !== reporterId)
        )
          throw notFound();
        return { targetUserId: msg.senderId, excerpt: excerpt(msg.body) };
      }

      default:
        throw new BadRequestException('Unknown report target');
    }
  }

  private async requireActiveMember(
    userId: string,
    circleId: string,
    fail: () => Error,
  ) {
    const m = await this.prisma.circleMembership.findFirst({
      where: { userId, circleId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!m) throw fail();
  }

  private async requireAnyMembership(
    userId: string,
    circleId: string,
    fail: () => Error,
  ) {
    const m = await this.prisma.circleMembership.findFirst({
      where: { userId, circleId },
      select: { id: true },
    });
    if (!m) throw fail();
  }
}
