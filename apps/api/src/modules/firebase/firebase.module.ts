import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { FirebaseAdminService } from './firebase-admin.service';
import { FcmService } from './fcm.service';
import { DeviceTokenRepository } from './device-token.repository';
import { DeviceTokenController } from './device-token.controller';

@Module({
  imports: [PrismaModule],
  controllers: [DeviceTokenController],
  providers: [FirebaseAdminService, FcmService, DeviceTokenRepository],
  exports: [FcmService, DeviceTokenRepository],
})
export class FirebaseModule {}
