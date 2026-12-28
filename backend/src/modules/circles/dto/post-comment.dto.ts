import { ApiProperty } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsOptional, IsString, Length } from 'class-validator';

export class CreatePostCommentDto {
  @ApiProperty({ minLength: 1, maxLength: 500 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsString()
  @Length(1, 500)
  body!: string;

  /** D-094: reply to this comment (a reply to a reply joins the same thread). */
  @ApiProperty({ required: false })
  @IsOptional()
  @IsString()
  @Length(1, 40)
  parentId?: string;
}
