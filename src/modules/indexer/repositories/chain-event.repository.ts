import { Injectable, Inject } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { ChainEvent } from '../entities/chain-event.entity';

@Injectable()
export class ChainEventRepository extends Repository<ChainEvent> {
  constructor(
    @Inject(REPOSITORY_KEYS.DATA_SOURCE)
    private readonly dataSource: DataSource,
  ) {
    super(ChainEvent, dataSource.createEntityManager());
  }

  async createEvent(data: Partial<ChainEvent>): Promise<ChainEvent> {
    const existing = await this.findOne({
      where: { txHash: data.txHash, logIndex: data.logIndex },
    });
    if (existing) return existing;
    const entity = this.create(data);
    return this.save(entity);
  }

  async findByUser(userAddress: string): Promise<ChainEvent[]> {
    return this.find({
      where: { userAddress: userAddress.toLowerCase() },
      order: { blockNumber: 'DESC' },
    });
  }
}
