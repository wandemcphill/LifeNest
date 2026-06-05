import { Global, Module } from '@nestjs/common';
import { DistributedLeaseService } from './distributed-lease.service';
import { QueueRegistryService } from './queue-registry.service';
import { SchedulerOwnerService } from './scheduler-owner.service';

@Global()
@Module({
  providers: [QueueRegistryService, DistributedLeaseService, SchedulerOwnerService],
  exports: [QueueRegistryService, DistributedLeaseService, SchedulerOwnerService],
})
export class RedisModule {}
