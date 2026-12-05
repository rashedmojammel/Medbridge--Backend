import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { AppointmentStatus } from '../auth/user-role.enum';
import { Patients } from '../patients/patients.entity';
import { Users } from '../users/users.entity';

@Entity()
@Index(['status', 'reminderSent', 'scheduledAt'])
export class Appointments {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @ManyToOne(() => Patients, { eager: true })
  patient: Patients;

  @Index()
  @ManyToOne(() => Users, { eager: true })
  doctor: Users;

  @Index()
  @Column({ type: 'timestamptz' })
  scheduledAt: Date;

  @Column({ default: 'FOLLOW_UP_CHAT' })
  type: string;

  @Index()
  @Column({ type: 'enum', enum: AppointmentStatus, default: AppointmentStatus.SCHEDULED })
  status: AppointmentStatus;

  @Column({ nullable: true })
  cancelReason: string;

  @Index()
  @ManyToOne(() => Users, { nullable: true })
  createdBy: Users;

  @Column({ default: false })
  reminderSent: boolean;

  @CreateDateColumn()
  createdAt: Date;
}
