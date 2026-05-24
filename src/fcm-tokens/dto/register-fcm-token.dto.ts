import { IsNotEmpty, IsString } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class RegisterFCMTokenDto {
  @ApiProperty({
    description: 'The FCM token of the device',
    example: 'fcm-token-123',
  })
  @IsString()
  @IsNotEmpty()
  token!: string;
}
