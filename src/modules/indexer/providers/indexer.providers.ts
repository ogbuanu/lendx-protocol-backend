import { DataSource } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { ChainEventRepository } from '../repositories/chain-event.repository';
import { ReserveRepository } from '../repositories/reserve.repository';
import { PositionRepository } from '../../position/repositories/position.repository';

export const IndexerProviders = [
  {
    provide: REPOSITORY_KEYS.CHAIN_EVENT_REPOSITORY,
    useFactory: (ds: DataSource) => new ChainEventRepository(ds),
    inject: [REPOSITORY_KEYS.DATA_SOURCE],
  },
  {
    provide: REPOSITORY_KEYS.RESERVE_REPOSITORY,
    useFactory: (ds: DataSource) => new ReserveRepository(ds),
    inject: [REPOSITORY_KEYS.DATA_SOURCE],
  },
  {
    provide: REPOSITORY_KEYS.POSITION_REPOSITORY,
    useFactory: (ds: DataSource) => new PositionRepository(ds),
    inject: [REPOSITORY_KEYS.DATA_SOURCE],
  },
];
