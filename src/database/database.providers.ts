import { DataSource } from 'typeorm';
import { REPOSITORY_KEYS } from '../commons/constants';
import { AppDataSource } from './data-source';

export const DatabaseProviders = [
  {
    provide: REPOSITORY_KEYS.DATA_SOURCE,
    useFactory: async (): Promise<DataSource> => {
      return AppDataSource.initialize();
    },
  },
];
