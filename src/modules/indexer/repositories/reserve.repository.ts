import { Injectable, Inject } from '@nestjs/common';
import { DataSource, Repository } from 'typeorm';
import { REPOSITORY_KEYS } from '../../../commons/constants';
import { Reserve } from '../entities/reserve.entity';

@Injectable()
export class ReserveRepository extends Repository<Reserve> {
  constructor(
    @Inject(REPOSITORY_KEYS.DATA_SOURCE)
    private readonly dataSource: DataSource,
  ) {
    super(Reserve, dataSource.createEntityManager());
  }

  async upsertReserve(data: Partial<Reserve>): Promise<void> {
    await this.upsert(data as Reserve, ['asset']);
  }

  async findAll(): Promise<Reserve[]> {
    return this.find();
  }

  async findByAsset(asset: string): Promise<Reserve | null> {
    return this.findOne({ where: { asset: asset.toLowerCase() } });
  }
}
