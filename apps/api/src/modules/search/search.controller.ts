import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import {
  SearchDocument,
  SearchFilters,
  SearchRankingContext,
  SearchService,
} from './search.service';

interface RankedSearchBody {
  query?: string;
  filters?: SearchFilters;
  ranking?: SearchRankingContext;
}

@Controller('search')
export class SearchController {
  constructor(private readonly search: SearchService) {}

  @Get()
  searchAll(
    @Query('q') query = '',
    @Query('district') district?: string,
    @Query('type') type?: SearchFilters['type'],
    @Query('lat') latitude?: string,
    @Query('lng') longitude?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('limit') limit?: string,
  ) {
    return this.search.search(
      query,
      { district, type, limit: this.limitFromQuery(limit) },
      this.geoRankingFromQuery(latitude, longitude, radiusKm),
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Post('index')
  index(@Body() body: SearchDocument) {
    return this.search.indexDocument(body);
  }

  @Post('ranked')
  ranked(@Body() body: RankedSearchBody) {
    return this.search.search(body?.query ?? '', body?.filters ?? {}, body?.ranking ?? {});
  }

  @Get('entities')
  entities() {
    return this.search.searchableEntities;
  }

  @Get('indexing-policy')
  indexingPolicy() {
    return this.search.indexingPolicy();
  }

  private geoRankingFromQuery(latitude?: string, longitude?: string, radiusKm?: string): SearchRankingContext {
    const lat = Number(latitude);
    const lng = Number(longitude);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return {};
    }

    return {
      geo: {
        origin: { latitude: lat, longitude: lng },
        radiusKm: Number.isFinite(Number(radiusKm)) ? Number(radiusKm) : undefined,
      },
    };
  }

  private limitFromQuery(limit?: string) {
    const parsed = Number(limit);
    return Number.isFinite(parsed) ? parsed : undefined;
  }
}
