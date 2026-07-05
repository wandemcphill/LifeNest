
import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { LiveKitModule } from '../livekit/livekit.module';
import { ReplaysModule } from '../replays/replays.module';
import { AuditModule } from '../audit/audit.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { WalletModule } from '../wallet/wallet.module';
import { RoomsController } from './controllers/rooms.controller';
import { RoomAccessController } from './controllers/room-access.controller';
import { RoomModerationController } from './controllers/room-moderation.controller';
import { RoomsGateway } from './gateways/rooms.gateway';
import { RoomService } from './room.service';
import { RoomAccessService } from './room-access.service';
import { RoomModerationService } from './room-moderation.service';
import { StageController } from './controllers/stage.controller';
import { StageService } from './stage.service';
import { LiveKitRoomAdminService } from '../livekit/services/livekit-room-admin.service';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    ReplaysModule,
    ConsultationsModule,
    LiveKitModule,
    SubscriptionsModule,
    AuditModule,
    WalletModule,
  ],
  controllers: [RoomsController, RoomAccessController, RoomModerationController, StageController],
  providers: [
    RoomService,
    RoomsGateway,
    RoomAccessService,
    RoomModerationService,
    StageService,
    LiveKitRoomAdminService,
  ],
  exports: [RoomService, RoomAccessService, RoomModerationService, StageService],
})
export class RoomsModule {}
