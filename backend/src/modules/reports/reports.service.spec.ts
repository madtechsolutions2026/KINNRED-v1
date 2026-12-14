import 'reflect-metadata';
import { BadRequestException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { ReportsService } from './reports.service';
import { CreateReportDto } from './dto/create-report.dto';

const ME = 'user-me';
const OTHER = 'user-other';

function makePrisma(overrides: Record<string, any> = {}) {
  return {
    user: { findUnique: jest.fn() },
    circle: { findUnique: jest.fn() },
    circlePost: { findUnique: jest.fn() },
    circleMessage: { findUnique: jest.fn() },
    message: { findUnique: jest.fn() },
    circleMembership: { findFirst: jest.fn() },
    block: { findFirst: jest.fn().mockResolvedValue(null) },
    report: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({}),
    },
    ...overrides,
  } as any;
}

describe('ReportsService (D-079)', () => {
  it('reports a user and snapshots their username', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({
      id: OTHER,
      username: 'spammer',
    });
    const svc = new ReportsService(prisma);
    await expect(
      svc.create(ME, {
        targetType: 'USER',
        targetId: 'ABC123',
        reason: 'SPAM',
        details: '  sends links ',
      } as any),
    ).resolves.toEqual({ reported: true });
    expect(prisma.report.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        reporterId: ME,
        targetUserId: OTHER,
        excerpt: 'spammer',
        details: 'sends links',
      }),
    });
  });

  it('looks like "no such user" when the target has blocked the reporter (§2.5)', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: OTHER, username: 'x' });
    prisma.block.findFirst.mockResolvedValue({ id: 'b1' });
    await expect(
      new ReportsService(prisma).create(ME, {
        targetType: 'USER',
        targetId: 'X',
        reason: 'SPAM',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.block.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { blockerId: OTHER, blockedId: ME } }),
    );
  });

  it('refuses to let someone report themselves', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: ME, username: 'me' });
    await expect(
      new ReportsService(prisma).create(ME, {
        targetType: 'USER',
        targetId: 'X',
        reason: 'SPAM',
      } as any),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('does not file a second OPEN report for the same item', async () => {
    const prisma = makePrisma();
    prisma.user.findUnique.mockResolvedValue({ id: OTHER, username: 'x' });
    prisma.report.findFirst.mockResolvedValue({ id: 'r1' });
    await new ReportsService(prisma).create(ME, {
      targetType: 'USER',
      targetId: 'X',
      reason: 'SPAM',
    } as any);
    expect(prisma.report.create).not.toHaveBeenCalled();
  });

  it('hides an incognito circle from someone who is not in it', async () => {
    const prisma = makePrisma();
    prisma.circle.findUnique.mockResolvedValue({
      id: 'c1',
      name: 'n',
      tier: 'INCOGNITO',
      createdById: OTHER,
    });
    prisma.circleMembership.findFirst.mockResolvedValue(null);
    await expect(
      new ReportsService(prisma).create(ME, {
        targetType: 'CIRCLE',
        targetId: 'C1',
        reason: 'INAPPROPRIATE',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('lets an active member report a circle post, blamed on its author', async () => {
    const prisma = makePrisma();
    prisma.circlePost.findUnique.mockResolvedValue({
      circleId: 'c1',
      authorId: OTHER,
      body: 'x'.repeat(900),
    });
    prisma.circleMembership.findFirst.mockResolvedValue({ id: 'm1' });
    await new ReportsService(prisma).create(ME, {
      targetType: 'CIRCLE_POST',
      targetId: 'p1',
      reason: 'HARASSMENT',
    } as any);
    const data = prisma.report.create.mock.calls[0][0].data;
    expect(data.targetUserId).toBe(OTHER);
    expect(data.excerpt).toHaveLength(500);
    expect(prisma.circleMembership.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { userId: ME, circleId: 'c1', status: 'ACTIVE' },
      }),
    );
  });

  it('refuses a circle post to a non-member', async () => {
    const prisma = makePrisma();
    prisma.circlePost.findUnique.mockResolvedValue({
      circleId: 'c1',
      authorId: OTHER,
      body: 'x',
    });
    prisma.circleMembership.findFirst.mockResolvedValue(null);
    await expect(
      new ReportsService(prisma).create(ME, {
        targetType: 'CIRCLE_POST',
        targetId: 'p1',
        reason: 'SPAM',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('only lets the two people in a chat report its messages', async () => {
    const prisma = makePrisma();
    prisma.message.findUnique.mockResolvedValue({
      senderId: OTHER,
      body: 'hi',
      ping: { fromId: OTHER, toId: 'third' },
    });
    await expect(
      new ReportsService(prisma).create(ME, {
        targetType: 'MESSAGE',
        targetId: 'm1',
        reason: 'SPAM',
      } as any),
    ).rejects.toBeInstanceOf(NotFoundException);

    prisma.message.findUnique.mockResolvedValue({
      senderId: OTHER,
      body: 'hi',
      ping: { fromId: OTHER, toId: ME },
    });
    await expect(
      new ReportsService(prisma).create(ME, {
        targetType: 'MESSAGE',
        targetId: 'm1',
        reason: 'SPAM',
      } as any),
    ).resolves.toEqual({ reported: true });
  });

  it('validates the request body', async () => {
    const bad = await validate(
      plainToInstance(CreateReportDto, {
        targetType: 'POST',
        targetId: '',
        reason: 'MEAN',
      }),
    );
    expect(bad.map((e) => e.property).sort()).toEqual([
      'reason',
      'targetId',
      'targetType',
    ]);
    const ok = await validate(
      plainToInstance(CreateReportDto, {
        targetType: 'USER',
        targetId: 'A1',
        reason: 'OTHER',
      }),
    );
    expect(ok).toHaveLength(0);
  });
});
