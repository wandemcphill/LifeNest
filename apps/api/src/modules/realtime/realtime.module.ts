import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { RealtimeEventService } from './realtime-event.service';
import { RealtimeGateway } from './realtime.gateway';

@Global()
@Module({
  imports: [AuthModule, PrismaModule],
  providers: [RealtimeEventService, RealtimeGateway],
  exports: [RealtimeEventService],
})
export class RealtimeModule {}

