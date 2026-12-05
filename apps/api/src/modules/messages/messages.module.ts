import { Module } from '@nestjs/common';
import { DIRECT_MESSAGE_STORE } from './messages.store';
import { DirectMessageRepository } from './messages.repository';
import { DirectMessagesController } from './messages.controller';
import { DirectMessagesService } from './messages.service';

@Module({
  controllers: [DirectMessagesController],
  providers: [
    DirectMessageRepository,
    {
      provide: DIRECT_MESSAGE_STORE,
      useExisting: DirectMessageRepository,
    },
    DirectMessagesService,
  ],
  exports: [DirectMessagesService],
})
export class DirectMessagesModule {}
