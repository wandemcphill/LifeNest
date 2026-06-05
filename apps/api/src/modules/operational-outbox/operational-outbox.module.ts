import { Global, Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { OperationalOutboxService } from './operational-outbox.service';

@Global()
@Module({
  imports: [PrismaModule],
  providers: [OperationalOutboxService],
  exports: [OperationalOutboxService],
})
export class OperationalOutboxModule {}
