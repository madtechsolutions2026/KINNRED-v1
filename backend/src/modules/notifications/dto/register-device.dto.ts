import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Length, Matches } from 'class-validator';
import { PushPlatform } from '../../../generated/prisma/enums';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]' })
  @IsString()
  @Length(10, 255)
  // Expo tokens only, today. Rejecting anything else keeps a junk string from
  // being stored and then retried against the push API forever.
  @Matches(/^(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\]$/, {
    message: 'token must be an Expo push token',
  })
  token!: string;

  @ApiProperty({ enum: PushPlatform })
  @IsEnum(PushPlatform)
  platform!: PushPlatform;
}

export class UnregisterDeviceDto {
  @ApiProperty()
  @IsString()
  @Length(10, 255)
  token!: string;
}
