
import { Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { ConsultationsModule } from '../consultations/consultations.module';
import { LiveKitModule } from '../livekit/livekit.module';
import { ReplaysModule } from '../replays/replays.module';
import { RoomsController } from './controllers/rooms.controller';
import { RoomsGateway } from './gateways/rooms.gateway';
import { RoomService } from './room.service';

@Module({
  imports: [
    PrismaModule,
    AuthModule,
    forwardRef(() => ReplaysModule),
    forwardRef(() => ConsultationsModule),
    LiveKitModule,
  ],
  controllers: [RoomsController],
  providers: [RoomService, RoomsGateway],
  exports: [RoomService],
})
export class RoomsModule {}
