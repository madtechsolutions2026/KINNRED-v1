import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
  SetMetadata,
  ServiceUnavailableException,
  UnauthorizedException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { PrismaService } from '../../prisma/prisma.service';
import { APP_CONFIG } from '../../config/config.module';
import type { AppConfig } from '../../config/env.schema';
import { AdminRole } from '../../generated/prisma/enums';

export interface AuthenticatedAdmin {
  id: string;
  email: string;
  name: string;
  role: AdminRole;
}

interface RequestWithAdmin extends Request {
  admin?: AuthenticatedAdmin;
}

export interface AdminClaims {
  sub?: string;
  typ?: string;
}

export const ADMIN_TOKEN_TYPE = 'admin';

const ROLES_KEY = 'admin:roles';
/** Restricts a route to the listed roles. Unannotated = any active admin. */
export const AdminRoles = (...roles: AdminRole[]) =>
  SetMetadata(ROLES_KEY, roles);

/** Skips the admin guard (login only). */
const ADMIN_PUBLIC_KEY = 'admin:public';
export const AdminPublic = () => SetMetadata(ADMIN_PUBLIC_KEY, true);

/**
 * Guards every admin route (D-077).
 *
 * Three properties matter:
 *  1. Tokens are verified with ADMIN_JWT_SECRET, never JWT_SECRET, and must
 *     carry `typ: "admin"`. An app access token cannot pass, and an admin
 *     token cannot pass the app's JwtAuthGuard (wrong secret, wrong `typ`).
 *  2. The AdminUser row is RE-READ on every request. Disabling an admin or
 *     changing their role takes effect on their next click, not when their
 *     token expires.
 *  3. Unset ADMIN_JWT_SECRET answers 503 — the dashboard is off, loudly.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
    private readonly reflector: Reflector,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (!this.config.ADMIN_JWT_SECRET) {
      throw new ServiceUnavailableException(
        'Admin dashboard is not configured (ADMIN_JWT_SECRET is unset)',
      );
    }

    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ADMIN_PUBLIC_KEY, targets)) {
      return true;
    }

    const request = context.switchToHttp().getRequest<RequestWithAdmin>();
    const header = request.headers.authorization ?? '';
    const [scheme, token] = header.split(' ');
    if (scheme?.toLowerCase() !== 'bearer' || !token) {
      throw new UnauthorizedException('Missing admin token');
    }

    let claims: AdminClaims;
    try {
      claims = this.jwt.verify<AdminClaims>(token, {
        secret: this.config.ADMIN_JWT_SECRET,
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired admin session');
    }
    if (claims.typ !== ADMIN_TOKEN_TYPE || !claims.sub) {
      throw new UnauthorizedException('Invalid admin session');
    }

    const admin = await this.prisma.adminUser.findUnique({
      where: { id: claims.sub },
      select: { id: true, email: true, name: true, role: true, active: true },
    });
    if (!admin || !admin.active) {
      throw new UnauthorizedException('Admin account is disabled');
    }

    const roles = this.reflector.getAllAndOverride<AdminRole[] | undefined>(
      ROLES_KEY,
      targets,
    );
    if (roles && !roles.includes(admin.role)) {
      throw new ForbiddenException('Your admin role cannot do this');
    }

    request.admin = {
      id: admin.id,
      email: admin.email,
      name: admin.name,
      role: admin.role,
    };
    return true;
  }
}

export const CurrentAdmin = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthenticatedAdmin => {
    const admin = context.switchToHttp().getRequest<RequestWithAdmin>().admin;
    if (!admin) {
      throw new InternalServerErrorException(
        'CurrentAdmin used without AdminAuthGuard',
      );
    }
    return admin;
  },
);
