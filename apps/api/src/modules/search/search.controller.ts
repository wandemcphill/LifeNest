import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { Roles } from '../auth/guards/roles.decorator';
import { RolesGuard } from '../auth/guards/roles.guard';
import { searchOpenSearch } from './opensearch';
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
  async searchAll(
    @Query('q') query = '',
    @Query('district') district?: string,
    @Query('type') type?: SearchFilters['type'],
    @Query('lat') latitude?: string,
    @Query('lng') longitude?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('limit') limit?: string,
  ) {
    await this.search.hydrateFromPersistence();
    return this.withOpenSearch(this.search.search(
      query,
      { district, type, limit: this.limitFromQuery(limit) },
      this.geoRankingFromQuery(latitude, longitude, radiusKm),
    ), query);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin', 'moderator')
  @Post('index')
  async index(@Body() body: SearchDocument) {
    const result = this.search.indexDocument(body);
    await this.search.flushPersistence();
    return result;
  }

  @Post('ranked')
  async ranked(@Body() body: RankedSearchBody) {
    await this.search.hydrateFromPersistence();
    return this.withOpenSearch(
      this.search.search(body?.query ?? '', body?.filters ?? {}, body?.ranking ?? {}),
      body?.query ?? '',
    );
  }

  private async withOpenSearch<T extends { limit: number; results: unknown[] }>(local: T, query: string) {
    const url = `${process.env.OPENSEARCH_URL || ''}`.trim();
    if (!url) {
      return local;
    }
    try {
      const results = await searchOpenSearch(url, query, local.limit);
      return { ...local, results, engine: 'opensearch' as const };
    } catch (error) {
      return {
        ...local,
        engine: 'postgres' as const,
        openSearch: error instanceof Error ? error.message : 'OpenSearch query failed.',
      };
    }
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
