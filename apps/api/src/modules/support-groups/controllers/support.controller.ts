import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { SupportGroupService } from '../support-group.service';

@Controller('support-groups')
export class SupportController {
  constructor(private readonly supportGroups: SupportGroupService) {}

  @Get()
  getSupportGroups() {
    return this.supportGroups.listSupportGroups();
  }

  @Post()
  createSupportGroup(@Body() body: any) {
    return this.supportGroups.createSupportGroup(body);
  }

  @Post(':id/join')
  joinSupportGroup(@Param('id') id: string, @Body() body: any) {
    return this.supportGroups.joinGroup(id, body);
  }

  @Post(':id/leave')
  leaveSupportGroup(@Param('id') id: string, @Body() body: any) {
    return this.supportGroups.leaveGroup(id, body);
  }

  @Post(':id/threads')
  createThreadMessage(@Param('id') id: string, @Body() body: any) {
    return this.supportGroups.createThreadMessage(id, body);
  }

  @Post(':id/anonymous-messages')
  createAnonymousMessage(@Param('id') id: string, @Body() body: any) {
    return this.supportGroups.createAnonymousMessage(id, body);
  }

  @Get(':id')
  getSupportGroup(@Param('id') id: string) {
    return this.supportGroups.getSupportGroup(id);
  }
}
