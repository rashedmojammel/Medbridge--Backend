import { Column, CreateDateColumn, Entity, Index, ManyToOne, PrimaryGeneratedColumn } from 'typeorm';
import { NotificationType } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';

@Entity()
export class Notifications {
  @PrimaryGeneratedColumn()
  id: number;

  @Index()
  @ManyToOne(() => Users, { eager: true, onDelete: 'CASCADE' })
  user: Users; // recipient

  @Column({ type: 'enum', enum: NotificationType })
  type: NotificationType;

  @Column()
  title: string;

  @Column({ type: 'text' })
  body: string;

  @Column({ nullable: true })
  refId: number; // links to consultation/prescription/medicine/etc.

  /**
   * In-app route the user is authorized to open. Deliberately generic because
   * notification payloads must never contain clinical detail.
   */
  @Column({ nullable: true })
  link: string;

  @Index()
  @Column({ default: false })
  isRead: boolean;

  @Index()
  @CreateDateColumn()
  createdAt: Date;
}
