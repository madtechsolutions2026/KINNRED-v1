import { NotificationsDispatcher } from './notifications.dispatcher';
import type { PushMessage } from './notifications.types';

const sentBatch = (send: jest.Mock): PushMessage[] =>
  (send.mock.calls[0] as [PushMessage[]])[0];

function fixture() {
  const prisma = {
    ping: { findUnique: jest.fn().mockResolvedValue({ id: 'ping-1' }) },
    circlePost: { findUnique: jest.fn() },
    circleMembership: { findMany: jest.fn() },
    plan: { findUnique: jest.fn() },
    user: {
      findUnique: jest.fn(
        (args: { select: Record<string, unknown> }): Promise<unknown> =>
          Promise.resolve(
            'suspendedAt' in args.select
              ? { suspendedAt: null }
              : { username: 'asha', profile: { displayName: 'Asha' } },
          ),
      ),
      findMany: jest.fn((args: { where: { id: { in: string[] } } }) =>
        Promise.resolve(args.where.id.in.map((id) => ({ id }))),
      ),
    },
    deviceToken: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ token: 'ExponentPushToken[a]' }]),
      deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
    },
  };
  const blocks = { blockedIdsAmong: jest.fn().mockResolvedValue(new Set()) };
  const provider = {
    name: 'expo',
    send: jest.fn().mockResolvedValue({ invalidTokens: [] as string[] }),
  };
  const dispatcher = new NotificationsDispatcher(
    prisma as never,
    blocks as never,
    provider,
  );
  return { prisma, blocks, provider, dispatcher };
}

describe('NotificationsDispatcher', () => {
  it('never puts message content on the lock screen', async () => {
    const f = fixture();
    await f.dispatcher.dispatch({
      kind: 'MESSAGE_NEW',
      recipientId: 'bob',
      actorId: 'asha',
      pingId: 'ping-1',
    });
    const [msg] = sentBatch(f.provider.send);
    expect(msg.title).toBe('Asha');
    expect(msg.body).toBe('Sent you a message');
    expect(msg.data).toEqual({ type: 'MESSAGE_NEW', pingId: 'ping-1' });
  });

  it('drops a recipient blocked either way with the actor (CLAUDE.md §2.5)', async () => {
    const f = fixture();
    f.blocks.blockedIdsAmong.mockResolvedValue(new Set(['bob']));
    const result = await f.dispatcher.dispatch({
      kind: 'PING_RECEIVED',
      recipientId: 'bob',
      actorId: 'asha',
      pingId: 'ping-1',
    });
    expect(result.sent).toBe(0);
    expect(f.provider.send).not.toHaveBeenCalled();
  });

  it('sends nothing for a suspended actor', async () => {
    const f = fixture();
    f.prisma.user.findUnique.mockResolvedValueOnce({
      username: 'x',
      profile: null,
    });
    f.prisma.user.findUnique.mockResolvedValueOnce({ suspendedAt: new Date() });
    await f.dispatcher.dispatch({
      kind: 'PING_ACCEPTED',
      recipientId: 'bob',
      actorId: 'asha',
      pingId: 'ping-1',
    });
    expect(f.provider.send).not.toHaveBeenCalled();
  });

  it('skips a ping that was withdrawn before delivery', async () => {
    const f = fixture();
    f.prisma.ping.findUnique.mockResolvedValue(null);
    await f.dispatcher.dispatch({
      kind: 'PING_RECEIVED',
      recipientId: 'bob',
      actorId: 'asha',
      pingId: 'gone',
    });
    expect(f.provider.send).not.toHaveBeenCalled();
  });

  it('hides an INCOGNITO circle name and excludes the author', async () => {
    const f = fixture();
    f.prisma.circlePost.findUnique.mockResolvedValue({
      circle: {
        id: 'c1',
        publicShortId: 'CIRC',
        name: 'Secret Club',
        tier: 'INCOGNITO',
      },
    });
    f.prisma.circleMembership.findMany.mockResolvedValue([
      { userId: 'author' },
      { userId: 'm1' },
    ]);
    await f.dispatcher.dispatch({
      kind: 'CIRCLE_POST',
      circleId: 'c1',
      actorId: 'author',
      postId: 'p1',
      reminder: false,
    });
    expect(f.prisma.deviceToken.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: { in: ['m1'] } } }),
    );
    const [msg] = sentBatch(f.provider.send);
    expect(msg.title).toBe('Your circle');
    expect(JSON.stringify(msg)).not.toContain('Secret Club');
  });

  it('prunes tokens the provider reports as unregistered', async () => {
    const f = fixture();
    f.provider.send.mockResolvedValue({
      invalidTokens: ['ExponentPushToken[a]'],
    });
    const result = await f.dispatcher.dispatch({
      kind: 'VERIFICATION_DECIDED',
      recipientId: 'bob',
      approved: true,
    });
    expect(f.prisma.deviceToken.deleteMany).toHaveBeenCalledWith({
      where: { token: { in: ['ExponentPushToken[a]'] } },
    });
    expect(result).toEqual({ sent: 0, pruned: 1 });
  });
});
