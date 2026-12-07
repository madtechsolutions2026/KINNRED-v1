import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { APP_CONFIG } from '../../config/config.module';
import type { AppConfig } from '../../config/env.schema';
import {
  hashLowEntropySecret,
  verifyLowEntropySecret,
} from '../../common/crypto/secret-hash';
import { ADMIN_TOKEN_TYPE, type AuthenticatedAdmin } from './admin-auth.guard';

type DurationString = `${number}${'s' | 'm' | 'h' | 'd'}`;

/** A real scrypt hash of a random string: compared against on unknown emails. */
let dummyHash: Promise<string> | null = null;

/**
 * Admin sign-in (D-077): email + password, scrypt-hashed, a short
 * non-refreshable session signed with ADMIN_JWT_SECRET.
 */
@Injectable()
export class AdminAuthService {
  private readonly logger = new Logger(AdminAuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  /** A strong one-time password, shown once to whoever creates/resets an admin. */
  static generatePassword(): string {
    return randomBytes(18).toString('base64url');
  }

  async login(email: string, password: string) {
    const admin = await this.prisma.adminUser.findUnique({ where: { email } });

    // Same work for a known and an unknown email: otherwise response time
    // tells an attacker which emails are admins.
    dummyHash ??= hashLowEntropySecret(randomBytes(16).toString('hex'));
    const ok = await verifyLowEntropySecret(
      password,
      admin?.passwordHash ?? (await dummyHash),
    );

    if (!admin || !ok || !admin.active) {
      this.logger.warn(`Failed admin login for ${email}`);
      throw new UnauthorizedException('Wrong email or password');
    }

    await this.prisma.adminUser.update({
      where: { id: admin.id },
      data: { lastLoginAt: new Date() },
    });

    return {
      accessToken: this.jwt.sign(
        { sub: admin.id, typ: ADMIN_TOKEN_TYPE },
        {
          secret: this.config.ADMIN_JWT_SECRET,
          expiresIn: this.config.ADMIN_SESSION_TTL as DurationString,
        },
      ),
      expiresIn: this.config.ADMIN_SESSION_TTL,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
      },
    };
  }

  async changePassword(
    admin: AuthenticatedAdmin,
    currentPassword: string,
    newPassword: string,
  ) {
    const row = await this.prisma.adminUser.findUniqueOrThrow({
      where: { id: admin.id },
      select: { passwordHash: true },
    });
    if (!(await verifyLowEntropySecret(currentPassword, row.passwordHash))) {
      throw new BadRequestException('Current password is wrong');
    }
    await this.prisma.$transaction([
      this.prisma.adminUser.update({
        where: { id: admin.id },
        data: { passwordHash: await hashLowEntropySecret(newPassword) },
      }),
      this.prisma.adminAuditLog.create({
        data: {
          adminId: admin.id,
          action: 'admin.password_change',
          targetType: 'admin',
          targetId: admin.id,
        },
      }),
    ]);
    return { changed: true };
  }
}
