import { BadRequestException, Body, Controller, Patch, Post } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { DeviceTokenRepository } from './device-token.repository';
import { RegisterDeviceDto, UnregisterDeviceDto, RefreshDeviceDto } from './device-token.dto';

@Controller('notifications')
export class DeviceTokenController {
  constructor(private readonly deviceTokens: DeviceTokenRepository) {}

  @Post('register-device')
  async registerDevice(
    @Body() body: RegisterDeviceDto,
    @CurrentUser() currentUser: RequestUser,
  ) {
    if (!body.deviceToken) throw new BadRequestException('deviceToken is required');
    if (!body.platform) throw new BadRequestException('platform is required');

    const device = await this.deviceTokens.upsertDevice(
      currentUser.id,
      body.deviceToken,
      body.platform,
      body.appVersion,
    );

    return { registered: true, deviceId: device.id };
  }

  @Post('unregister-device')
  async unregisterDevice(
    @Body() body: UnregisterDeviceDto,
    @CurrentUser() currentUser: RequestUser,
  ) {
    if (!body.deviceToken) throw new BadRequestException('deviceToken is required');

    await this.deviceTokens.removeDevice(currentUser.id, body.deviceToken);

    return { unregistered: true };
  }

  @Patch('refresh-device')
  async refreshDevice(
    @Body() body: RefreshDeviceDto,
    @CurrentUser() currentUser: RequestUser,
  ) {
    if (!body.deviceToken) throw new BadRequestException('deviceToken is required');

    if (body.platform || body.appVersion) {
      await this.deviceTokens.upsertDevice(
        currentUser.id,
        body.deviceToken,
        body.platform ?? 'android',
        body.appVersion,
      );
    } else {
      await this.deviceTokens.refreshLastSeen(body.deviceToken);
    }

    return { refreshed: true };
  }
}
