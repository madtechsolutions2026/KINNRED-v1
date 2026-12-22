import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsEnum,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import {
  AdminRole,
  CircleTier,
  ReportStatus,
  VerificationState,
} from '../../../generated/prisma/enums';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class AdminLoginDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty()
  @IsString()
  @Length(1, 200)
  password!: string;
}

export class PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @Length(1, 64)
  cursor?: string;

  @ApiPropertyOptional({ minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}

export class UserListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({
    description:
      'Name, @username, public id, or the last digits of a phone number',
  })
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  q?: string;

  @ApiPropertyOptional({ enum: ['all', 'verified', 'unverified', 'suspended'] })
  @IsOptional()
  @IsIn(['all', 'verified', 'unverified', 'suspended'])
  status?: 'all' | 'verified' | 'unverified' | 'suspended';
}

export class ReasonDto {
  @ApiProperty({ description: 'Why — recorded in the audit log' })
  @Transform(trim)
  @IsString()
  @Length(3, 500)
  reason!: string;
}

export class VerificationListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: VerificationState, default: 'PENDING' })
  @IsOptional()
  @IsEnum(VerificationState)
  state?: VerificationState;
}

export class CircleListQueryDto extends PageQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  q?: string;

  @ApiPropertyOptional({ enum: CircleTier })
  @IsOptional()
  @IsEnum(CircleTier)
  tier?: CircleTier;
}

export class CreateAdminDto {
  @ApiProperty()
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  email!: string;

  @ApiProperty()
  @Transform(trim)
  @IsString()
  @Length(1, 80)
  name!: string;

  @ApiProperty({ enum: AdminRole })
  @IsEnum(AdminRole)
  role!: AdminRole;
}

export class UpdateAdminDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @ApiPropertyOptional({ enum: AdminRole })
  @IsOptional()
  @IsEnum(AdminRole)
  role?: AdminRole;
}

export class ChangePasswordDto {
  @ApiProperty()
  @IsString()
  @Length(1, 200)
  currentPassword!: string;

  @ApiProperty({ minLength: 12 })
  @IsString()
  @Length(12, 200)
  newPassword!: string;
}

export class ReportListQueryDto extends PageQueryDto {
  @ApiPropertyOptional({ enum: ReportStatus, default: 'OPEN' })
  @IsOptional()
  @IsEnum(ReportStatus)
  status?: ReportStatus;
}

export class ResolveReportDto {
  @ApiProperty({ enum: ['ACTIONED', 'DISMISSED'] })
  @IsIn(['ACTIONED', 'DISMISSED'])
  outcome!: 'ACTIONED' | 'DISMISSED';

  @ApiProperty({
    description: 'What was decided and why — recorded in the audit log',
  })
  @Transform(trim)
  @IsString()
  @Length(3, 500)
  resolution!: string;

  @ApiPropertyOptional({
    description:
      'Also suspend the reported person, in the same step. Only with ACTIONED.',
  })
  @IsOptional()
  @IsBoolean()
  suspendUser?: boolean;
}

/** Owner-only test push from the dashboard (D-084). */
export class TestNotificationDto {
  @ApiProperty({ example: 'KVB3CN6DB0', description: "The user's public profile id (Myspace)" })
  @Transform(trim)
  @IsString()
  @Length(4, 32)
  publicShortId!: string;

  @ApiProperty({ example: 'Hello from Kinnred' })
  @Transform(trim)
  @IsString()
  @Length(1, 60)
  title!: string;

  @ApiProperty({ example: 'This is a test notification.' })
  @Transform(trim)
  @IsString()
  @Length(1, 140)
  body!: string;
}
