import { BadRequestException, NotFoundException } from '@nestjs/common';
import { LikesService } from './likes.service';

const ME = 'user-me';
const THEM = 'user-them';

function build(opts: { blocked?: boolean; blockedIds?: string[] } = {}) {
  const prisma = {
    user: {
      findUnique: jest.fn(({ where }: { where: { publicShortId?: string; id?: string } }) =>
        Promise.resolve(
          where.publicShortId === 'THEM'
            ? { id: THEM, suspendedAt: null }
            : where.publicShortId === 'ME'
              ? { id: ME, suspendedAt: null }
              : where.id
                ? { likesSeenAt: null }
                : null,
        ),
      ),
      update: jest.fn().mockResolvedValue({}),
    },
    profileLike: {
      create: jest.fn().mockResolvedValue({}),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      findMany: jest.fn().mockResolvedValue([]),
      findUnique: jest.fn().mockResolvedValue(null),
    },
  };
  const blocks = {
    isBlockedEitherWay: jest.fn().mockResolvedValue(opts.blocked ?? false),
    blockedIdsAmong: jest.fn().mockResolvedValue(new Set(opts.blockedIds ?? [])),
  };
  const visibility = { resolveMany: jest.fn().mockResolvedValue(new Map()) };
  const media = {
    listViewablePhotos: jest.fn().mockResolvedValue([{ url: 'REAL-PHOTO', blurred: false }]),
    listViewableAesthetics: jest.fn().mockResolvedValue([{ url: 'AESTHETIC' }]),
  };
  const notifications = { enqueue: jest.fn().mockResolvedValue(undefined) };
  const service = new LikesService(
    prisma as never,
    blocks as never,
    visibility as never,
    media as never,
    notifications as never,
  );
  return { service, prisma, notifications, media, visibility };
}

describe('LikesService (D-091)', () => {
  it('does not let you like your own profile', async () => {
    const { service } = build();
    await expect(service.like(ME, 'ME')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('answers "not found" for someone you are blocked with', async () => {
    const { service, prisma, notifications } = build({ blocked: true });
    await expect(service.like(ME, 'THEM')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.profileLike.create).not.toHaveBeenCalled();
    expect(notifications.enqueue).not.toHaveBeenCalled();
  });

  it('notifies on a new like, and never again for a repeat like', async () => {
    const { service, prisma, notifications } = build();
    await service.like(ME, 'THEM');
    expect(notifications.enqueue).toHaveBeenCalledWith({
      kind: 'PROFILE_LIKE',
      recipientId: THEM,
      actorId: ME,
    });

    prisma.profileLike.create.mockRejectedValueOnce({ code: 'P2002' });
    await expect(service.like(ME, 'THEM')).resolves.toEqual({ liked: true });
    expect(notifications.enqueue).toHaveBeenCalledTimes(1);
  });

  it('leaves blocked people out of the list and the count', async () => {
    const { service, prisma } = build({ blockedIds: ['user-blocked'] });
    const row = (id: string) => ({
      likerId: id,
      createdAt: new Date(),
      liker: {
        publicShortId: id.toUpperCase(),
        isVerified: false,
        dateOfBirth: new Date('1998-01-01'),
        profile: { displayName: id },
      },
    });
    prisma.profileLike.findMany
      .mockResolvedValueOnce([row('user-ok'), row('user-blocked')]) // likes
      .mockResolvedValueOnce([]); // liked back
    const list = await service.list(ME);
    expect(list.map((l) => l.displayName)).toEqual(['user-ok']);

    prisma.profileLike.findMany.mockResolvedValueOnce([
      { likerId: 'user-ok' },
      { likerId: 'user-blocked' },
    ]);
    await expect(service.unseenCount(ME)).resolves.toEqual({ unseen: 1 });
  });

  it("shows a locked liker's aesthetic, never their photo", async () => {
    const { service, prisma, media, visibility } = build();
    visibility.resolveMany.mockResolvedValue(
      new Map([['user-x', { access: 'BLURRED', aestheticsVisible: true }]]),
    );
    prisma.profileLike.findMany
      .mockResolvedValueOnce([
        {
          likerId: 'user-x',
          createdAt: new Date(),
          liker: {
            publicShortId: 'X',
            isVerified: false,
            dateOfBirth: null,
            profile: { displayName: 'X' },
          },
        },
      ])
      .mockResolvedValueOnce([]);
    const [entry] = await service.list(ME);
    expect(entry.avatar).toBe('AESTHETIC');
    expect(media.listViewablePhotos).not.toHaveBeenCalled();
  });
});
