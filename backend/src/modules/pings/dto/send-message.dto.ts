import { IsOptional, IsString, Length, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';

/** Text, a photo, or both (D-091). The service rejects a message with neither. */
export class SendMessageDto {
  @ApiPropertyOptional({ maxLength: 2000 })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim() : value,
  )
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  body?: string;

  @ApiPropertyOptional({
    description: 'A READY media asset of kind CHAT_IMAGE uploaded through /media.',
  })
  @IsOptional()
  @IsString()
  @Length(1, 64)
  imageId?: string;
}
