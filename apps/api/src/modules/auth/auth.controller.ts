import { Body, Controller, ForbiddenException, Get, Param, Post, Query, Req } from '@nestjs/common';
import { IsArray, IsBoolean, IsEmail, IsOptional, IsString, Length, MinLength } from 'class-validator';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import { ProtectedAction } from '../../common/decorators/protected-action.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { AuthService, type AuthDeviceInput } from './auth.service';
import { RegisterDeviceDto, RegisterDto, RegisterRecoveryQuestionDto } from './dto/register.dto';

class LoginDto {
  @IsEmail()
  email: string;

  @IsString()
  password: string;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  device?: RegisterDeviceDto;
}

class RefreshDto {
  @IsString()
  refreshToken: string;

  @IsOptional()
  @IsString()
  deviceId?: string;

  @IsOptional()
  device?: RegisterDeviceDto;
}

class OtpRequestDto {
  @IsEmail()
  email: string;

  @IsOptional()
  @IsString()
  purpose?: string;
}

class OtpVerifyDto extends OtpRequestDto {
  @IsString()
  @MinLength(4)
  code: string;
}

class RecoveryStartDto {
  @IsEmail()
  email: string;
}

class RecoveryAnswerDto {
  @IsOptional()
  @IsString()
  questionId?: string;

  @IsOptional()
  @IsString()
  question?: string;

  @IsString()
  answer: string;
}

class RecoveryCompleteDto {
  @IsEmail()
  email: string;

  @IsString()
  @Length(4, 4)
  pin: string;

  @IsString()
  @MinLength(8)
  newPassword: string;

  @IsArray()
  answers: RecoveryAnswerDto[];

  @IsOptional()
  device?: RegisterDeviceDto;
}

class PinVerifyDto {
  @IsString()
  @Length(4, 4)
  pin: string;

  @IsOptional()
  @IsString()
  purpose?: string;
}

class BiometricPreferenceDto {
  @IsBoolean()
  enabled: boolean;

  @IsOptional()
  device?: RegisterDeviceDto;
}

class RecoveryCredentialUpdateDto {
  @IsArray()
  recoveryQuestions: RegisterRecoveryQuestionDto[];
}

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('register')
  register(@Body() body: RegisterDto, @Req() request: any) {
    return this.authService.register({
      ...body,
      device: this.withRequestDeviceMetadata(body.device, request),
    });
  }

  @Public()
  @Post('login')
  login(@Body() body: LoginDto, @Req() request: any) {
    return this.authService.login({
      ...body,
      device: this.withRequestDeviceMetadata(
        {
          ...body.device,
          deviceId: body.device?.deviceId ?? body.deviceId,
        },
        request,
      ),
    });
  }

  @Public()
  @Post('refresh')
  refresh(@Body() body: RefreshDto, @Req() request: any) {
    return this.authService.refresh(
      body.refreshToken,
      this.withRequestDeviceMetadata(
        {
          ...body.device,
          deviceId: body.device?.deviceId ?? body.deviceId,
        },
        request,
      ),
    );
  }

  @Public()
  @Post('logout')
  logout(@Body() body: RefreshDto) {
    return this.authService.logout(body.refreshToken);
  }

  @Get('users/:userId/sessions')
  listSessions(@Param('userId') userId: string, @CurrentUser() currentUser?: RequestUser) {
    this.assertCanManageUser(userId, currentUser);
    return this.authService.listDeviceSessions(userId);
  }

  @Post('users/:userId/sessions/revoke')
  revokeSessions(
    @Param('userId') userId: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query('deviceId') deviceId?: string,
  ) {
    this.assertCanManageUser(userId, currentUser);
    return this.authService.revokeDeviceSessions(userId, deviceId);
  }

  @Public()
  @Post('email/verify')
  verifyEmail(@Body() body: { token: string }) {
    return this.authService.verifyEmail(body?.token);
  }

  @Public()
  @Post('password/forgot')
  forgotPassword(@Body() body: { email: string }) {
    return this.authService.requestPasswordReset(body?.email);
  }

  @Public()
  @Post('password/reset')
  resetPassword(@Body() body: { token: string; password: string }) {
    return this.authService.resetPassword(body?.token, body?.password);
  }

  @Public()
  @Post('otp/request')
  requestOtp(@Body() body: OtpRequestDto) {
    return this.authService.requestOtp(body.email, body.purpose);
  }

  @Public()
  @Post('otp/verify')
  verifyOtp(@Body() body: OtpVerifyDto) {
    return this.authService.verifyOtp(body.email, body.code, body.purpose);
  }

  @Public()
  @Post('recovery/start')
  startRecovery(@Body() body: RecoveryStartDto) {
    return this.authService.startPasswordRecovery(body.email);
  }

  @Public()
  @Post('recovery/complete')
  completeRecovery(@Body() body: RecoveryCompleteDto, @Req() request: any) {
    return this.authService.completePasswordRecovery({
      ...body,
      device: this.withRequestDeviceMetadata(body.device, request),
    });
  }

  @Post('pin/verify')
  verifyPin(@Body() body: PinVerifyDto, @CurrentUser() currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('PIN verification requires a signed-in user.');
    }

    return this.authService.verifyPinForUser(currentUser.id, body.pin, {
      purpose: body.purpose,
      sessionId: currentUser.sessionId,
    });
  }

  @Post('devices/biometric')
  updateBiometricPreference(
    @Body() body: BiometricPreferenceDto,
    @CurrentUser() currentUser?: RequestUser,
    @Req() request?: any,
  ) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Biometric preference requires a signed-in user.');
    }

    return this.authService.setBiometricPreference(
      currentUser.id,
      currentUser.sessionId,
      Boolean(body.enabled),
      this.withRequestDeviceMetadata(
        {
          ...body.device,
          deviceId: body.device?.deviceId ?? currentUser.deviceId,
          biometricEnabled: Boolean(body.enabled),
        },
        request,
      ),
    );
  }

  @Get('trusted-devices')
  listTrustedDevices(@CurrentUser() currentUser?: RequestUser) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Trusted devices require a signed-in user.');
    }

    return this.authService.listTrustedDevices(currentUser.id);
  }

  @Post('trusted-devices/:trustedDeviceId/revoke')
  revokeTrustedDevice(
    @Param('trustedDeviceId') trustedDeviceId: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Trusted devices require a signed-in user.');
    }

    return this.authService.revokeTrustedDevice(currentUser.id, trustedDeviceId);
  }

  @ProtectedAction({ purpose: 'recovery_credentials' })
  @Post('recovery-credentials')
  updateRecoveryCredentials(
    @Body() body: RecoveryCredentialUpdateDto,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    if (!currentUser?.id) {
      throw new ForbiddenException('Recovery credentials require a signed-in user.');
    }

    return this.authService.updateRecoveryCredentials(currentUser.id, body);
  }

  private assertCanManageUser(userId: string, currentUser?: RequestUser) {
    if (currentUser?.id === userId || canManageSecurity(currentUser?.role)) {
      return;
    }

    throw new ForbiddenException('You do not have access to this user resource.');
  }

  private withRequestDeviceMetadata(device: AuthDeviceInput | undefined, request: any): AuthDeviceInput {
    return {
      ...(device || {}),
      ipAddress: device?.ipAddress ?? this.ipAddress(request),
      ipRegion:
        device?.ipRegion ??
        this.header(request, 'x-lifenest-ip-region') ??
        this.header(request, 'cf-ipcountry'),
      userAgent: device?.userAgent ?? this.header(request, 'user-agent'),
    };
  }

  private ipAddress(request: any) {
    const forwarded = this.header(request, 'x-forwarded-for');
    if (forwarded) {
      return forwarded.split(',')[0]?.trim();
    }

    return request?.ip || request?.socket?.remoteAddress;
  }

  private header(request: any, name: string) {
    return request?.headers?.[name]?.toString();
  }
}
