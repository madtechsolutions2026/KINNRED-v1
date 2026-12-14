import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEnum,
  IsOptional,
  IsString,
  Length,
  MaxLength,
} from 'class-validator';
import { ReportReason, ReportTarget } from '../../../generated/prisma/enums';

export class CreateReportDto {
  @ApiProperty({ enum: ReportTarget })
  @IsEnum(ReportTarget, {
    message: `targetType must be one of: ${Object.values(ReportTarget).join(', ')}`,
  })
  targetType!: ReportTarget;

  @ApiProperty({
    description:
      'Public short id for USER and CIRCLE; the post or message id for content.',
  })
  @IsString()
  @Length(1, 64)
  targetId!: string;

  @ApiProperty({ enum: ReportReason })
  @IsEnum(ReportReason, {
    message: `reason must be one of: ${Object.values(ReportReason).join(', ')}`,
  })
  reason!: ReportReason;

  @ApiPropertyOptional({
    description:
      "What happened, in the reporter's words. Up to 1000 characters.",
  })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}
