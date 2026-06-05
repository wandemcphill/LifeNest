
import {
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import {
  SUPPORT_GROUP_EVENTS,
  SupportGroupService,
} from '../../support-groups/support-group.service';

@WebSocketGateway({
  cors: true,
})
export class SupportGateway {
  constructor(private readonly supportGroups: SupportGroupService) {}

  @SubscribeMessage('support-group-join')
  joinGroup(@MessageBody() data: any) {
    return this.supportGroups.joinGroup(
      data.groupId || data.id || 'support-group-001',
      data,
    );
  }

  @SubscribeMessage('anonymous-message')
  anonymousMessage(@MessageBody() data: any) {
    return this.supportGroups.createThreadMessage(
      data.groupId || data.id || 'support-group-001',
      data,
    );
  }

  @SubscribeMessage('support-thread-message')
  createThreadMessage(@MessageBody() data: any) {
    return this.supportGroups.createThreadMessage(
      data.groupId || data.id || 'support-group-001',
      data,
    );
  }

  @SubscribeMessage('support-events')
  getSupportEvents() {
    return {
      event: 'supportGroup.events',
      data: SUPPORT_GROUP_EVENTS,
    };
  }
}
