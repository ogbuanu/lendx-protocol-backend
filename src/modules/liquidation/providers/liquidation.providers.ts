import { DataSource } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { LiquidationRepository } from '../repositories/liquidation.repository';

export const LiquidationProviders = [
  {
    provide: REPOSITORY_KEYS.LIQUIDATION_REPOSITORY,
    useFactory: (ds: DataSource) => new LiquidationRepository(ds),
    inject: [REPOSITORY_KEYS.DATA_SOURCE],
  },
];
