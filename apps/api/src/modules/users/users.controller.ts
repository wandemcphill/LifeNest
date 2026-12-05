import { Body, Controller, Get, Param, Patch, Post, UseGuards } from '@nestjs/common';
import { ResourceOwner } from '../../common/decorators/resource-owner.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { ResourceOwnerGuard } from '../../common/guards/resource-owner.guard';
import { UserDistrictCode, UserService } from './user.service';

@UseGuards(ResourceOwnerGuard)
@ResourceOwner({ params: ['id'] })
@Controller('users')
export class UsersController {
  constructor(private readonly users: UserService) {}

  @Roles('admin', 'moderator')
  @ResourceOwner({ skip: true })
  @Get()
  listProfiles() {
    return this.users.listProfiles();
  }

  @Get(':id')
  getProfile(@Param('id') id: string) {
    return this.users.getProfile(id);
  }

  @Patch(':id')
  updateProfile(@Param('id') id: string, @Body() body: any) {
    return this.users.updateProfile(id, body);
  }

  @Get(':id/onboarding')
  getOnboarding(@Param('id') id: string) {
    return this.users.getOnboardingState(id);
  }

  @Post(':id/districts/:district')
  selectDistrict(
    @Param('id') id: string,
    @Param('district') district: UserDistrictCode,
    @Body('interests') interests: string[] = [],
  ) {
    return this.users.selectDistrict(id, district, interests);
  }

  @Post(':id/districts/:district/interests')
  addDistrictInterests(
    @Param('id') id: string,
    @Param('district') district: UserDistrictCode,
    @Body('interests') interests: string[] = [],
  ) {
    return this.users.addDistrictInterests(id, district, interests);
  }

  @Post(':id/creator-room-rentals')
  rentCreatorRoom(@Param('id') id: string, @Body() body: any) {
    return this.users.rentCreatorRoom(id, body);
  }
}
