import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { NotFoundException } from '@nestjs/common';
import { UsersService } from './users.service';
import { DeleteAccountDto } from './dto/delete-account.dto';
import { MediaService } from '../media/media.service';

/** Account deletion (D-078). */
function fixture(user: { id: string; publicShortId: string } | null) {
  const prisma = {
    user: {
      findUnique: jest.fn().mockResolvedValue(user),
      delete: jest.fn().mockResolvedValue(user),
    },
  };
  const media = {
    deleteAllForOwner: jest.fn().mockResolvedValue({ objects: 3, failed: 0 }),
  };
  const service = new UsersService(
    prisma as never,
    media as never,
    {} as never,
    {} as never,
  );
  return { prisma, media, service };
}

describe('Account deletion', () => {
  it('removes stored objects first, then the user row', async () => {
    const f = fixture({ id: 'u1', publicShortId: 'abc' });
    const order: string[] = [];
    f.media.deleteAllForOwner.mockImplementation(() => {
      order.push('storage');
      return Promise.resolve({ objects: 3, failed: 0 });
    });
    f.prisma.user.delete.mockImplementation(() => {
      order.push('row');
      return Promise.resolve({});
    });

    await expect(f.service.deleteMyAccount('u1')).resolves.toEqual({
      deleted: true,
    });
    expect(f.media.deleteAllForOwner).toHaveBeenCalledWith('u1');
    expect(f.prisma.user.delete).toHaveBeenCalledWith({ where: { id: 'u1' } });
    expect(order).toEqual(['storage', 'row']);
  });

  it('still deletes the account when some stored objects fail to delete', async () => {
    const f = fixture({ id: 'u1', publicShortId: 'abc' });
    f.media.deleteAllForOwner.mockResolvedValue({ objects: 4, failed: 2 });
    await expect(f.service.deleteMyAccount('u1')).resolves.toEqual({
      deleted: true,
    });
    expect(f.prisma.user.delete).toHaveBeenCalled();
  });

  it('answers not found for an account that is already gone', async () => {
    const f = fixture(null);
    await expect(f.service.deleteMyAccount('gone')).rejects.toBeInstanceOf(
      NotFoundException,
    );
    expect(f.media.deleteAllForOwner).not.toHaveBeenCalled();
    expect(f.prisma.user.delete).not.toHaveBeenCalled();
  });

  it('requires the literal confirmation word', async () => {
    expect(
      await validate(plainToInstance(DeleteAccountDto, { confirm: 'DELETE' })),
    ).toHaveLength(0);
    for (const bad of [{}, { confirm: 'delete' }, { confirm: 'yes' }]) {
      expect(
        await validate(plainToInstance(DeleteAccountDto, bad)),
      ).not.toHaveLength(0);
    }
  });
});

describe('MediaService.deleteAllForOwner', () => {
  it('deletes every original and blurred derivative, and counts failures', async () => {
    const prisma = {
      mediaAsset: {
        findMany: jest.fn().mockResolvedValue([
          { kind: 'PROFILE_PHOTO', storageKey: 'p1', blurredKey: 'p1b' },
          { kind: 'PROFILE_PHOTO', storageKey: 'p2', blurredKey: null },
          { kind: 'KYC_DOCUMENT', storageKey: 'k1', blurredKey: null },
        ]),
      },
    };
    const storage = {
      delete: jest.fn((_kind: string, key: string) =>
        key === 'p2' ? Promise.reject(new Error('boom')) : Promise.resolve(),
      ),
    };
    const media = new MediaService(
      prisma as never,
      storage as never,
      {} as never,
      {} as never,
    );
    await expect(media.deleteAllForOwner('u1')).resolves.toEqual({
      objects: 4,
      failed: 1,
    });
    expect(prisma.mediaAsset.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { ownerId: 'u1' } }),
    );
    expect(storage.delete.mock.calls.map((c) => c[1]).sort()).toEqual([
      'k1',
      'p1',
      'p1b',
      'p2',
    ]);
  });
});
