import { IsIn, IsNotEmpty, IsOptional, IsString } from 'class-validator';

const DEVICE_PLATFORMS = ['ios', 'android', 'web'] as const;

export class RegisterDeviceDto {
  @IsString()
  @IsNotEmpty()
  deviceToken: string;

  @IsIn(DEVICE_PLATFORMS)
  platform: 'ios' | 'android' | 'web';

  @IsOptional()
  @IsString()
  appVersion?: string;
}

export class UnregisterDeviceDto {
  @IsString()
  @IsNotEmpty()
  deviceToken: string;
}

export class RefreshDeviceDto {
  @IsString()
  @IsNotEmpty()
  deviceToken: string;

  @IsOptional()
  @IsIn(DEVICE_PLATFORMS)
  platform?: 'ios' | 'android' | 'web';

  @IsOptional()
  @IsString()
  appVersion?: string;
}
