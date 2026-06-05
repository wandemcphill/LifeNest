import { Module, forwardRef } from '@nestjs/common';
import { RoomService } from '../rooms/room.service';
import { RoomsModule } from '../rooms/rooms.module';
import { LiveKitController } from './controllers/livekit.controller';
import {
  LIVEKIT_ROOMS_BRIDGE,
  LiveKitConsultationRoomService,
} from './services/livekit-consultation-room.service';
import {
  LIVEKIT_ROOM_PROVIDER,
  LiveKitSdkRoomProvider,
} from './services/livekit-room-provider';
import { LiveKitTokenService } from './services/livekit-token.service';

@Module({
  imports: [forwardRef(() => RoomsModule)],
  controllers: [LiveKitController],
  providers: [
    LiveKitTokenService,
    LiveKitConsultationRoomService,
    LiveKitSdkRoomProvider,
    {
      provide: LIVEKIT_ROOM_PROVIDER,
      useExisting: LiveKitSdkRoomProvider,
    },
    {
      provide: LIVEKIT_ROOMS_BRIDGE,
      useExisting: RoomService,
    },
  ],
  exports: [LiveKitTokenService, LiveKitConsultationRoomService],
})
export class LiveKitModule {}
