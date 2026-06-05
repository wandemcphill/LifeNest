import { Module } from '@nestjs/common';
import { LiveKitController } from './controllers/livekit.controller';
import { LiveKitTokenService } from './services/livekit-token.service';

@Module({
  controllers: [LiveKitController],
  providers: [LiveKitTokenService],
  exports: [LiveKitTokenService],
})
export class LiveKitModule {}
