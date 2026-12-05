import { Exclude } from 'class-transformer';
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { ReferralAttachmentKind } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';
import { Referrals } from './referrals.entity';

@Entity()
@Index(['referral', 'createdAt'])
export class ReferralAttachments {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Referrals, { onDelete: 'CASCADE' })
  referral: Referrals;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  uploadedBy: Users;

  @Column({ type: 'enum', enum: ReferralAttachmentKind, default: ReferralAttachmentKind.REFERRAL })
  kind: ReferralAttachmentKind;

  @Column()
  originalName: string;

  /** Private storage key. Never serialized to any client. */
  @Exclude()
  @Column()
  storedName: string;

  @Column()
  mimeType: string;

  @Column({ type: 'int' })
  sizeBytes: number;

  @CreateDateColumn()
  createdAt: Date;
}
