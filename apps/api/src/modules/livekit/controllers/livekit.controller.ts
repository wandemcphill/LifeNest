import { Controller, Get, NotFoundException, Post } from '@nestjs/common';

const TOKEN_ROUTE_RETIRED =
  'LiveKit tokens are issued from the room media-token route.';

@Controller('livekit')
export class LiveKitController {
  @Get('token')
  generateToken() {
    throw new NotFoundException(TOKEN_ROUTE_RETIRED);
  }

  @Post('token')
  createToken() {
    throw new NotFoundException(TOKEN_ROUTE_RETIRED);
  }
}
