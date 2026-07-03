import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('chain_events')
@Index(['eventName', 'blockNumber'])
@Index(['userAddress'])
@Index(['txHash', 'logIndex'], { unique: true })
export class ChainEvent {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 32 })
  eventName: string; // 'Supply' | 'Borrow' | 'Repay' | 'Withdraw' | 'Liquidation' | 'FlashLoan'

  @Column({ type: 'varchar', length: 42 })
  userAddress: string;

  @Column({ type: 'varchar', length: 42 })
  asset: string;

  @Column({ type: 'numeric', precision: 78, scale: 0 })
  amount: string; // wei string

  @Column({ type: 'varchar', length: 66 })
  txHash: string;

  @Column({ type: 'integer' })
  logIndex: number;

  @Column({ type: 'integer' })
  blockNumber: number;

  @Column({ type: 'jsonb', nullable: true })
  metadata: Record<string, any>; // extra fields (collateralAsset, debtToCover, etc.)

  @CreateDateColumn()
  indexedAt: Date;
}
