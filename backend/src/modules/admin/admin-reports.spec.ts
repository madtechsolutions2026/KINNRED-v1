import { BadRequestException, ConflictException } from '@nestjs/common';
import { AdminService } from './admin.service';

const admin = { id: 'adm1', role: 'MODERATOR' } as any;

function setup(report: any) {
  const tx = {
    report: { updateMany: jest.fn().mockResolvedValue({ count: 3 }) },
    adminAuditLog: { create: jest.fn().mockResolvedValue({}) },
  };
  const prisma: any = {
    report: { findUnique: jest.fn().mockResolvedValue(report) },
    $transaction: jest.fn((fn: any) => fn(tx)),
  };
  const svc = new AdminService(prisma, {} as any, {} as any, {} as any);
  const suspend = jest
    .spyOn(svc, 'suspend')
    .mockResolvedValue({ suspended: true });
  return { svc, tx, suspend };
}

const open = {
  id: 'r1',
  status: 'OPEN',
  targetType: 'USER',
  targetId: 'ABC',
  targetUser: { publicShortId: 'ABC', suspendedAt: null },
};

describe('AdminService reports (D-079)', () => {
  it('dismisses and closes every OPEN report on the same item, with an audit row', async () => {
    const { svc, tx, suspend } = setup(open);
    await expect(
      svc.resolveReport(admin, 'r1', {
        outcome: 'DISMISSED',
        resolution: 'not a violation',
      }),
    ).resolves.toEqual({ resolved: true, closedReports: 3 });
    expect(tx.report.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { targetType: 'USER', targetId: 'ABC', status: 'OPEN' },
      }),
    );
    expect(tx.adminAuditLog.create.mock.calls[0][0].data.action).toBe(
      'report.dismissed',
    );
    expect(suspend).not.toHaveBeenCalled();
  });

  it('can suspend the reported person in the same step', async () => {
    const { svc, suspend } = setup(open);
    await svc.resolveReport(admin, 'r1', {
      outcome: 'ACTIONED',
      resolution: 'harassment',
      suspendUser: true,
    });
    expect(suspend).toHaveBeenCalledWith(admin, 'ABC', 'Report r1: harassment');
  });

  it('refuses suspend with a dismissal, and a report already closed', async () => {
    await expect(
      setup(open).svc.resolveReport(admin, 'r1', {
        outcome: 'DISMISSED',
        resolution: 'xxx',
        suspendUser: true,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      setup({ ...open, status: 'ACTIONED' }).svc.resolveReport(admin, 'r1', {
        outcome: 'DISMISSED',
        resolution: 'xxx',
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
