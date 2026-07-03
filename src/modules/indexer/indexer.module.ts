import { Module } from '@nestjs/common';
import { DatabaseModule } from '../../database/database.module';
import { IndexerService } from './services/indexer.service';
import { IndexerProviders } from './providers/indexer.providers';
import { ChainEventRepository } from './repositories/chain-event.repository';
import { ReserveRepository } from './repositories/reserve.repository';
import { PositionRepository } from '../position/repositories/position.repository';

@Module({
  imports: [DatabaseModule],
  providers: [
    IndexerService,
    ChainEventRepository,
    ReserveRepository,
    PositionRepository,
    ...IndexerProviders,
  ],
  exports: [
    IndexerService,
    ChainEventRepository,
    ReserveRepository,
    PositionRepository,
  ],
})
export class IndexerModule {}
