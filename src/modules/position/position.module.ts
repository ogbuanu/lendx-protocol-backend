import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { IndexerModule } from '../indexer/indexer.module';
import { PriceModule } from '../price/price.module';
import { PositionService } from './services/position.service';
import { PositionController } from './controllers/position.controller';

// Note: PositionRepository is NOT registered here. It was already created
// and registered/exported by IndexerModule in Task 5 (the indexer needed it
// early for position tracking), including a POSITION_REPOSITORY DI-key
// provider in indexer.providers.ts. Registering it again here would create a
// duplicate provider instance, so PositionModule imports IndexerModule and
// relies on its exported PositionRepository class provider for injection.
//
// Similarly, a separate `position.providers.ts` (PositionProviders) is not
// created — the POSITION_REPOSITORY DI-key provider already lives in
// indexer.providers.ts, making a duplicate redundant.
@Module({
  imports: [DatabaseModule, IndexerModule, PriceModule],
  providers: [PositionService],
  controllers: [PositionController],
  exports: [PositionService],
})
export class PositionModule {}
