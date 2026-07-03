import { IsEmail, IsOptional, IsString } from 'class-validator';

export class SubscribeAlertDto {
  @IsString()
  userAddress: string;

  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  alertThreshold?: string;
}
