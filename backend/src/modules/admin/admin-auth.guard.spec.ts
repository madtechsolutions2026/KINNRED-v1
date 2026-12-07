import {
  ExecutionContext,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { AdminAuthGuard } from './admin-auth.guard';

const ADMIN_SECRET = 'a'.repeat(48);
const APP_SECRET = 'j'.repeat(48);

function ctx(token?: string, roles?: string[]): ExecutionContext {
  const handler = () => undefined;
  if (roles) Reflect.defineMetadata('admin:roles', roles, handler);
  const req: Record<string, unknown> = {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  };
  return {
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req }),
  } as unknown as ExecutionContext;
}

function fixture(
  row: Record<string, unknown> | null = {
    id: 'adm1',
    email: 'a@x.io',
    name: 'A',
    role: 'MODERATOR',
    active: true,
  },
  secret: string | null = ADMIN_SECRET,
) {
  const jwt = new JwtService({});
  const prisma = {
    adminUser: { findUnique: jest.fn().mockResolvedValue(row) },
  };
  const guard = new AdminAuthGuard(jwt, prisma as never, new Reflector(), {
    ADMIN_JWT_SECRET: secret ?? undefined,
  } as never);
  return { jwt, guard, prisma };
}

describe('AdminAuthGuard (D-077)', () => {
  it('accepts a valid admin session', async () => {
    const f = fixture();
    const token = f.jwt.sign(
      { sub: 'adm1', typ: 'admin' },
      { secret: ADMIN_SECRET },
    );
    await expect(f.guard.canActivate(ctx(token))).resolves.toBe(true);
  });

  it('rejects an app-user access token, even one that claims typ=admin', async () => {
    const f = fixture();
    const appToken = f.jwt.sign(
      { sub: 'adm1', typ: 'admin' },
      { secret: APP_SECRET },
    );
    await expect(f.guard.canActivate(ctx(appToken))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a token of the wrong type', async () => {
    const f = fixture();
    const token = f.jwt.sign(
      { sub: 'adm1', typ: 'access' },
      { secret: ADMIN_SECRET },
    );
    await expect(f.guard.canActivate(ctx(token))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('rejects a disabled admin immediately, despite a valid token', async () => {
    const f = fixture({
      id: 'adm1',
      email: 'a',
      name: 'A',
      role: 'OWNER',
      active: false,
    });
    const token = f.jwt.sign(
      { sub: 'adm1', typ: 'admin' },
      { secret: ADMIN_SECRET },
    );
    await expect(f.guard.canActivate(ctx(token))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });

  it('enforces owner-only routes', async () => {
    const f = fixture();
    const token = f.jwt.sign(
      { sub: 'adm1', typ: 'admin' },
      { secret: ADMIN_SECRET },
    );
    await expect(
      f.guard.canActivate(ctx(token, ['OWNER'])),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('answers 503 when the dashboard is not configured', async () => {
    const f = fixture(undefined, null);
    await expect(f.guard.canActivate(ctx('x'))).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
