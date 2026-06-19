import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class DeviceTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  async upsertDevice(
    userId: string,
    deviceToken: string,
    platform: string,
    appVersion?: string,
  ) {
    return this.prisma.userDevice.upsert({
      where: { deviceToken },
      create: { userId, deviceToken, platform, appVersion, lastSeenAt: new Date() },
      update: { userId, platform, appVersion, lastSeenAt: new Date() },
    });
  }

  async removeDevice(userId: string, deviceToken: string) {
    return this.prisma.userDevice.deleteMany({
      where: { userId, deviceToken },
    });
  }

  async getTokensForUser(userId: string): Promise<string[]> {
    const devices = await this.prisma.userDevice.findMany({
      where: { userId },
      select: { deviceToken: true },
    });
    return devices.map((d) => d.deviceToken);
  }

  async getTokensForUsers(userIds: string[]): Promise<Record<string, string[]>> {
    const devices = await this.prisma.userDevice.findMany({
      where: { userId: { in: userIds } },
      select: { userId: true, deviceToken: true },
    });

    const result: Record<string, string[]> = {};
    for (const device of devices) {
      if (!result[device.userId]) result[device.userId] = [];
      result[device.userId].push(device.deviceToken);
    }
    return result;
  }

  async removeTokens(deviceTokens: string[]) {
    return this.prisma.userDevice.deleteMany({
      where: { deviceToken: { in: deviceTokens } },
    });
  }

  async refreshLastSeen(deviceToken: string) {
    return this.prisma.userDevice.update({
      where: { deviceToken },
      data: { lastSeenAt: new Date() },
    });
  }

  async getDevicesForUser(userId: string) {
    return this.prisma.userDevice.findMany({
      where: { userId },
      orderBy: { lastSeenAt: 'desc' },
    });
  }
}
