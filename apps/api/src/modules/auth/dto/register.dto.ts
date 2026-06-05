
import { IsArray, IsEmail, IsOptional, IsString, Length, MinLength } from 'class-validator';

export class RegisterRecoveryQuestionDto {
  @IsString()
  @MinLength(8)
  question: string;

  @IsString()
  @MinLength(2)
  answer: string;
}

export class RegisterDeviceDto {
  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  @IsString()
  installId?: string;

  @IsOptional()
  @IsString()
  deviceFingerprint?: string;

  @IsOptional()
  @IsString()
  os?: string;

  @IsOptional()
  @IsString()
  appVersion?: string;

  @IsOptional()
  @IsString()
  ipRegion?: string;

  @IsOptional()
  biometricEnabled?: boolean;
}

export class RegisterDto {
  @IsEmail()
  email: string;

  @IsString()
  @MinLength(8)
  password: string;

  @IsString()
  phoneNumber: string;

  @IsString()
  @Length(4, 4)
  pin: string;

  @IsString()
  @IsOptional()
  fullName?: string;

  @IsArray()
  recoveryQuestions: RegisterRecoveryQuestionDto[];

  @IsOptional()
  device?: RegisterDeviceDto;
}
