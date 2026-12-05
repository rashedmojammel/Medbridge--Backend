import { Exclude } from 'class-transformer';
import {
  Column, CreateDateColumn, Entity, Index, PrimaryGeneratedColumn, UpdateDateColumn,
} from 'typeorm';
import { UserRole } from '../auth/user-role.enum';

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

  @CreateDateColumn()
  createdAt: Date;

  @UpdateDateColumn()
  updatedAt: Date;

  // @Column({ type: 'varchar', nullable: true })
  // resetPasswordTokenHash: string | null;

  // @Column({ type: 'timestamp', nullable: true })
  // resetPasswordExpires: Date | null
}
