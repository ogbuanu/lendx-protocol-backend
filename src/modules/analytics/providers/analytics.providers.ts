import { DataSource } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { PriceSnapshotRepository } from '../repositories/price-snapshot.repository';

export const AnalyticsProviders = [
  {
    provide: REPOSITORY_KEYS.PRICE_SNAPSHOT_REPOSITORY,
    useFactory: (ds: DataSource) => new PriceSnapshotRepository(ds),
    inject: [REPOSITORY_KEYS.DATA_SOURCE],
  },
];
