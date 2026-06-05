
import {
  SubscribeMessage,
  WebSocketGateway,
  MessageBody,
} from '@nestjs/websockets';

@WebSocketGateway({
  cors: true,
})
export class ChatGateway {
  @SubscribeMessage('send-message')
  handleMessage(
    @MessageBody() body: any,
  ) {
    return {
      delivered: true,
      message: body,
    };
  }
}
