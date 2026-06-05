import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { LiveKitRoomRole, LiveKitTokenService } from '../services/livekit-token.service';

@Controller('livekit')
export class LiveKitController {
  constructor(private readonly liveKitTokens: LiveKitTokenService) {}

  @Get('token')
  generateToken(
    @Query('channel') channel: string,
    @Query('uid') uid: string,
    @Query('role') role: LiveKitRoomRole = 'listener',
  ) {
    return this.liveKitTokens.generateRtcToken(channel, uid, role);
  }

  @Post('token')
  createToken(@Body() body: any) {
    return this.liveKitTokens.generateRtcToken(
      body.channel || body.channelName,
      body.uid || body.userId,
      body.role || 'listener',
    );
  }
}
