import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { AwarenessService, DonorPledgeInput } from './awareness.service';

@Controller('awareness')
export class AwarenessController {
  constructor(private readonly awareness: AwarenessService) {}

  @Get('policy')
  policy() {
    return this.awareness.getPolicy();
  }

  @Get('campaigns')
  campaigns(@Query('status') status?: string) {
    return this.awareness.listCampaigns(status);
  }

  @Get('campaigns/:campaignId')
  campaign(@Param('campaignId') campaignId: string) {
    return this.awareness.getCampaign(campaignId);
  }

  @Post('campaigns/:campaignId/amplify')
  amplifyCampaign(
    @Param('campaignId') campaignId: string,
    @Body() body: { amountCoins?: number } = {},
  ) {
    return this.awareness.amplifyCampaign(campaignId, body);
  }

  @Get('impact/summary')
  impactSummary() {
    return this.awareness.getImpactSummary();
  }

  @Get('blood/summary')
  bloodSummary() {
    return this.awareness.getBloodSummary();
  }

  @Get('blood/requests')
  bloodRequests(@Query('urgency') urgency?: string) {
    return this.awareness.listBloodRequests(urgency);
  }

  @Post('blood/donor-pledges')
  createDonorPledge(@Body() body: DonorPledgeInput = {}) {
    return this.awareness.createDonorPledge(body);
  }
}
