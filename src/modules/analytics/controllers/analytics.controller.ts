import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags, ApiQuery } from '@nestjs/swagger';
import { AnalyticsService } from '../services/analytics.service';

@ApiTags('Analytics')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('summary')
  getSummary() {
    return this.analyticsService.getSummary();
  }

  @Get('apy-history')
  @ApiQuery({ name: 'asset', required: true })
  @ApiQuery({ name: 'range', required: false, enum: ['7d', '30d', '90d'] })
  getApyHistory(@Query('asset') asset: string, @Query('range') range = '7d') {
    return this.analyticsService.getApyHistory(asset, range);
  }

  @Get('liquidations')
  getLiquidations() {
    return this.analyticsService.getLiquidations();
  }
}
