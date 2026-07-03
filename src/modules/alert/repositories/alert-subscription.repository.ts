import { Injectable, Inject } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { AlertSubscription } from '../entities/alert-subscription.entity';

@Injectable()
export class AlertSubscriptionRepository extends Repository<AlertSubscription> {
  constructor(
    @Inject(REPOSITORY_KEYS.DATA_SOURCE)
    private readonly dataSource: DataSource,
  ) {
    super(AlertSubscription, dataSource.createEntityManager());
  }

  // Named upsertSubscription (not the bare `upsert`) — TypeORM's base
  // Repository.upsert() requires a conflict-path (2nd arg) that callers
  // must supply explicitly; wrapping it here pins the conflict column to
  // userAddress so callers can't accidentally omit it.
  async upsertSubscription(data: Partial<AlertSubscription>): Promise<void> {
    await this.upsert(data, ['userAddress']);
  }

  async deleteByAddress(userAddress: string): Promise<void> {
    await this.delete({ userAddress: userAddress.toLowerCase() });
  }

  async findByAddress(userAddress: string): Promise<AlertSubscription | null> {
    return this.findOne({
      where: { userAddress: userAddress.toLowerCase() },
    });
  }
}
