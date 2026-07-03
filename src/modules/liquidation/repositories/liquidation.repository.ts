import { Injectable, Inject } from '@nestjs/common';
import { DataSource, MoreThanOrEqual, Repository } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { Liquidation } from '../entities/liquidation.entity';

@Injectable()
export class LiquidationRepository extends Repository<Liquidation> {
  constructor(
    @Inject(REPOSITORY_KEYS.DATA_SOURCE)
    private readonly dataSource: DataSource,
  ) {
    super(Liquidation, dataSource.createEntityManager());
  }

  // Named createRecord (not `create`) — see PriceSnapshotRepository for
  // rationale. Reused by Task 8's liquidation execution flow.
  async createRecord(data: Partial<Liquidation>): Promise<Liquidation> {
    return this.save(this.create(data));
  }

  // Used by Task 8 to update status/txHash after execution attempts.
  async updateStatus(
    id: string,
    status: string,
    txHash?: string,
  ): Promise<void> {
    await this.update(id, {
      status,
      ...(txHash ? { txHash } : {}),
    });
  }

  async findRecent(limit: number): Promise<Liquidation[]> {
    return this.find({
      order: { createdAt: 'DESC' },
      take: limit,
    });
  }

  async countSince(date: Date): Promise<number> {
    return this.count({
      where: { createdAt: MoreThanOrEqual(date) },
    });
  }
}
