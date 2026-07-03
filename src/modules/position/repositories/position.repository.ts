import { Injectable, Inject } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { Position } from '../entities/position.entity';

@Injectable()
export class PositionRepository extends Repository<Position> {
  constructor(@Inject(REPOSITORY_KEYS.DATA_SOURCE) private ds: DataSource) {
    super(Position, ds.createEntityManager());
  }

  async upsertPosition(data: Partial<Position>): Promise<void> {
    await this.upsert(data as Position, ['userAddress', 'asset']);
  }

  async findByUser(userAddress: string): Promise<Position[]> {
    return this.find({ where: { userAddress: userAddress.toLowerCase() } });
  }

  async findAllBorrowers(): Promise<Position[]> {
    return this.createQueryBuilder('p')
      .where('CAST(p.borrowed AS NUMERIC) > 0')
      .getMany();
  }

  /**
   * Aggregates supplied/borrowed totals (wei strings) for a single asset
   * across all users. Used by AnalyticsService as the source of truth for
   * TVL/totalBorrows — the `reserves` table's totalSupply/totalBorrows
   * columns are seeded once at indexer startup and never updated, so they
   * must not be read for these figures.
   */
  async getAssetTotals(
    asset: string,
  ): Promise<{ supplied: string; borrowed: string }> {
    const assetAddress = asset.toLowerCase();
    const row = await this.createQueryBuilder('p')
      .select('SUM(CAST(p.supplied AS NUMERIC))', 'supplied')
      .addSelect('SUM(CAST(p.borrowed AS NUMERIC))', 'borrowed')
      .where('p.asset = :asset', { asset: assetAddress })
      .getRawOne<{ supplied: string | null; borrowed: string | null }>();

    return {
      supplied: row?.supplied ?? '0',
      borrowed: row?.borrowed ?? '0',
    };
  }

  /**
   * Counts distinct users holding a non-zero supplied or borrowed position
   * in any asset — the "active users" figure for the protocol summary.
   */
  async countActiveUsers(): Promise<number> {
    const { count } = await this.createQueryBuilder('p')
      .select('COUNT(DISTINCT p.userAddress)', 'count')
      .where(
        'CAST(p.supplied AS NUMERIC) > 0 OR CAST(p.borrowed AS NUMERIC) > 0',
      )
      .getRawOne<{ count: string }>();

    return Number(count ?? 0);
  }
}
