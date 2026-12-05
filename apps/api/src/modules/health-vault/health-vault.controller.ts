import { Body, Controller, Delete, Get, Param, Post } from '@nestjs/common';
import {
  CurrentUser,
  type RequestUser,
} from '../../common/auth/current-user.decorator';
import {
  CreateMilestoneInput,
  CreateReportMetadataInput,
  CreateSavedAiExplanationInput,
  CreateSavedReelInput,
} from './health-vault.types';
import { HealthVaultService } from './health-vault.service';

@Controller('health-vault')
export class HealthVaultController {
  constructor(private readonly healthVault: HealthVaultService) {}

  @Get('policy')
  policy() {
    return this.healthVault.getPolicy();
  }

  @Get()
  snapshot(@CurrentUser() currentUser?: RequestUser) {
    return this.healthVault.getSnapshot(this.owner(currentUser));
  }

  @Get('saved-reels')
  savedReels(@CurrentUser() currentUser?: RequestUser) {
    return this.healthVault.listSavedReels(this.owner(currentUser));
  }

  @Post('saved-reels')
  saveReel(
    @Body() body: CreateSavedReelInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.saveReel(this.owner(currentUser), body);
  }

  @Delete('saved-reels/:id')
  removeSavedReel(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.removeSavedReel(this.owner(currentUser), id);
  }

  @Get('ai-explanations')
  savedAiExplanations(@CurrentUser() currentUser?: RequestUser) {
    return this.healthVault.listSavedAiExplanations(this.owner(currentUser));
  }

  @Post('ai-explanations')
  saveAiExplanation(
    @Body() body: CreateSavedAiExplanationInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.saveAiExplanation(this.owner(currentUser), body);
  }

  @Delete('ai-explanations/:id')
  removeAiExplanation(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.removeSavedAiExplanation(this.owner(currentUser), id);
  }

  @Get('reports')
  reportMetadata(@CurrentUser() currentUser?: RequestUser) {
    return this.healthVault.listReportMetadata(this.owner(currentUser));
  }

  @Post('reports')
  addReportMetadata(
    @Body() body: CreateReportMetadataInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.addReportMetadata(this.owner(currentUser), body);
  }

  @Delete('reports/:id')
  removeReportMetadata(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.removeReportMetadata(this.owner(currentUser), id);
  }

  @Get('milestones')
  milestones(@CurrentUser() currentUser?: RequestUser) {
    return this.healthVault.listMilestones(this.owner(currentUser));
  }

  @Post('milestones')
  addMilestone(
    @Body() body: CreateMilestoneInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.addMilestone(this.owner(currentUser), body);
  }

  @Delete('milestones/:id')
  removeMilestone(
    @Param('id') id: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.healthVault.removeMilestone(this.owner(currentUser), id);
  }

  private owner(currentUser?: RequestUser) {
    return currentUser?.id ?? '';
  }
}
