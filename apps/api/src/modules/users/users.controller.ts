import { Body, Controller, Get, NotFoundException, Param, Patch, Post, UseGuards } from '@nestjs/common';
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
  async listProfiles() {
    if (!this.users.usesPersistence) {
      return this.users.listProfiles();
    }

    const users = await this.users.listPersistedProfiles();
    return users;
  }

  @Get(':id')
  async getProfile(@Param('id') id: string) {
    return this.profileForRequest(id);
  }

  @Patch(':id')
  async updateProfile(@Param('id') id: string, @Body() body: any) {
    await this.profileForRequest(id);
    const updated = this.users.updateProfile(id, body);
    await this.users.flushPersistence();
    return updated;
  }

  @Get(':id/onboarding')
  async getOnboarding(@Param('id') id: string) {
    await this.profileForRequest(id);
    return this.users.getOnboardingState(id);
  }

  @Post(':id/districts/:district')
  async selectDistrict(
    @Param('id') id: string,
    @Param('district') district: UserDistrictCode,
    @Body('interests') interests: string[] = [],
  ) {
    await this.profileForRequest(id);
    const updated = this.users.selectDistrict(id, district, interests);
    await this.users.flushPersistence();
    return updated;
  }

  @Post(':id/districts/:district/interests')
  async addDistrictInterests(
    @Param('id') id: string,
    @Param('district') district: UserDistrictCode,
    @Body('interests') interests: string[] = [],
  ) {
    await this.profileForRequest(id);
    const updated = this.users.addDistrictInterests(id, district, interests);
    await this.users.flushPersistence();
    return updated;
  }

  @Post(':id/creator-room-rentals')
  rentCreatorRoom(@Param('id') id: string, @Body() body: any) {
    return this.users.rentCreatorRoom(id, body);
  }

  private async profileForRequest(id: string) {
    if (!this.users.usesPersistence) {
      return this.users.getProfile(id);
    }

    const loaded = await this.users.loadProfile(id);
    if (!loaded) {
      throw new NotFoundException('User profile was not found.');
    }

    return loaded;
  }
}
