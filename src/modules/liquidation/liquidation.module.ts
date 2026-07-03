import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { DatabaseModule } from '../../database/database.module';
import { PriceModule } from '../price/price.module';
import { PositionModule } from '../position/position.module';
import { IndexerModule } from '../indexer/indexer.module';
import { LiquidationRepository } from './repositories/liquidation.repository';
import { LiquidationProviders } from './providers/liquidation.providers';
import { LiquidationService } from './services/liquidation.service';
import { LiquidationProcessor } from './processors/liquidation.processor';
import { QUEUES } from '../../commons/constants';

// Task 7 created the shell (AnalyticsModule needs LiquidationRepository).
// Task 8 extends it with the BullMQ liquidation-execute queue, the 15s
// scanner (LiquidationService) and the on-chain executor (LiquidationProcessor).
//
// Note: ScheduleModule.forRoot() is registered once, in AppModule — not
// here (same rationale as AnalyticsModule). The @Cron decorator on
// LiquidationService.scanAndEnqueue works app-wide once the scheduler is
// registered at root.
@Module({
  imports: [
    BullModule.registerQueue({ name: QUEUES.LIQUIDATION_EXECUTE }),
    DatabaseModule,
    PriceModule,
    PositionModule,
    IndexerModule,
  ],
  providers: [
    LiquidationService,
    LiquidationProcessor,
    LiquidationRepository,
    ...LiquidationProviders,
  ],
  exports: [LiquidationRepository],
})
export class LiquidationModule {}
