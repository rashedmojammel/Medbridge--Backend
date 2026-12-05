import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { ReferralStatus, ReferralUrgency } from '../auth/user-role.enum';
import { Consultations } from '../consultations/consultations.entity';
import { Facilities } from '../facilities/facilities.entity';
import { Patients } from '../patients/patients.entity';
import { Users } from '../users/users.entity';

/**
 * The escape hatch out of remote care. A referral records the decision to send
 * a patient to a physical facility and now carries the receiving facility's
 * acceptance, arrival/hand-over and outcome so the loop can actually close.
 *
 * facilityName/facilityType are retained for rows created before the facility
 * directory existed. New referrals always link destinationFacility as well.
 */
@Entity()
@Index(['status', 'createdAt'])
@Index(['destinationFacility', 'status'])
@Index(['patient', 'createdAt'])
@Index(['referredBy', 'createdAt'])
@Index(['urgency', 'status'])
@Index(['status', 'updatedAt'])
export class Referrals {
  @PrimaryGeneratedColumn()
  id: number;

  /** Human-readable referral ID. Unique when present (legacy rows may be backfilled). */
  @Index({ unique: true })
  @Column({ nullable: true })
  referralCode: string;

  @Index()
  @ManyToOne(() => Patients, { eager: true })
  patient: Patients;

  @Index()
  @ManyToOne(() => Users, { eager: true })
  referredBy: Users; // doctor or CHW

  @ManyToOne(() => Consultations, { nullable: true })
  consultation: Consultations;

  /** Set when the referring clinician works from a known facility. */
  @Column({ nullable: true })
  sourceFacilityName: string;

  @Index()
  @ManyToOne(() => Facilities, { nullable: true, onDelete: 'SET NULL' })
  destinationFacility: Facilities;

  @Column()
  facilityName: string;

  @Column({ nullable: true })
  facilityType: string; // kept as text for legacy rows/free-text referrals

  @Column({ nullable: true })
  department: string;

  @Column({ nullable: true })
  specialty: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'text', nullable: true })
  clinicalSummary: string;

  @Column({ type: 'enum', enum: ReferralUrgency, default: ReferralUrgency.ROUTINE })
  urgency: ReferralUrgency;

  @Index()
  @Column({ type: 'enum', enum: ReferralStatus, default: ReferralStatus.SENT })
  status: ReferralStatus;

  /** Comma-separated only for legacy compatibility; written through the DTO array. */
  @Column({ type: 'simple-array', nullable: true })
  requestedServices: string[];

  @Column({ default: false })
  transportRequired: boolean;

  @Column({ type: 'text', nullable: true })
  outcome: string; // legacy free-text outcome retained for old rows

  @Column({ nullable: true })
  acceptedAt: Date;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  acceptedBy: Users;

  @Column({ type: 'text', nullable: true })
  rejectionReason: string;

  @Column({ nullable: true })
  assignedDepartment: string;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  assignedClinician: Users;

  @Column({ type: 'text', nullable: true })
  arrivalInstructions: string;

  @Column({ nullable: true })
  expectedArrivalAt: Date;

  @Column({ nullable: true })
  arrivedAt: Date;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  arrivalConfirmedBy: Users;

  @Column({ type: 'text', nullable: true })
  handoverNotes: string;

  @Column({ nullable: true })
  underCareAt: Date;

  @Column({ nullable: true })
  closedAt: Date;

  @Column({ nullable: true })
  cancelledAt: Date;

  @Column({ type: 'text', nullable: true })
  cancelReason: string;

  /** Optimistic concurrency token; every accepted state change increments it. */
  @Column({ type: 'int', default: 1 })
  statusVersion: number;

  @Column({ nullable: true })
  statusChangedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
