import { Module } from '@nestjs/common';
import { SupportGateway } from '../realtime/gateways/support.gateway';
import { SupportController } from './controllers/support.controller';
import { SupportGroupService } from './support-group.service';

@Module({
  controllers: [SupportController],
  providers: [SupportGroupService, SupportGateway],
  exports: [SupportGroupService],
})
export class SupportGroupsModule {}
