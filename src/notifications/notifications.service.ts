import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { EntityManager, Repository } from 'typeorm';
import { NotificationType, UserRole } from '../auth/user-role.enum';
import { Users } from '../users/users.entity';
import { Notifications } from './notifications.entity';
import { NotificationsGateway } from './notifications.gateway';

/**
 * Shared infrastructure module. Other modules (triage, prescriptions, medicines,
 * appointments, consultations, referrals, transport) inject this service and call
 * create()/createForRole() instead of writing to the notifications table directly.
 *
 * Notifications are persisted first and then pushed to the recipient's private
 * Socket.IO room. A push failure must never roll back or fail the database write.
 */
@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notifications) private notifRepo: Repository<Notifications>,
    @InjectRepository(Users) private usersRepo: Repository<Users>,
    private readonly gateway: NotificationsGateway,
  ) {}

  /** Accepts an optional transaction manager so callers can include this in their own transaction */
  async create(
    userId: number,
    type: NotificationType,
    title: string,
    body: string,
    refId?: number,
    manager?: EntityManager,
    link?: string,
  ) {
    const repo = manager ? manager.getRepository(Notifications) : this.notifRepo;
    const saved = await repo.save(
      repo.create({ user: { id: userId } as any, type, title, body, refId, link }),
    ) as Notifications;
    this.push(saved);
    return saved;
  }

  /** Notify every active user of a given role (e.g. all admins, all pharmacists) */
  async createForRole(
    role: UserRole,
    type: NotificationType,
    title: string,
    body: string,
    refId?: number,
    manager?: EntityManager,
    link?: string,
  ) {
    const usersRepo = manager ? manager.getRepository(Users) : this.usersRepo;
    const users = await usersRepo.find({ where: { role, isActive: true } });
    if (!users.length) return;

    const repo = manager ? manager.getRepository(Notifications) : this.notifRepo;
    const saved: Notifications[] = await repo.save(
      users.map((u) =>
        repo.create({ user: { id: u.id } as any, type, title, body, refId, link }),
      ),
    );
    saved.forEach((n) => this.push(n));
    return saved;
  }

  /** Notify every active coordinator scoped to a receiving facility. */
  async createForFacility(
    facilityId: number,
    type: NotificationType,
    title: string,
    body: string,
    refId?: number,
    manager?: EntityManager,
    link?: string,
  ) {
    const usersRepo = manager ? manager.getRepository(Users) : this.usersRepo;
    const users = await usersRepo.find({
      where: {
        role: UserRole.FACILITY_COORDINATOR,
        isActive: true,
        facility: { id: facilityId },
      } as any,
    });
    if (!users.length) return;

    const repo = manager ? manager.getRepository(Notifications) : this.notifRepo;
    const saved: Notifications[] = await repo.save(
      users.map((u) =>
        repo.create({ user: { id: u.id } as any, type, title, body, refId, link }),
      ),
    );
    saved.forEach((n) => this.push(n));
    return saved;
  }

  /** FR-9.2 */
  async listFor(userId: number, unreadOnly = false) {
    const where: any = { user: { id: userId } };
    if (unreadOnly) where.isRead = false;
    // Cap the payload — the bell panel never renders more than a screenful.
    const notifications = await this.notifRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: 200,
    });
    const unreadCount = await this.notifRepo.count({ where: { user: { id: userId }, isRead: false } });
    return { notifications, unreadCount };
  }

  async markRead(id: number, userId: number) {
    await this.notifRepo.update({ id, user: { id: userId } }, { isRead: true });
    return { success: true };
  }

  async markAllRead(userId: number) {
    await this.notifRepo.update({ user: { id: userId }, isRead: false }, { isRead: true });
    return { success: true };
  }

  private push(n: Notifications) {
    try {
      this.gateway.emitToUser(n.user?.id ?? (n.user as any)?.id, {
        id: n.id,
        type: n.type,
        title: n.title,
        body: n.body,
        refId: n.refId,
        link: n.link,
        createdAt: n.createdAt,
      });
    } catch {
      // Push is best-effort; the polling notification bell still picks it up.
    }
  }
}
