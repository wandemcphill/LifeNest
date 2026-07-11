import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { canManageSecurity } from '../../common/auth/roles';
import {
  CreatorContentCreateInput,
  CreatorContentService,
  CreatorContentStatus,
  CreatorContentUpdateInput,
} from './creator-content.service';

@Controller('creator-content')
export class CreatorContentController {
  constructor(private readonly content: CreatorContentService) {}

  @Get()
  list(
    @Query('creatorId') creatorId: string | undefined,
    @Query('status') status: CreatorContentStatus | undefined,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const resolvedCreatorId = this.assertSelf(creatorId, currentUser);
    return this.content.listContent(resolvedCreatorId, status);
  }

  @Get(':id')
  get(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.getContent(creatorId, id);
  }

  @Post()
  create(
    @Body() body: CreatorContentCreateInput & { creatorId?: string },
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const creatorId = this.assertSelf(body?.creatorId, currentUser);
    return this.content.createContent(creatorId, body);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() body: CreatorContentUpdateInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.updateContent(creatorId, id, body);
  }

  @Post(':id/schedule')
  schedule(
    @Param('id') id: string,
    @Body('scheduledFor') scheduledFor: string,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.scheduleContent(creatorId, id, scheduledFor);
  }

  @Post(':id/unschedule')
  unschedule(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.unscheduleContent(creatorId, id);
  }

  @Post(':id/publish')
  publish(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.publishContent(creatorId, id);
  }

  @Post(':id/archive')
  archive(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.archiveContent(creatorId, id);
  }

  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() currentUser?: RequestUser) {
    const creatorId = this.assertSelf(undefined, currentUser);
    return this.content.deleteContent(creatorId, id);
  }

  // Content is always scoped to the signed-in creator. A creatorId provided
  // in a query/body must match the caller (or an admin acting on their
  // behalf) -- never trust it as-is. Returns the authoritative id to use.
  private assertSelf(providedCreatorId: string | undefined, currentUser?: RequestUser): string {
    if (!currentUser?.id) {
      throw new ForbiddenException('Sign-in is required.');
    }
    if (
      providedCreatorId &&
      providedCreatorId !== currentUser.id &&
      !canManageSecurity(currentUser.role)
    ) {
      throw new ForbiddenException('You cannot act on behalf of another creator.');
    }
    return providedCreatorId ?? currentUser.id;
  }
}
