import { Body, Controller, Get, Post, UseGuards } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PostingFeeService } from './posting-fee.service';

@Controller('posting-fees')
export class PostingFeesController {
  constructor(private readonly postingFees: PostingFeeService) {}

  @Get()
  getFees() {
    return this.postingFees.getFees();
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @Post()
  updateFees(@Body() body: any) {
    return this.postingFees.updateFees({
      ...(body?.PHOTO !== undefined ? { PHOTO: Number(body.PHOTO) } : {}),
      ...(body?.VIDEO !== undefined ? { VIDEO: Number(body.VIDEO) } : {}),
      ...(body?.FEATURED !== undefined ? { FEATURED: Number(body.FEATURED) } : {}),
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'creator')
  @Post('charge')
  async charge(@Body() body: any, @CurrentUser() currentUser?: RequestUser) {
    return this.postingFees.chargeForPost({
      creatorId: body?.creatorId || (currentUser?.id as string),
      postType: body?.postType,
      reference: body?.reference || body?.idempotencyKey,
      currency: body?.currency,
      actorId: currentUser?.id,
    });
  }
}
