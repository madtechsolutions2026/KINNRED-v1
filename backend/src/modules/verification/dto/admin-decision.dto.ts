import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length } from 'class-validator';

/**
 * Body of POST /admin/verification/:id/decide (D-077). The deciding admin is
 * taken from the admin session, never from the body — the old free-text
 * `actor` field is gone with the shared token it compensated for.
 */
export class AdminDecisionDto {
  @ApiProperty({ enum: ['APPROVED', 'REJECTED'] })
  @IsIn(['APPROVED', 'REJECTED'])
  outcome!: 'APPROVED' | 'REJECTED';

  @ApiPropertyOptional({
    description:
      'Shown to the user on rejection, so a failed attempt is actionable rather than mysterious.',
  })
  @IsOptional()
  @IsString()
  @Length(1, 300)
  reason?: string;
}
