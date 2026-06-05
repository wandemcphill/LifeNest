import { Module } from "@nestjs/common";
import { PrismaModule } from "../../common/prisma/prisma.module";
import { OperationalOutboxModule } from "../operational-outbox";
import { HealthcareMarketplacePersistenceService } from "./healthcare-marketplace-persistence.service";

@Module({
  imports: [PrismaModule, OperationalOutboxModule],
  providers: [HealthcareMarketplacePersistenceService],
  exports: [HealthcareMarketplacePersistenceService],
})
export class HealthcareMarketplacePersistenceModule {}
