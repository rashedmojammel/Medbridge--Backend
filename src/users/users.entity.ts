import { Exclude } from 'class-transformer';
import {
  Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import { UserRole } from '../auth/user-role.enum';
import { Facilities } from '../facilities/facilities.entity';

@Entity()
@Index(['role', 'isActive'])
export class Users {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  fullName: string;

  @Column({ unique: true })
  email: string;

  @Column({ nullable: true })
  phone: string;

  @Exclude() // never serialized in any response
  @Column()
  password: string;

  @Column({ type: 'enum', enum: UserRole, default: UserRole.PATIENT })
  role: UserRole;

  @Column({ default: false })
  isPublic: boolean;

  @Column({ default: true })
  isActive: boolean;

  @Column({ nullable: true })
  profileImage: string;

  /**
   * Receiving-facility scope for FACILITY_COORDINATOR accounts. Resource-level
   * authorization always re-checks this against the referral's destination
   * facility instead of trusting a role name or an ID supplied by the client.
   */
  @Index()
  @ManyToOne(() => Facilities, { nullable: true, onDelete: 'SET NULL' })
  facility: Facilities;

  /** Free-text provider/organisation name for TRANSPORT_COORDINATOR accounts. */
  @Column({ nullable: true })
  transportProvider: string;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // @Column({ type: 'varchar', nullable: true })
  // resetPasswordTokenHash: string | null;

  // @Column({ type: 'timestamp', nullable: true })
  // resetPasswordExpires: Date | null
}
