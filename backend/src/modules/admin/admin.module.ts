import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { MediaModule } from '../media/media.module';
import { VerificationModule } from '../verification/verification.module';
import { AdminController } from './admin.controller';
import { AdminAuthGuard } from './admin-auth.guard';
import { AdminAuthService } from './admin-auth.service';
import { AdminService } from './admin.service';

/**
 * Admin dashboard API (D-077).
 *
 * Its own JwtModule with NO default secret: every sign/verify passes
 * ADMIN_JWT_SECRET explicitly, so this module can never fall back to the app
 * secret by accident.
 */
@Module({
  imports: [JwtModule.register({}), VerificationModule, MediaModule],
  controllers: [AdminController],
  providers: [AdminAuthGuard, AdminAuthService, AdminService],
})
export class AdminModule {}
