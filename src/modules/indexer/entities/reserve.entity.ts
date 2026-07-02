import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm';

@Entity('reserves')
export class Reserve {
  @PrimaryColumn({ type: 'varchar', length: 42 })
  asset: string;

  @Column({ type: 'varchar', length: 10 })
  symbol: string;

  @Column({ type: 'integer' })
  decimals: number;

  @Column({ type: 'varchar', length: 42 })
  lTokenAddress: string;

  @Column({ type: 'varchar', length: 42 })
  debtTokenAddress: string;

  @Column({ type: 'numeric', precision: 78, scale: 0, default: '0' })
  totalSupply: string; // wei

  @Column({ type: 'numeric', precision: 78, scale: 0, default: '0' })
  totalBorrows: string; // wei

  @Column({ type: 'integer', default: 0 })
  supplyApyBps: number; // basis points

  @Column({ type: 'integer', default: 0 })
  borrowApyBps: number;

  @Column({ type: 'integer', default: 8000 })
  ltvBps: number;

  @Column({ type: 'integer', default: 8250 })
  liquidationThresholdBps: number;

  @Column({ type: 'integer', default: 10500 })
  liquidationBonusBps: number;

  @UpdateDateColumn()
  updatedAt: Date;
}
