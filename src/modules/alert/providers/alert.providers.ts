import { DataSource } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { AlertSubscriptionRepository } from '../repositories/alert-subscription.repository';

export const AlertProviders = [
  {
    provide: REPOSITORY_KEYS.ALERT_SUBSCRIPTION_REPOSITORY,
    useFactory: (ds: DataSource) => new AlertSubscriptionRepository(ds),
    inject: [REPOSITORY_KEYS.DATA_SOURCE],
  },
];
