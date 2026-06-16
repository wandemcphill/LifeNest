import { Module } from '@nestjs/common';
import { RoomsModule } from '../rooms/rooms.module';
import { SubscriptionsModule } from '../subscriptions/subscriptions.module';
import { CreatorSubscribersController } from './creator-subscribers.controller';

@Module({
  imports: [SubscriptionsModule, RoomsModule],
  controllers: [CreatorSubscribersController],
})
export class CreatorSubscribersModule {}
