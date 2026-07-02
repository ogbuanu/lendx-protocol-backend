import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

@Entity('alert_subscriptions')
@Index(['userAddress'], { unique: true })
export class AlertSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 42 })
  userAddress: string;

  @Column({ type: 'varchar', length: 254 })
  email: string;

  @Column({ type: 'numeric', precision: 10, scale: 4, default: '1.1' })
  alertThreshold: string; // HF value (e.g. '1.1')

  @CreateDateColumn()
  createdAt: Date;
}
