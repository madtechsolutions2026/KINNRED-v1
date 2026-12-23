import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { AdminRole } from '../../generated/prisma/enums';
import { AdminDecisionDto } from '../verification/dto/admin-decision.dto';
import {
  AdminAuthGuard,
  AdminPublic,
  AdminRoles,
  CurrentAdmin,
  type AuthenticatedAdmin,
} from './admin-auth.guard';
import { AdminAuthService } from './admin-auth.service';
import { AdminService } from './admin.service';
import {
  AdminLoginDto,
  ChangePasswordDto,
  CircleListQueryDto,
  CreateAdminDto,
  PageQueryDto,
  ReasonDto,
  ReportListQueryDto,
  ResolveReportDto,
  TestNotificationDto,
  UpdateAdminDto,
  UserListQueryDto,
  VerificationListQueryDto,
} from './dto/admin.dto';

/**
 * The admin API (D-077). Mounted at /api/v1/admin.
 *
 * `@Public()` here ONLY opts out of the app-user JwtAuthGuard — it does not
 * make anything public. Every route is behind AdminAuthGuard instead, which
 * verifies an admin session (different secret, different table). Login is the
 * single `@AdminPublic()` route.
 */
@ApiTags('admin')
@ApiBearerAuth()
@Public()
@UseGuards(AdminAuthGuard)
@Controller('admin')
export class AdminController {
  constructor(
    private readonly auth: AdminAuthService,
    private readonly admin: AdminService,
  ) {}

  // ---------------------------------------------------------------- session

  @AdminPublic()
  @Post('auth/login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Admin sign-in (email + password)' })
  login(@Body() dto: AdminLoginDto) {
    return this.auth.login(dto.email, dto.password);
  }

  @Get('me')
  me(@CurrentAdmin() admin: AuthenticatedAdmin) {
    return admin;
  }

  @Post('me/password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  changePassword(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.auth.changePassword(
      admin,
      dto.currentPassword,
      dto.newPassword,
    );
  }

  // --------------------------------------------------------------- overview

  @Get('stats')
  @ApiOperation({ summary: 'Headline numbers for the overview page' })
  stats() {
    return this.admin.stats();
  }

  // ---------------------------------------------------------- notifications

  @Post('notifications/test')
  @HttpCode(HttpStatus.OK)
  @AdminRoles(AdminRole.OWNER)
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send a test push to one user (owners only)' })
  sendTestNotification(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: TestNotificationDto,
  ) {
    return this.admin.sendTestNotification(admin, dto.publicShortId, dto.title, dto.body);
  }

  // ------------------------------------------------------------------ users

  @Get('users')
  listUsers(@Query() q: UserListQueryDto) {
    return this.admin.listUsers(q);
  }

  @Get('users/:shortId')
  userDetail(@Param('shortId') shortId: string) {
    return this.admin.userDetail(shortId);
  }

  @Post('users/:shortId/suspend')
  @HttpCode(HttpStatus.OK)
  suspend(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('shortId') shortId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.admin.suspend(admin, shortId, dto.reason);
  }

  @Post('users/:shortId/unsuspend')
  @HttpCode(HttpStatus.OK)
  unsuspend(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('shortId') shortId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.admin.unsuspend(admin, shortId, dto.reason);
  }

  @Post('users/:shortId/unverify')
  @HttpCode(HttpStatus.OK)
  unverify(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('shortId') shortId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.admin.revokeVerification(admin, shortId, dto.reason);
  }

  // ----------------------------------------------------------- verification

  @Get('verification')
  listVerification(@Query() q: VerificationListQueryDto) {
    return this.admin.listVerification(q);
  }

  @Get('verification/:id/images')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Selfie and profile photos of a PENDING request, for review',
    description:
      'Short-lived read URLs only. Every call is written to the admin audit log.',
  })
  verificationImages(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    return this.admin.verificationImages(admin, id);
  }

  @Post('verification/:id/decide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Approve or reject a PENDING verification request',
    description:
      'Replaces the old shared x-admin-token endpoint. Recorded against the signed-in admin.',
  })
  decide(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() dto: AdminDecisionDto,
  ) {
    return this.admin.decideVerification(admin, id, dto.outcome, dto.reason);
  }

  // ---------------------------------------------------------------- circles

  @Get('circles')
  listCircles(@Query() q: CircleListQueryDto) {
    return this.admin.listCircles(q);
  }

  @Delete('circles/:shortId')
  @HttpCode(HttpStatus.OK)
  deleteCircle(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('shortId') shortId: string,
    @Body() dto: ReasonDto,
  ) {
    return this.admin.deleteCircle(admin, shortId, dto.reason);
  }

  // ---------------------------------------------------------------- reports

  @Get('reports')
  @ApiOperation({ summary: 'Safety reports (D-079); OPEN by default' })
  listReports(@Query() q: ReportListQueryDto) {
    return this.admin.listReports(q);
  }

  @Post('reports/:id/resolve')
  @HttpCode(HttpStatus.OK)
  resolveReport(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() dto: ResolveReportDto,
  ) {
    return this.admin.resolveReport(admin, id, dto);
  }

  // ------------------------------------------------------------------ audit

  @Get('audit')
  listAudit(@Query() q: PageQueryDto) {
    return this.admin.listAudit(q);
  }

  // ----------------------------------------------------- admins (owner only)

  @Get('admins')
  @AdminRoles(AdminRole.OWNER)
  listAdmins() {
    return this.admin.listAdmins();
  }

  @Post('admins')
  @AdminRoles(AdminRole.OWNER)
  createAdmin(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Body() dto: CreateAdminDto,
  ) {
    return this.admin.createAdmin(admin, dto);
  }

  @Patch('admins/:id')
  @AdminRoles(AdminRole.OWNER)
  updateAdmin(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
    @Body() dto: UpdateAdminDto,
  ) {
    return this.admin.updateAdmin(admin, id, dto);
  }

  @Post('admins/:id/reset-password')
  @HttpCode(HttpStatus.OK)
  @AdminRoles(AdminRole.OWNER)
  resetPassword(
    @CurrentAdmin() admin: AuthenticatedAdmin,
    @Param('id') id: string,
  ) {
    return this.admin.resetAdminPassword(admin, id);
  }
}
