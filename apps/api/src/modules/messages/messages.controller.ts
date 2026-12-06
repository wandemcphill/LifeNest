import { Body, Controller, Get, Param, Post, UnauthorizedException } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import {
  DirectMessagesService,
  type OpenDirectMessageThreadDto,
  type SendDirectMessageDto,
} from './messages.service';

@Controller('messages')
export class DirectMessagesController {
  constructor(private readonly messages: DirectMessagesService) {}

  @Get()
  listInbox(@CurrentUser() currentUser?: RequestUser) {
    return this.messages.listInbox(this.requireUser(currentUser));
  }

  @Get('unread-count')
  unreadCount(@CurrentUser() currentUser?: RequestUser) {
    return this.messages.unreadTotal(this.requireUser(currentUser));
  }

  @Post()
  openThread(@Body() body: OpenDirectMessageThreadDto = {}, @CurrentUser() currentUser?: RequestUser) {
    return this.messages.openThread(this.requireUser(currentUser), body || {});
  }

  @Get(':threadId')
  getThread(@Param('threadId') threadId: string, @CurrentUser() currentUser?: RequestUser) {
    return this.messages.getThread(this.requireUser(currentUser), threadId);
  }

  @Post(':threadId/read')
  markRead(@Param('threadId') threadId: string, @CurrentUser() currentUser?: RequestUser) {
    return this.messages.markRead(this.requireUser(currentUser), threadId);
  }

  @Post(':threadId/messages')
  sendMessage(
    @Param('threadId') threadId: string,
    @Body() body: SendDirectMessageDto = {},
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.messages.sendMessage(this.requireUser(currentUser), threadId, body || {});
  }

  private requireUser(currentUser?: RequestUser) {
    const id = `${currentUser?.id || ''}`.trim();
    if (!id) {
      throw new UnauthorizedException('Direct messages require a signed-in user.');
    }

    return { id };
  }
}
