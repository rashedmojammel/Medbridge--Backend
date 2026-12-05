import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TransportStatus } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';
import { TransportRequests } from './transport-requests.entity';

@Entity()
@Index(['transport', 'createdAt'])
export class TransportStatusHistory {
  @PrimaryGeneratedColumn()
  id: number;

  @ManyToOne(() => TransportRequests, { onDelete: 'CASCADE' })
  transport: TransportRequests;

  @Column({ type: 'enum', enum: TransportStatus, nullable: true })
  fromStatus: TransportStatus | null;

  @Column({ type: 'enum', enum: TransportStatus })
  toStatus: TransportStatus;

  @ManyToOne(() => Users, { nullable: true, onDelete: 'SET NULL' })
  actor: Users;

  @Column({ type: 'text', nullable: true })
  note: string;

  @CreateDateColumn()
  createdAt: Date;
}
