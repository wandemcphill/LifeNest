import { Global, Module, forwardRef } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RoomsModule } from '../rooms/rooms.module';
import { RealtimeEventService } from './realtime-event.service';
import { RealtimeGateway } from './realtime.gateway';

@Global()
@Module({
  imports: [AuthModule, PrismaModule, forwardRef(() => RoomsModule)],
  providers: [RealtimeEventService, RealtimeGateway],
  exports: [RealtimeEventService],
})
export class RealtimeModule {}

