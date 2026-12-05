import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import {
  AuditAction,
  NotificationType,
  ReferralStatus,
  TransportPriority,
  TransportStatus,
  TransportType,
  UserRole,
} from '../auth/user-role.enum';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ReferralStatusHistory } from '../referrals/referral-status-history.entity';
import { Referrals } from '../referrals/referrals.entity';
import { assertReferralTransition } from '../referrals/referral-state-machine';
import { Users } from '../users/users.entity';
import { TransportRequests } from './transport-requests.entity';
import { TransportStatusHistory } from './transport-status-history.entity';
import {
  AssignTransportDto,
  CancelTransportDto,
  CreateTransportRequestDto,
  FindTransportsQueryDto,
  RejectTransportDto,
} from './dtos/transport.dto';
import { assertTransportTransition } from './transport-state-machine';

type Actor = { id: number; role: UserRole; email?: string };

@Injectable()
export class TransportsService {
  constructor(
    @InjectRepository(TransportRequests) private transportRepo: Repository<TransportRequests>,
    @InjectRepository(Users) private usersRepo: Repository<Users>,
    private dataSource: DataSource,
    private notifications: NotificationsService,
    private audit: AuditService,
  ) {}

  /** Used by ReferralsService inside its accept transaction. */
  async createForReferral(
    manager: EntityManager,
    referral: Referrals,
    actor: Actor,
    overrides: Partial<CreateTransportRequestDto> = {},
  ) {
    const repo = manager.getRepository(TransportRequests);
    const priority =
      overrides.priority ??
      (referral.urgency === 'EMERGENCY'
        ? TransportPriority.EMERGENCY
        : referral.urgency === 'URGENT'
          ? TransportPriority.URGENT
          : TransportPriority.ROUTINE);

    const row = repo.create({
      referral: { id: referral.id } as any,
      requestedBy: { id: actor.id } as any,
      pickupLocation:
        overrides.pickupLocation?.trim() ||
        referral.patient?.address ||
        'Pickup address to be confirmed with the patient',
      pickupArea: overrides.pickupArea ?? referral.patient?.village ?? undefined,
      destinationFacilityName: referral.facilityName,
      priority,
      transportType: overrides.transportType ?? TransportType.AMBULANCE_BASIC,
      specialInstructions: overrides.specialInstructions,
      status: TransportStatus.REQUESTED,
    });

    const saved = await repo.save(row);
    saved.transportCode = this.code(saved.id);
    return repo.save(saved);
  }

  private code(id: number) {
    return `TR-${new Date().getFullYear()}-${String(id).padStart(6, '0')}`;
  }

  async findAllFor(actor: Actor, query: FindTransportsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const qb = this.transportRepo
      .createQueryBuilder('t')
      .leftJoinAndSelect('t.referral', 'r')
      .leftJoinAndSelect('r.patient', 'p')
      .leftJoinAndSelect('p.user', 'pu')
      .leftJoinAndSelect('r.destinationFacility', 'df')
      .leftJoinAndSelect('r.referredBy', 'rb')
      .leftJoinAndSelect('t.requestedBy', 'req')
      .leftJoinAndSelect('t.assignedCoordinator', 'ac')
      .orderBy('t.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    if (actor.role === UserRole.TRANSPORT_COORDINATOR) {
      qb.andWhere('(ac.id = :actorId OR t.status = :unassigned)', {
        actorId: actor.id,
        unassigned: TransportStatus.REQUESTED,
      });
      if (query.mine === 'true') qb.andWhere('ac.id = :actorId', { actorId: actor.id });
    } else if (actor.role === UserRole.FACILITY_COORDINATOR) {
      const me = await this.usersRepo.findOne({
        where: { id: actor.id },
        relations: { facility: true },
      });
      if (!me?.facility) return { items: [], total: 0, page, pages: 0 };
      qb.andWhere('df.id = :facilityId', { facilityId: me.facility.id });
    } else if (actor.role !== UserRole.ADMIN) {
      qb.andWhere('(rb.id = :actorId OR pu.id = :actorId)', { actorId: actor.id });
    }

    if (query.status) {
      const statuses = query.status.split(',').map((s) => s.trim()).filter(Boolean);
      qb.andWhere('t.status IN (:...statuses)', { statuses });
    }
    if (query.priority) qb.andWhere('t.priority = :priority', { priority: query.priority });
    if (query.search) {
      qb.andWhere(
        '(t.transportCode ILIKE :s OR t.pickupArea ILIKE :s OR t.pickupLocation ILIKE :s OR t.destinationFacilityName ILIKE :s OR r.referralCode ILIKE :s OR p.fullName ILIKE :s OR p.mrn ILIKE :s)',
        { s: `%${query.search}%` },
      );
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pages: Math.ceil(total / limit) };
  }

  async findOne(id: number, actor: Actor) {
    const row = await this.transportRepo.findOne({
      where: { id },
      relations: {
        referral: { patient: { user: true }, destinationFacility: true, referredBy: true },
        requestedBy: true,
        assignedCoordinator: true,
      },
    });
    if (!row) throw new NotFoundException('Transport request not found');
    await this.assertCanView(row, actor);
    return row;
  }

  async create(dto: CreateTransportRequestDto, actor: Actor) {
    const referral = await this.transportRepo.manager.findOne(Referrals, {
      where: { id: dto.referralId },
      relations: { patient: true, destinationFacility: true, referredBy: true },
    });
    if (!referral) throw new NotFoundException('Referral not found');
    const isReferrer = referral.referredBy?.id === actor.id;
    if (!isReferrer && actor.role !== UserRole.ADMIN) {
      throw new ForbiddenException('Only the referring clinician or an admin can request transport');
    }

    const saved = await this.dataSource.transaction(async (manager) => {
      const row = await this.createForReferral(manager, referral, actor, dto);
      if (
        [
          ReferralStatus.ACCEPTED,
          ReferralStatus.AWAITING_ARRIVAL,
          ReferralStatus.AWAITING_TRANSPORT,
        ].includes(referral.status)
      ) {
        assertReferralTransition(referral.status, ReferralStatus.AWAITING_TRANSPORT);
        referral.status = ReferralStatus.AWAITING_TRANSPORT;
        referral.transportRequired = true;
        referral.statusVersion += 1;
        referral.statusChangedAt = new Date();
        await manager.save(referral);
      }
      return row;
    });

    await this.notifyTransportCoordinators(
      saved.id,
      'Transport requested',
      `A transport request is waiting for a coordinator.`,
    );
    await this.audit.record({
      actor,
      action: AuditAction.CREATE,
      resource: 'transport_requests',
      resourceId: saved.id,
      detail: `Transport requested for referral ${referral.id}`,
    });
    return this.findOne(saved.id, actor);
  }

  async assign(id: number, dto: AssignTransportDto, actor: Actor) {
    if (actor.role !== UserRole.ADMIN) throw new ForbiddenException('Only an admin can assign transport');
    const coordinator = await this.usersRepo.findOne({
      where: { id: dto.coordinatorId, role: UserRole.TRANSPORT_COORDINATOR, isActive: true },
    });
    if (!coordinator) throw new NotFoundException('Transport coordinator not found');

    const saved = await this.transition(id, actor, TransportStatus.ASSIGNED, (row, manager) => {
      row.assignedCoordinator = coordinator;
      row.assignedAt = new Date();
      row.statusVersion += 1;
      return manager.save(row);
    });

    await this.notifications.create(
      coordinator.id,
      NotificationType.TRANSPORT_ASSIGNED,
      'Transport request assigned',
      'A transport request has been assigned to you. Open it for pickup details.',
      saved.id,
      undefined,
      '/transport/requests',
    );
    await this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'transport_requests',
      resourceId: id,
      detail: `Assigned to coordinator ${coordinator.id}`,
    });
    return saved;
  }

  /** A coordinator claims an unassigned request. */
  async accept(id: number, actor: Actor) {
    return this.transition(id, actor, TransportStatus.ACCEPTED, async (row, manager) => {
      if (row.assignedCoordinator && row.assignedCoordinator.id !== actor.id && actor.role !== UserRole.ADMIN) {
        throw new ForbiddenException('This request is assigned to another coordinator');
      }
      if (!row.assignedCoordinator) {
        const me = await manager.findOne(Users, { where: { id: actor.id } });
        if (!me || me.role !== UserRole.TRANSPORT_COORDINATOR) {
          throw new ForbiddenException('Only a transport coordinator can accept transport');
        }
        row.assignedCoordinator = me;
        row.assignedAt = new Date();
      }
      row.acceptedAt = new Date();
      row.statusVersion += 1;
      return manager.save(row);
    });
  }

  async reject(id: number, dto: RejectTransportDto, actor: Actor) {
    return this.transition(id, actor, TransportStatus.REJECTED, async (row, manager) => {
      this.assertAssigned(row, actor);
      row.rejectedAt = new Date();
      row.rejectionReason = dto.reason;
      row.statusVersion += 1;
      const saved = await manager.save(row);
      await this.reopenReferral(saved, actor, `Transport rejected: ${dto.reason}`, manager);
      return saved;
    });
  }

  async markPickup(id: number, actor: Actor) {
    return this.transition(id, actor, TransportStatus.PICKUP_CONFIRMED, async (row, manager) => {
      this.assertAssigned(row, actor);
      row.pickupConfirmedAt = new Date();
      row.statusVersion += 1;
      const saved = await manager.save(row);
      await this.setReferralStatus(saved, ReferralStatus.PICKED_UP, actor, 'Patient picked up', manager);
      return saved;
    });
  }

  async markInTransit(id: number, actor: Actor) {
    return this.transition(id, actor, TransportStatus.IN_TRANSIT, async (row, manager) => {
      this.assertAssigned(row, actor);
      row.inTransitAt = new Date();
      row.statusVersion += 1;
      const saved = await manager.save(row);
      await this.setReferralStatus(saved, ReferralStatus.IN_TRANSIT, actor, 'Patient in transit', manager);
      return saved;
    });
  }

  async markArrived(id: number, actor: Actor) {
    return this.transition(id, actor, TransportStatus.ARRIVED, async (row, manager) => {
      this.assertAssigned(row, actor);
      row.arrivedAt = new Date();
      row.statusVersion += 1;
      const saved = await manager.save(row);
      await this.setReferralStatus(saved, ReferralStatus.ARRIVED, actor, 'Patient arrived at facility', manager);
      return saved;
    });
  }

  async complete(id: number, actor: Actor) {
    return this.transition(id, actor, TransportStatus.COMPLETED, async (row, manager) => {
      this.assertAssigned(row, actor);
      row.completedAt = new Date();
      row.statusVersion += 1;
      return manager.save(row);
    });
  }

  async cancel(id: number, dto: CancelTransportDto, actor: Actor) {
    return this.transition(id, actor, TransportStatus.CANCELLED, async (row, manager) => {
      const isRequester = row.requestedBy?.id === actor.id;
      const isAssigned = row.assignedCoordinator?.id === actor.id;
      if (actor.role !== UserRole.ADMIN && !isRequester && !isAssigned) {
        throw new ForbiddenException('You cannot cancel this transport request');
      }
      row.cancelledAt = new Date();
      row.cancellationReason = dto.reason;
      row.statusVersion += 1;
      const saved = await manager.save(row);
      await this.setReferralStatus(
        saved,
        ReferralStatus.TRANSPORT_CANCELLED,
        actor,
        `Transport cancelled: ${dto.reason}`,
        manager,
      );
      return saved;
    });
  }

  // ---------- internals ----------

  private async transition(
    id: number,
    actor: Actor,
    to: TransportStatus,
    mutate: (
      row: TransportRequests,
      manager: EntityManager,
    ) => Promise<TransportRequests>,
  ) {
    const saved = await this.dataSource.transaction(async (manager) => {
      const row = await manager.findOne(TransportRequests, {
        where: { id },
        relations: {
          referral: { patient: { user: true }, destinationFacility: true, referredBy: true },
          requestedBy: true,
          assignedCoordinator: true,
        },
        lock: { mode: 'pessimistic_write' },
      });
      if (!row) throw new NotFoundException('Transport request not found');
      assertTransportTransition(row.status, to);

      const before = row.status;
      row.status = to;
      const result = await mutate(row, manager);

      await manager.save(
        manager.create(TransportStatusHistory, {
          transport: { id: result.id } as any,
          fromStatus: before,
          toStatus: to,
          actor: { id: actor.id } as any,
        }),
      );
      return result;
    });

    await this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'transport_requests',
      resourceId: id,
      detail: `status -> ${to}`,
    });
    await this.notifyReferralParties(saved, to, actor);
    return this.findOne(id, actor);
  }

  private assertAssigned(row: TransportRequests, actor: Actor) {
    if (actor.role === UserRole.ADMIN) return;
    if (row.assignedCoordinator?.id !== actor.id) {
      throw new ForbiddenException('This transport request is not assigned to you');
    }
  }

  private async setReferralStatus(
    row: TransportRequests,
    status: ReferralStatus,
    actor: Actor,
    note: string,
    manager: EntityManager,
  ) {
    const referral = await manager.findOne(Referrals, {
      where: { id: row.referral.id },
      relations: { patient: { user: true }, destinationFacility: true, referredBy: true },
    });
    if (!referral) return;
    if (referral.status === status) return;
    // A transport event must never overwrite a referral that a facility has
    // already closed; the patient may still have physically moved, but the
    // clinical record stays authoritative.
    if (
      [ReferralStatus.COMPLETED, ReferralStatus.REJECTED, ReferralStatus.CANCELLED].includes(
        referral.status,
      )
    ) {
      return;
    }
    assertReferralTransition(referral.status, status);
    const from = referral.status;
    referral.status = status;
    referral.statusVersion += 1;
    referral.statusChangedAt = new Date();
    if (status === ReferralStatus.ARRIVED) referral.arrivedAt = new Date();
    await manager.save(referral);
    await manager.save(
      manager.create(ReferralStatusHistory, {
        referral: { id: referral.id } as any,
        fromStatus: from,
        toStatus: status,
        actor: { id: actor.id } as any,
        note,
      }),
    );
  }

  private async reopenReferral(
    row: TransportRequests,
    actor: Actor,
    note: string,
    manager: EntityManager,
  ) {
    const referral = await manager.findOne(Referrals, { where: { id: row.referral.id } });
    if (!referral) return;
    if (
      [ReferralStatus.COMPLETED, ReferralStatus.REJECTED, ReferralStatus.CANCELLED].includes(
        referral.status,
      )
    ) {
      return;
    }
    assertReferralTransition(referral.status, ReferralStatus.AWAITING_TRANSPORT);
    const from = referral.status;
    referral.status = ReferralStatus.AWAITING_TRANSPORT;
    referral.statusVersion += 1;
    referral.statusChangedAt = new Date();
    await manager.save(referral);
    await manager.save(
      manager.create(ReferralStatusHistory, {
        referral: { id: referral.id } as any,
        fromStatus: from,
        toStatus: ReferralStatus.AWAITING_TRANSPORT,
        actor: { id: actor.id } as any,
        note,
      }),
    );
  }

  private async assertCanView(row: TransportRequests, actor: Actor) {
    if (actor.role === UserRole.ADMIN) return;
    if (actor.role === UserRole.TRANSPORT_COORDINATOR) {
      if (row.status === TransportStatus.REQUESTED) return;
      if (row.assignedCoordinator?.id === actor.id) return;
    }
    if (row.requestedBy?.id === actor.id) return;
    if (row.referral?.referredBy?.id === actor.id) return;
    if (row.referral?.patient?.user?.id === actor.id) return;
    if (actor.role === UserRole.FACILITY_COORDINATOR && row.referral?.destinationFacility) {
      const me = await this.usersRepo.findOne({
        where: { id: actor.id },
        relations: { facility: true },
      });
      if (me?.facility?.id === row.referral.destinationFacility.id) return;
    }
    throw new ForbiddenException('You do not have access to this transport request');
  }

  private async notifyTransportCoordinators(
    id: number,
    title: string,
    body: string,
  ) {
    await this.notifications.createForRole(
      UserRole.TRANSPORT_COORDINATOR,
      NotificationType.TRANSPORT_REQUESTED,
      title,
      body,
      id,
      undefined,
      '/transport/requests',
    );
  }

  private async notifyReferralParties(
    row: TransportRequests,
    status: TransportStatus,
    actor: Actor,
  ) {
    const referral = row.referral;
    if (!referral) return;
    const title = 'Transport update';
    const body = `Transport status changed to ${status.replace(/_/g, ' ').toLowerCase()}.`;
    const referrerLink =
      referral.referredBy?.role === UserRole.CHW
        ? `/chw/referrals/${referral.id}`
        : `/doctor/referrals/${referral.id}`;

    if (referral.referredBy?.id && referral.referredBy.id !== actor.id) {
      await this.notifications.create(
        referral.referredBy.id,
        NotificationType.TRANSPORT_STATUS,
        title,
        body,
        referral.id,
        undefined,
        referrerLink,
      );
    }
    if (referral.patient?.user?.id) {
      await this.notifications.create(
        referral.patient.user.id,
        NotificationType.TRANSPORT_STATUS,
        title,
        body,
        referral.id,
        undefined,
        '/patient/referrals',
      );
    }
    if (referral.destinationFacility?.id) {
      await this.notifications.createForFacility(
        referral.destinationFacility.id,
        NotificationType.TRANSPORT_STATUS,
        title,
        body,
        referral.id,
        undefined,
        `/facility/referrals/${referral.id}`,
      );
    }
  }
}
