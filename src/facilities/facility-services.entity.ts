import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from 'typeorm';
import { AvailabilityStatus } from '../auth/user-role.enum';
import { Facilities } from './facilities.entity';

@Entity()
@Index(['facility', 'name'], { unique: true })
@Index(['specialty'])
export class FacilityServices {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => Facilities, (facility) => facility.services, { onDelete: 'CASCADE' })
  facility: Facilities;

  @Column()
  name: string;

  @Column({ nullable: true })
  specialty: string;

  @Column({ default: false })
  isEmergency: boolean;

  @Column({ type: 'enum', enum: AvailabilityStatus, default: AvailabilityStatus.UNKNOWN })
  availability: AvailabilityStatus;

  @Column({ type: 'text', nullable: true })
  notes: string;

  @Column({ nullable: true })
  lastUpdatedAt: Date;

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;
}
