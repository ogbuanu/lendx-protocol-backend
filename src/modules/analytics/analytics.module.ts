import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { IndexerModule } from '../indexer/indexer.module';
import { PriceModule } from '../price/price.module';
import { LiquidationModule } from '../liquidation/liquidation.module';
import { AnalyticsService } from './services/analytics.service';
import { AnalyticsController } from './controllers/analytics.controller';
import { PriceSnapshotRepository } from './repositories/price-snapshot.repository';
import { AnalyticsProviders } from './providers/analytics.providers';

// Note: ScheduleModule.forRoot() is registered once, in AppModule — not
// here. Multiple forRoot() registrations across feature modules is a known
// NestJS footgun; the @Cron decorator on AnalyticsService.snapshotPrices
// works app-wide once the scheduler is registered at root.
@Module({
  imports: [DatabaseModule, IndexerModule, PriceModule, LiquidationModule],
  providers: [AnalyticsService, PriceSnapshotRepository, ...AnalyticsProviders],
  controllers: [AnalyticsController],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
