import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReferralOutcomeCategory } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';
import { Referrals } from './referrals.entity';

@Entity()
@Index(['referral'], { unique: true })
export class ReferralOutcomes {
  @PrimaryGeneratedColumn()
  id: number;

  @OneToOne(() => Referrals, { onDelete: 'CASCADE' })
  @JoinColumn()
  referral: Referrals;

  @Column({ type: 'enum', enum: ReferralOutcomeCategory })
  category: ReferralOutcomeCategory;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  receivingClinician: Users;

  @Column({ nullable: true })
  department: string;

  @Column({ type: 'text', nullable: true })
  clinicalSummary: string;

  @Column({ type: 'text', nullable: true })
  followUpRecommendation: string;

  @Column({ default: false })
  furtherReferralRequired: boolean;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  submittedBy: Users;

  @Column({ nullable: true })
  completedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
