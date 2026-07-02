import {
  Column,
  Entity,
  Index,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('positions')
@Index(['userAddress', 'asset'], { unique: true })
@Index(['userAddress'])
export class Position {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 42 })
  userAddress: string;

  @Column({ type: 'varchar', length: 42 })
  asset: string;

  @Column({ type: 'varchar', length: 10 })
  symbol: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, default: '0' })
  supplied: string; // wei

  @Column({ type: 'numeric', precision: 78, scale: 0, default: '0' })
  borrowed: string; // wei

  @UpdateDateColumn()
  updatedAt: Date;
}
