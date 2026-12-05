import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ReferralStatus } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';
import { Referrals } from './referrals.entity';

/** Append-only timeline. Status rules live in referral-state-machine.ts. */
@Entity()
@Index(['referral', 'createdAt'])
export class ReferralStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Referrals, { onDelete: 'CASCADE' })
  referral: Referrals;

  @Column({ type: 'enum', enum: ReferralStatus, nullable: true })
  fromStatus: ReferralStatus | null;

  @Column({ type: 'enum', enum: ReferralStatus })
  toStatus: ReferralStatus;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  actor: Users;

  /** Short operational note only - never paste clinical notes into this column. */
  @Column({ type: 'text', nullable: true })
  note: string;

  @CreateDateColumn()
  createdAt: Date;
}
