
import {
  WebSocketGateway,
  SubscribeMessage,
  MessageBody,
} from '@nestjs/websockets';

@WebSocketGateway()
export class PresenceGateway {
  @SubscribeMessage('room-presence')
  updatePresence(
    @MessageBody() body: any,
  ) {
    return {
      participants: 0,
      roomId: body.roomId,
    };
  }
}
