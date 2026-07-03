import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { LiquidationRepository } from './repositories/liquidation.repository';
import { LiquidationProviders } from './providers/liquidation.providers';

// Minimal shell for Task 7 (AnalyticsModule needs LiquidationRepository).
// Task 8 will extend this module with the BullMQ liquidation-scan /
// liquidation-execute service and processor.
@Module({
  imports: [DatabaseModule],
  providers: [LiquidationRepository, ...LiquidationProviders],
  exports: [LiquidationRepository],
})
export class LiquidationModule {}
