import {
  Column,
  CreateDateColumn,
  Entity,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('liquidations')
export class Liquidation {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 42 })
  userAddress: string;

  @Column({ type: 'varchar', length: 42 })
  collateralAsset: string;

  @Column({ type: 'varchar', length: 42 })
  debtAsset: string;

  @Column({ type: 'numeric', precision: 78, scale: 0 })
  debtCovered: string; // wei

  @Column({ type: 'numeric', precision: 78, scale: 0 })
  collateralSeized: string; // wei

  @Column({ type: 'numeric', precision: 30, scale: 8, nullable: true })
  profitUsd: string; // 8-decimal string

  @Column({ type: 'varchar', length: 66, nullable: true })
  txHash: string;

  @Column({ type: 'varchar', length: 20, default: 'pending' })
  status: string; // 'pending' | 'success' | 'failed' | 'skipped'

  @CreateDateColumn()
  createdAt: Date;
}
