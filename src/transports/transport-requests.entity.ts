import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { TransportPriority, TransportStatus, TransportType } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';
import { Referrals } from '../referrals/referrals.entity';

/**
 * A transport request is a coordination record, not a dispatch command.
 * Nothing here makes a vehicle available; a human coordinator must explicitly
 * accept and progress every request.
 */
@Entity()
@Index(['status', 'createdAt'])
@Index(['assignedCoordinator', 'status'])
@Index(['referral', 'status'])
export class TransportRequests {
  @PrimaryGeneratedColumn()
  id: number;

  @Index({ unique: true })
  @Column({ nullable: true })
  transportCode: string;

  @ManyToOne(() => Referrals, { onDelete: 'CASCADE' })
  referral: Referrals;

  @ManyToOne(() => Users, { onDelete: 'RESTRICT' })
  requestedBy: Users;

  @Index()
  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  assignedCoordinator: Users;

  @Column({ type: 'text' })
  pickupLocation: string;

  /** Coarse area safe to show to coordinators before assignment. */
  @Column({ nullable: true })
  pickupArea: string;

  @Column()
  destinationFacilityName: string;

  @Column({ type: 'enum', enum: TransportPriority, default: TransportPriority.URGENT })
  priority: TransportPriority;

  @Column({ type: 'enum', enum: TransportType, default: TransportType.AMBULANCE_BASIC })
  transportType: TransportType;

  @Column({ type: 'text', nullable: true })
  specialInstructions: string;

  @Index()
  @Column({ type: 'enum', enum: TransportStatus, default: TransportStatus.REQUESTED })
  status: TransportStatus;

  @Column({ nullable: true })
  assignedAt: Date;

  @Column({ nullable: true })
  acceptedAt: Date;

  @Column({ nullable: true })
  rejectedAt: Date;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ nullable: true })
  pickupConfirmedAt: Date;

  @Column({ nullable: true })
  inTransitAt: Date;

  @Column({ nullable: true })
  arrivedAt: Date;

  @Column({ nullable: true })
  completedAt: Date;

  @Column({ nullable: true })
  cancelledAt: Date;

  @Column({ type: 'text', nullable: true })
  cancellationReason: string;

  @Column({ type: 'int', default: 1 })
  statusVersion: number;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
