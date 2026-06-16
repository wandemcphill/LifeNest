import { Module } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { WalletModule } from '../wallet/wallet.module';
import { PostingFeeConfig } from './posting-fee.config';
import { PostingFeeService } from './posting-fee.service';
import { PostingFeesController } from './posting-fees.controller';

@Module({
  imports: [WalletModule, AuditModule],
  controllers: [PostingFeesController],
  providers: [
    { provide: PostingFeeConfig, useFactory: () => new PostingFeeConfig() },
    PostingFeeService,
  ],
  exports: [PostingFeeService, PostingFeeConfig],
})
export class PostingFeesModule {}
