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
}
