import { Injectable, Inject } from '@nestjs/common';
import { DataSource, MoreThanOrEqual, Repository } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { PriceSnapshot } from '../entities/price-snapshot.entity';

@Injectable()
export class PriceSnapshotRepository extends Repository<PriceSnapshot> {
  constructor(
    @Inject(REPOSITORY_KEYS.DATA_SOURCE)
    private readonly dataSource: DataSource,
  ) {
    super(PriceSnapshot, dataSource.createEntityManager());
  }

  // Named createSnapshot (not `create`) — TypeORM's base Repository.create()
  // is synchronous and does not persist; shadowing it with different
  // (async, persisting) semantics would be a footgun for callers.
  async createSnapshot(data: Partial<PriceSnapshot>): Promise<PriceSnapshot> {
    return this.save(this.create(data));
  }

  async findByAssetSince(asset: string, since: Date): Promise<PriceSnapshot[]> {
    return this.find({
      where: {
        asset: asset.toLowerCase(),
        snapshotAt: MoreThanOrEqual(since),
      },
      order: { snapshotAt: 'ASC' },
    });
  }
}
