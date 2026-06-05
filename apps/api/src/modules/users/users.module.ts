import { Module } from '@nestjs/common';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { UserService } from './user.service';
import { UsersController } from './users.controller';

@Module({
  controllers: [UsersController],
  providers: [UserService, ResourceOwnerGuard],
  exports: [UserService],
})
export class UsersModule {}
