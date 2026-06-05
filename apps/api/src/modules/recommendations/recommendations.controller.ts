import { Controller, Get, Param, Query } from '@nestjs/common';
import { CurrentUser, type RequestUser } from '../../common/auth/current-user.decorator';
import { RecommendationService } from './recommendation.service';

@Controller('recommendations')
export class RecommendationsController {
  constructor(private readonly recommendations: RecommendationService) {}

  @Get('districts')
  districts() {
    return this.recommendations.getCanonicalDistricts();
  }

  @Get('feed')
  feed(
    @CurrentUser() currentUser?: RequestUser,
    @Query('district') district?: string,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getRecommendationFeed({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('active')
  active(
    @CurrentUser() currentUser?: RequestUser,
    @Query('district') district?: string,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getActiveRecommendations({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('replays')
  replays(
    @CurrentUser() currentUser?: RequestUser,
    @Query('district') district?: string,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getReplayRecommendations({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('rooms')
  rooms(
    @CurrentUser() currentUser?: RequestUser,
    @Query('district') district?: string,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getRecommendedRooms({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('districts/:district/feed')
  districtFeed(
    @Param('district') district: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getDistrictFeed(district, {
      userId: currentUser?.id,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('districts/:district/active')
  districtActive(
    @Param('district') district: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getActiveRecommendations({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('districts/:district/replays')
  districtReplays(
    @Param('district') district: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getReplayRecommendations({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  @Get('districts/:district/rooms')
  districtRooms(
    @Param('district') district: string,
    @CurrentUser() currentUser?: RequestUser,
    @Query('limit') limit?: string,
  ) {
    return this.recommendations.getRecommendedRooms({
      userId: currentUser?.id,
      district,
      limit: this.toPositiveInt(limit, 10),
    });
  }

  private toPositiveInt(value: string | undefined, fallback: number) {
    const parsed = Number(value);
    return Number.isInteger(parsed) && parsed > 0 ? parsed : fallback;
  }
}
