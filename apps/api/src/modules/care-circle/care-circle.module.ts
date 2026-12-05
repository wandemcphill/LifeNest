import { Module } from '@nestjs/common';
import { PrismaModule } from '../../common/prisma/prisma.module';
import { AuditModule } from '../audit/audit.module';
import { CareCircleController } from './care-circle.controller';
import { CareCircleService } from './care-circle.service';

@Module({
  imports: [PrismaModule, AuditModule],
  controllers: [CareCircleController],
  providers: [CareCircleService],
  exports: [CareCircleService],
})
export class CareCircleModule {}
