import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import {
  NestReelActionInput,
  NestReelMediaPublicationInput,
  NestReelService,
} from './nestreel.service';

@Controller('nestreel')
export class NestReelController {
  constructor(private readonly nestReel: NestReelService) {}

  @Get('policy')
  policy() {
    return this.nestReel.getPolicy();
  }

  @Get('feed')
  feed(
    @Query('category') category?: string,
    @Query('cursor') cursor?: string,
    @Query('limit') limit?: string,
  ) {
    return this.nestReel.getFeed({
      category,
      cursor,
      limit: limit ? Number(limit) : undefined,
    });
  }

  @Get('reels/:id/edges')
  edges(@Param('id') id: string) {
    return this.nestReel.getEdges(id);
  }

  @Post('reels/:id/actions')
  recordAction(
    @Param('id') id: string,
    @Body() body: NestReelActionInput,
    @Headers('idempotency-key') idempotencyKey?: string,
  ) {
    const headerKey = idempotencyKey?.trim();

    return this.nestReel.recordAction(id, {
      ...(body ?? {}),
      idempotencyKey: headerKey || body?.idempotencyKey,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('reels/:id/media/publish')
  publishMedia(
    @Param('id') id: string,
    @Body() body: NestReelMediaPublicationInput,
    @CurrentUser() currentUser?: RequestUser,
  ) {
    return this.nestReel.publishMediaAsset(id, body ?? {}, currentUser);
  }
}
