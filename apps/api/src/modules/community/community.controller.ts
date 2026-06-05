import { Body, Controller, Post } from '@nestjs/common';
import { CommunityService } from './community.service';

@Controller('community')
export class CommunityController {
  constructor(private readonly community: CommunityService) {}

  @Post('support-threads')
  createSupportThread(@Body() body: any) {
    return this.community.createSupportThread(body);
  }
}
