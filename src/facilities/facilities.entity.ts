import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AvailabilityStatus, FacilityType } from '../auth/user-role.enum';
import { FacilityServices } from './facility-services.entity';

/**
 * A receiving healthcare facility.
 *
 * Availability is deliberately modelled as evidence, not as a live promise:
 * VERIFIED means a coordinator/admin verified it, REPORTED means the facility
 * told us, UNKNOWN means we do not know. The UI must never present UNKNOWN or
 * stale data as confirmed capacity.
 */
@Entity()
@Index(['name'])
@Index(['district'])
@Index(['type'])
@Index(['isActive', 'acceptingReferrals'])
export class Facilities {
  @PrimaryGeneratedColumn()
  id: number;

  @Column()
  name: string;

  @Column({ type: 'enum', enum: FacilityType, default: FacilityType.DISTRICT_HOSPITAL })
  type: FacilityType;

  @Column({ type: 'text' })
  address: string;

  @Index()
  @Column()
  district: string;

  @Column({ nullable: true })
  upazila: string;

  /** Optional coordinates for a future map integration; business logic never depends on a provider. */
  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  latitude: string;

  @Column({ type: 'decimal', precision: 9, scale: 6, nullable: true })
  longitude: string;

  @Column({ nullable: true })
  phone: string;

  @Column({ nullable: true })
  email: string;

  @Column({ nullable: true })
  contactPerson: string;

  @Column({ type: 'text', nullable: true })
  operatingHours: string;

  @Column({ default: false })
  emergencyAvailable: boolean;

  @Column({ type: 'enum', enum: AvailabilityStatus, default: AvailabilityStatus.UNKNOWN })
  emergencyAvailability: AvailabilityStatus;

  @Column({ default: true })
  acceptingReferrals: boolean;

  @Column({ type: 'text', nullable: true })
  referralInstructions: string;

  /** True only when an administrator has checked the facility record. */
  @Column({ default: false })
  isVerified: boolean;

  @Column({ nullable: true })
  lastVerifiedAt: Date;

  @Column({ default: true })
  isActive: boolean;

  @OneToMany(() => FacilityServices, (service) => service.facility)
  services: FacilityServices[];

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
