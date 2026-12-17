import { ApiProperty } from '@nestjs/swagger';
import { IsEnum, IsString, Length, Matches } from 'class-validator';
import { PushPlatform } from '../../../generated/prisma/enums';

export class RegisterDeviceDto {
  @ApiProperty({ example: 'dKq3...:APA91b...' })
  @IsString()
  @Length(10, 4096)
  // An FCM registration token (D-082), or an Expo token from an app build
  // older than D-082. Rejecting anything else keeps a junk string from being
  // stored and then retried against the push API forever.
  @Matches(/^([A-Za-z0-9_:-]{20,4096}|(ExponentPushToken|ExpoPushToken)\[[A-Za-z0-9_-]+\])$/, {
    message: 'token must be a push token',
  })
  token!: string;

  @ApiProperty({ enum: PushPlatform })
  @IsEnum(PushPlatform)
  platform!: PushPlatform;
}

export class UnregisterDeviceDto {
  @ApiProperty()
  @IsString()
  @Length(10, 4096)
  token!: string;
}
