import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('price_snapshots')
@Index(['asset', 'snapshotAt'])
export class PriceSnapshot {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 42 })
  asset: string;

  @Column({ type: 'varchar', length: 10 })
  symbol: string;

  @Column({ type: 'numeric', precision: 30, scale: 8 })
  priceUsd: string; // 8-decimal string

  @Column({ type: 'integer' })
  supplyApyBps: number;

  @Column({ type: 'integer' })
  borrowApyBps: number;

  @Column({ type: 'numeric', precision: 78, scale: 0 })
  totalSupply: string;

  @Column({ type: 'numeric', precision: 78, scale: 0 })
  totalBorrows: string;

  @CreateDateColumn({ name: 'snapshot_at' })
  snapshotAt: Date;
}
