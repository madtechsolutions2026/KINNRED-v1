import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsISO8601,
  IsOptional,
  IsString,
  Length,
} from 'class-validator';

/**
 * What an admin supplies to post in a circle.
 *
 * No `authorId` and no `circleId` in the body — the author is the JWT subject
 * (CLAUDE.md §2.3) and the circle is the path param.
 *
 * `scheduledFor` / `reminderAt` are ISO-8601 instants. Bounds ("in the future",
 * "within CIRCLE_SCHEDULE_MAX_DAYS") are enforced in the service, not here — a
 * DTO cannot see config and a past timestamp is a semantic error, not a
 * malformed one.
 */
export class CreatePostDto {
  @ApiPropertyOptional({
    maxLength: 2200,
    description: 'Caption. May be empty when the post has photos.',
  })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @Length(0, 2200)
  body?: string;

  @ApiPropertyOptional({
    type: [String],
    maxItems: 10,
    description:
      'Ids of READY media assets (kind CIRCLE_POST) uploaded through /media, in display order (D-087).',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @Length(1, 64, { each: true })
  imageIds?: string[];

  @ApiPropertyOptional({
    description:
      'ISO-8601 instant. If in the future, the post is hidden until then.',
    example: '2026-09-15T18:00:00.000Z',
  })
  @IsOptional()
  @IsISO8601()
  scheduledFor?: string;

  @ApiPropertyOptional({
    description: 'ISO-8601 instant. Members are nudged at this time.',
    example: '2026-09-15T17:00:00.000Z',
  })
  @IsOptional()
  @IsISO8601()
  reminderAt?: string;
}
