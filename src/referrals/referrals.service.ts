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
  ReferralOutcomeCategory,
  ReferralStatus,
  UserRole,
} from '../auth/user-role.enum';
import { AuditService } from '../audit/audit.service';
import { Facilities } from '../facilities/facilities.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { Patients } from '../patients/patients.entity';
import { TransportRequests } from '../transports/transport-requests.entity';
import { TransportsService } from '../transports/transports.service';
import { Users } from '../users/users.entity';
import {
  AcceptReferralDto,
  CancelReferralDto,
  CompleteReferralDto,
  MarkArrivedDto,
  ReferralNoteDto,
  RejectReferralDto,
  UnderCareDto,
} from './dtos/referral-actions.dto';
import { CreateReferralDto } from './dtos/create-referral.dto';
import { FindReferralsQueryDto, UpdateReferralDto } from './dtos/find-referrals-query.dto';
import { ReferralAttachments } from './referral-attachments.entity';
import { ReferralOutcomes } from './referral-outcomes.entity';
import { ReferralStatusHistory } from './referral-status-history.entity';
import { Referrals } from './referrals.entity';
import { assertReferralTransition, TERMINAL_REFERRAL_STATUSES } from './referral-state-machine';

type Actor = { id: number; role: UserRole; email?: string };
type ActorWithFacility = Users;

@Injectable()
export class ReferralsService {
  constructor(
    @InjectRepository(Referrals) private referralsRepo: Repository<Referrals>,
    @InjectRepository(Patients) private patientsRepo: Repository<Patients>,
    @InjectRepository(Users) private usersRepo: Repository<Users>,
    @InjectRepository(Facilities) private facilitiesRepo: Repository<Facilities>,
    @InjectRepository(TransportRequests) private transportRepo: Repository<TransportRequests>,
    @InjectRepository(ReferralStatusHistory) private historyRepo: Repository<ReferralStatusHistory>,
    @InjectRepository(ReferralOutcomes) private outcomesRepo: Repository<ReferralOutcomes>,
    @InjectRepository(ReferralAttachments) private attachmentsRepo: Repository<ReferralAttachments>,
    private dataSource: DataSource,
    private notifications: NotificationsService,
    private audit: AuditService,
    private transports: TransportsService,
  ) {}

  // ---------- create ----------

  async create(dto: CreateReferralDto, actor: Actor) {
    const patient = await this.patientsRepo.findOne({
      where: { id: dto.patientId },
      relations: { user: true },
    });
    if (!patient) throw new NotFoundException('Patient not found');

    let destinationFacility: Facilities | null = null;
    if (dto.destinationFacilityId) {
      destinationFacility = await this.facilitiesRepo.findOne({
        where: { id: dto.destinationFacilityId, isActive: true },
        relations: { services: true },
      });
      if (!destinationFacility) throw new NotFoundException('Receiving facility not found');
      if (!destinationFacility.acceptingReferrals) {
        throw new BadRequestException('That facility is not currently accepting referrals');
      }
    }
    if (!destinationFacility && !dto.facilityName?.trim()) {
      throw new BadRequestException('Choose a receiving facility or provide a facility name');
    }

    const referral = await this.dataSource.transaction(async (manager) => {
      const row = manager.create(Referrals, {
        patient,
        referredBy: { id: actor.id } as any,
        consultation: dto.consultationId ? ({ id: dto.consultationId } as any) : null,
        destinationFacility,
        facilityName: destinationFacility?.name ?? dto.facilityName!.trim(),
        facilityType: dto.facilityType ?? destinationFacility?.type,
        sourceFacilityName: dto.sourceFacilityName,
        department: dto.department,
        specialty: dto.specialty,
        reason: dto.reason.trim(),
        clinicalSummary: dto.clinicalSummary,
        urgency: dto.urgency,
        status: ReferralStatus.SENT,
        statusChangedAt: new Date(),
        requestedServices: dto.requestedServices ?? [],
        transportRequired: dto.transportRequired ?? false,
      });
      let saved = await manager.save(row);
      saved.referralCode = this.referralCode(saved.id);
      saved = await manager.save(saved);

      await manager.save(
        manager.create(ReferralStatusHistory, {
          referral: { id: saved.id } as any,
          toStatus: ReferralStatus.SENT,
          actor: { id: actor.id } as any,
          note: 'Referral created',
        }),
      );
      return saved;
    });

    await this.afterCreateNotifications(referral, patient);
    this.audit.record({
      actor,
      action: AuditAction.CREATE,
      resource: 'referrals',
      resourceId: referral.id,
      detail: `${dto.urgency} referral to facility ${referral.destinationFacility?.id ?? 'free-text'}`,
    });

    return this.findOne(referral.id, actor);
  }

  private referralCode(id: number) {
    return `REF-${new Date().getFullYear()}-${String(id).padStart(6, '0')}`;
  }

  private async afterCreateNotifications(referral: Referrals, patient: Patients) {
    if (referral.destinationFacility?.id) {
      await this.notifications.createForFacility(
        referral.destinationFacility.id,
        NotificationType.REFERRAL_RECEIVED,
        'New referral received',
        'A referral has been sent to your facility. Open the referral to review it.',
        referral.id,
        undefined,
        `/facility/referrals/${referral.id}`,
      );
    }
    if (patient.user?.id) {
      // No clinical detail in the notification body; the authorized page shows it.
      await this.notifications.create(
        patient.user.id,
        NotificationType.REFERRAL_CREATED,
        'Referral created',
        'A referral has been created for you. Open it to see the next steps.',
        referral.id,
        undefined,
        '/patient/referrals',
      );
    }
    if (referral.urgency === 'EMERGENCY') {
      await this.notifications.createForRole(
        UserRole.ADMIN,
        NotificationType.EMERGENCY_ALERT,
        'Emergency referral raised',
        'An emergency referral is waiting for receiving-facility acknowledgement.',
        referral.id,
        undefined,
        '/admin/referrals',
      );
    }
  }

  // ---------- read ----------

  async findAllFor(actor: Actor, query: FindReferralsQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const me = await this.usersRepo.findOne({
      where: { id: actor.id },
      relations: { facility: true },
    });

    const qb = this.referralsRepo
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.patient', 'p')
      .leftJoinAndSelect('p.user', 'pu')
      .leftJoinAndSelect('r.referredBy', 'rb')
      .leftJoinAndSelect('r.destinationFacility', 'df')
      .leftJoinAndSelect('r.consultation', 'c')
      .orderBy('r.createdAt', 'DESC')
      .skip((page - 1) * limit)
      .take(limit);

    switch (actor.role) {
      case UserRole.DOCTOR:
      case UserRole.CHW:
        qb.andWhere('rb.id = :actorId', { actorId: actor.id });
        break;
      case UserRole.PATIENT:
        qb.andWhere('pu.id = :actorId', { actorId: actor.id });
        break;
      case UserRole.FACILITY_COORDINATOR:
        if (!me?.facility?.id) {
          return { items: [], total: 0, page, pages: 0 };
        }
        qb.andWhere('df.id = :facilityId', { facilityId: me.facility.id });
        break;
      case UserRole.TRANSPORT_COORDINATOR:
        // Only referrals with a transport request assigned to this coordinator.
        qb.andWhere(
          `EXISTS (SELECT 1 FROM transport_requests t WHERE t."referralId" = r.id AND t."assignedCoordinatorId" = :actorId)`,
          { actorId: actor.id },
        );
        break;
      case UserRole.ADMIN:
        break;
      default:
        qb.andWhere('1 = 0');
    }

    if (query.status) {
      const statuses = query.status.split(',').map((s) => s.trim()).filter(Boolean);
      qb.andWhere('r.status IN (:...statuses)', { statuses });
    }
    if (query.urgency) qb.andWhere('r.urgency = :urgency', { urgency: query.urgency });
    if (query.destinationFacilityId) {
      qb.andWhere('df.id = :destinationFacilityId', {
        destinationFacilityId: query.destinationFacilityId,
      });
    }
    if (query.patientId) qb.andWhere('p.id = :patientId', { patientId: query.patientId });
    if (query.search) {
      qb.andWhere(
        '(p.fullName ILIKE :s OR p.mrn ILIKE :s OR r.facilityName ILIKE :s OR r.referralCode ILIKE :s OR r.department ILIKE :s)',
        { s: `%${query.search}%` },
      );
    }

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pages: Math.ceil(total / limit) };
  }

  /** Retained as an array for the patient-record timeline. */
  async findForPatient(patientId: number, actor: Actor) {
    const me = await this.usersRepo.findOne({
      where: { id: actor.id },
      relations: { facility: true },
    });
    if (actor.role === UserRole.PATIENT) {
      const patient = await this.patientsRepo.findOne({
        where: { id: patientId },
        relations: { user: true },
      });
      if (!patient || patient.user?.id !== actor.id) {
        throw new ForbiddenException('You can only view your own referrals');
      }
    }

    const rows = await this.referralsRepo.find({
      where: { patient: { id: patientId } },
      relations: { referredBy: true, destinationFacility: true, consultation: true },
      order: { createdAt: 'DESC' },
      take: 100,
    });

    if (actor.role === UserRole.FACILITY_COORDINATOR) {
      if (!me?.facility?.id) return [];
      return rows.filter((r) => r.destinationFacility?.id === me.facility.id);
    }
    if (
      actor.role === UserRole.DOCTOR ||
      actor.role === UserRole.CHW
    ) {
      return rows.filter((r) => r.referredBy?.id === actor.id);
    }
    return rows;
  }

  async findOne(id: number, actor: Actor) {
    const referral = await this.referralsRepo.findOne({
      where: { id },
      relations: {
        patient: { user: true },
        referredBy: true,
        destinationFacility: { services: true },
        consultation: true,
        acceptedBy: true,
        assignedClinician: true,
        arrivalConfirmedBy: true,
      },
    });
    if (!referral) throw new NotFoundException('Referral not found');
    await this.assertCanView(referral, actor);

    const [history, attachments, outcomeRecord] = await Promise.all([
      this.historyRepo.find({
        where: { referral: { id } },
        relations: { actor: true },
        order: { createdAt: 'ASC' },
      }),
      this.attachmentsRepo.find({
        where: { referral: { id } },
        relations: { uploadedBy: true },
        order: { createdAt: 'ASC' },
      }),
      this.outcomesRepo.findOne({ where: { referral: { id } }, relations: { receivingClinician: true } }),
    ]);

    // Keep the entity instance so the global ClassSerializerInterceptor still
    // strips @Exclude fields (e.g. password) from nested relations.
    (referral as any).history = history;
    (referral as any).attachments = attachments.map((a) => ({
      id: a.id,
      kind: a.kind,
      originalName: a.originalName,
      mimeType: a.mimeType,
      sizeBytes: a.sizeBytes,
      uploadedBy: a.uploadedBy
        ? { id: a.uploadedBy.id, fullName: a.uploadedBy.fullName, role: a.uploadedBy.role }
        : null,
      createdAt: a.createdAt,
    }));
    (referral as any).outcomeRecord = outcomeRecord
      ? {
          ...outcomeRecord,
          receivingClinician: outcomeRecord.receivingClinician
            ? {
                id: outcomeRecord.receivingClinician.id,
                fullName: outcomeRecord.receivingClinician.fullName,
                role: outcomeRecord.receivingClinician.role,
              }
            : null,
        }
      : null;
    return referral;
  }

  // ---------- facility workflow ----------

  async review(id: number, dto: ReferralNoteDto, actor: Actor) {
    await this.mutate(id, actor, ReferralStatus.UNDER_REVIEW, async (row, manager) => {
      this.assertFacilityManager(row, await this.loadActor(actor));
      await this.saveHistory(manager, row.id, row.status, ReferralStatus.UNDER_REVIEW, actor, dto.note);
    });

    await this.notifyReferrer(id, 'Referral under review', 'The receiving facility is reviewing the referral.');
    return this.findOne(id, actor);
  }

  async accept(id: number, dto: AcceptReferralDto, actor: Actor) {
    let transportCreated = false;

    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockReferral(manager, id);
      const me = await this.loadActor(actor);
      this.assertFacilityManager(row, me);
      if (row.status === ReferralStatus.ACCEPTED || row.status === ReferralStatus.AWAITING_ARRIVAL) {
        return;
      }
      assertReferralTransition(row.status, ReferralStatus.ACCEPTED);
      await this.saveHistory(manager, row.id, row.status, ReferralStatus.ACCEPTED, actor, dto.note);

      const assignedClinician = dto.assignedClinicianId
        ? await manager.findOne(Users, { where: { id: dto.assignedClinicianId } })
        : null;
      if (dto.assignedClinicianId && !assignedClinician) {
        throw new NotFoundException('Assigned clinician not found');
      }

      row.status = ReferralStatus.ACCEPTED;
      row.acceptedAt = new Date();
      row.acceptedBy = me;
      row.department = dto.department ?? row.department;
      row.assignedDepartment = dto.department ?? row.assignedDepartment;
      row.assignedClinician = assignedClinician;
      row.expectedArrivalAt = dto.expectedArrivalAt ? new Date(dto.expectedArrivalAt) : row.expectedArrivalAt;
      row.arrivalInstructions = dto.arrivalInstructions;
      row.statusVersion += 1;
      row.statusChangedAt = new Date();
      await manager.save(row);

      if (row.transportRequired) {
        await this.transports.createForReferral(manager, row, actor);
        transportCreated = true;
        assertReferralTransition(row.status, ReferralStatus.AWAITING_TRANSPORT);
        await this.saveHistory(
          manager,
          row.id,
          ReferralStatus.ACCEPTED,
          ReferralStatus.AWAITING_TRANSPORT,
          actor,
          'Transport requested',
        );
        row.status = ReferralStatus.AWAITING_TRANSPORT;
      } else {
        assertReferralTransition(row.status, ReferralStatus.AWAITING_ARRIVAL);
        await this.saveHistory(
          manager,
          row.id,
          ReferralStatus.ACCEPTED,
          ReferralStatus.AWAITING_ARRIVAL,
          actor,
          'Expected to arrive at the facility',
        );
        row.status = ReferralStatus.AWAITING_ARRIVAL;
      }
      row.statusChangedAt = new Date();
      await manager.save(row);
    });

    const referral = await this.referralsRepo.findOne({ where: { id }, relations: { patient: { user: true } } });
    if (referral) {
      await this.notifyReferrer(id, 'Referral accepted', 'The receiving facility accepted the referral.');
      await this.notifyPatient(
        referral,
        'Referral accepted',
        'The receiving facility accepted your referral. Open it for arrival instructions.',
      );
      if (transportCreated) {
        await this.notifications.createForRole(
          UserRole.TRANSPORT_COORDINATOR,
          NotificationType.TRANSPORT_REQUESTED,
          'Transport requested',
          'A referral needs transport. Open the transport queue to coordinate pickup.',
          id,
          undefined,
          '/transport/requests',
        );
      }
    }

    this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'referrals',
      resourceId: id,
      detail: 'Accepted by receiving facility',
    });
    return this.findOne(id, actor);
  }

  async reject(id: number, dto: RejectReferralDto, actor: Actor) {
    await this.mutate(id, actor, ReferralStatus.REJECTED, async (row, manager) => {
      this.assertFacilityManager(row, await this.loadActor(actor));
      if (!dto.reason?.trim()) throw new BadRequestException('A rejection reason is required');
      await this.saveHistory(manager, row.id, row.status, ReferralStatus.REJECTED, actor, dto.reason.trim());
    }, (row) => {
      row.rejectionReason = dto.reason.trim();
      row.closedAt = new Date();
    });

    await this.notifyReferrer(id, 'Referral declined', 'The receiving facility declined the referral. Open it for the reason.');
    await this.notifyPatientById(id, 'Referral update', 'The receiving facility could not accept the referral. Contact your clinician for the next step.');
    this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'referrals',
      resourceId: id,
      detail: 'Rejected by receiving facility',
    });
    return this.findOne(id, actor);
  }

  async markArrived(id: number, dto: MarkArrivedDto, actor: Actor) {
    await this.mutate(
      id,
      actor,
      ReferralStatus.ARRIVED,
      async (row, manager) => {
        this.assertFacilityManager(row, await this.loadActor(actor));
        await this.saveHistory(manager, row.id, row.status, ReferralStatus.ARRIVED, actor, dto.note);
      },
      (row) => {
        row.arrivedAt = new Date();
        row.arrivalConfirmedBy = { id: actor.id } as any;
        row.handoverNotes = dto.handoverNotes;
      },
    );

    await this.notifyReferrer(id, 'Patient arrived', 'The receiving facility confirmed the patient arrived.');
    await this.notifyPatientById(id, 'Arrival confirmed', 'The receiving facility confirmed your arrival.');
    this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'referrals',
      resourceId: id,
      detail: 'Arrival confirmed',
    });
    return this.findOne(id, actor);
  }

  async underCare(id: number, dto: UnderCareDto, actor: Actor) {
    await this.mutate(
      id,
      actor,
      ReferralStatus.UNDER_CARE,
      async (row, manager) => {
        this.assertFacilityManager(row, await this.loadActor(actor));
        await this.saveHistory(manager, row.id, row.status, ReferralStatus.UNDER_CARE, actor, dto.note);
      },
      async (row, manager) => {
        row.underCareAt = new Date();
        row.department = dto.department ?? row.department;
        row.assignedDepartment = dto.department ?? row.assignedDepartment;
        if (dto.assignedClinicianId) {
          const clinician = await manager.findOne(Users, { where: { id: dto.assignedClinicianId } });
          if (!clinician) throw new NotFoundException('Assigned clinician not found');
          row.assignedClinician = clinician;
        }
      },
    );

    await this.notifyReferrer(id, 'Patient under care', 'The patient is now under the receiving facility’s care.');
    this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'referrals',
      resourceId: id,
      detail: 'Patient under care',
    });
    return this.findOne(id, actor);
  }

  async complete(id: number, dto: CompleteReferralDto, actor: Actor, allowReferrer = false) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockReferral(manager, id);
      const me = await this.loadActor(actor);
      if (allowReferrer) {
        this.assertReferrerOrAdmin(row, actor);
      } else {
        this.assertFacilityManager(row, me);
      }

      const from = row.status;
      assertReferralTransition(from, ReferralStatus.COMPLETED);
      await this.saveHistory(manager, row.id, from, ReferralStatus.COMPLETED, actor, 'Outcome recorded');

      const receivingClinician = dto.receivingClinicianId
        ? await manager.findOne(Users, { where: { id: dto.receivingClinicianId } })
        : null;
      if (dto.receivingClinicianId && !receivingClinician) {
        throw new NotFoundException('Receiving clinician not found');
      }

      let outcome = await manager.findOne(ReferralOutcomes, { where: { referral: { id } } });
      if (!outcome) outcome = manager.create(ReferralOutcomes, { referral: { id: row.id } as any });
      outcome.category = dto.category;
      outcome.clinicalSummary = dto.clinicalSummary;
      outcome.followUpRecommendation = dto.followUpRecommendation;
      outcome.furtherReferralRequired = dto.furtherReferralRequired ?? false;
      outcome.receivingClinician = receivingClinician;
      outcome.department = dto.department ?? row.department;
      outcome.submittedBy = me;
      outcome.completedAt = new Date();
      await manager.save(outcome);

      row.status = ReferralStatus.COMPLETED;
      row.outcome = dto.clinicalSummary ?? row.outcome;
      row.closedAt = new Date();
      row.statusVersion += 1;
      row.statusChangedAt = new Date();
      await manager.save(row);
    });

    await this.notifyReferrer(
      id,
      'Referral outcome recorded',
      'The receiving facility recorded an outcome. Open the referral to read it.',
    );
    await this.notifyPatientById(
      id,
      'Referral outcome recorded',
      'The receiving facility recorded an outcome for your referral. Open it to read the follow-up advice.',
    );
    this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'referrals',
      resourceId: id,
      detail: `Completed with outcome ${dto.category}`,
    });
    return this.findOne(id, actor);
  }

  async cancel(id: number, dto: CancelReferralDto, actor: Actor) {
    await this.mutate(
      id,
      actor,
      ReferralStatus.CANCELLED,
      async (row, manager) => {
        this.assertReferrerOrAdmin(row, actor);
        await this.saveHistory(manager, row.id, row.status, ReferralStatus.CANCELLED, actor, dto.reason.trim());
      },
      (row) => {
        row.cancelledAt = new Date();
        row.cancelReason = dto.reason.trim();
        row.closedAt = new Date();
      },
    );

    await this.notifyFacilityById(id, 'Referral cancelled', 'A referral sent to your facility was cancelled. Open it for details.');
    this.audit.record({
      actor,
      action: AuditAction.UPDATE,
      resource: 'referrals',
      resourceId: id,
      detail: 'Cancelled by referring clinician',
    });
    return this.findOne(id, actor);
  }

  /** Legacy PATCH endpoint retained so existing clients keep working. */
  async update(id: number, dto: UpdateReferralDto, actor: Actor) {
    if (!dto.status && dto.outcome === undefined) {
      throw new BadRequestException('Nothing to update');
    }
    if (dto.status === ReferralStatus.COMPLETED) {
      return this.complete(
        id,
        {
          category: ReferralOutcomeCategory.OTHER,
          clinicalSummary: dto.outcome,
        },
        actor,
        true,
      );
    }
    if (dto.status === ReferralStatus.CANCELLED) {
      return this.cancel(id, { reason: dto.outcome?.trim() || 'Cancelled by referring clinician' }, actor);
    }
    if (dto.status === ReferralStatus.ACKNOWLEDGED || dto.status === ReferralStatus.UNDER_REVIEW) {
      const me = await this.loadActor(actor);
      const row = await this.lockReferral(this.dataSource.manager, id);
      if (me.role === UserRole.FACILITY_COORDINATOR) {
        return this.review(id, { note: dto.outcome }, actor);
      }
      this.assertReferrerOrAdmin(row, actor);
      await this.mutate(id, actor, ReferralStatus.ACKNOWLEDGED, async (r, manager) => {
        await this.saveHistory(manager, r.id, r.status, ReferralStatus.ACKNOWLEDGED, actor, dto.outcome);
      });
      return this.findOne(id, actor);
    }
    throw new BadRequestException('Use the dedicated referral action for this status');
  }

  // ---------- internals ----------

  private async loadActor(actor: Actor): Promise<Users> {
    const me = await this.usersRepo.findOne({
      where: { id: actor.id },
      relations: { facility: true },
    });
    if (!me) throw new ForbiddenException('User not found');
    return me;
  }

  private async lockReferral(manager: EntityManager, id: number) {
    const row = await manager.findOne(Referrals, {
      where: { id },
      relations: {
        patient: { user: true },
        destinationFacility: true,
        referredBy: true,
      },
      lock: { mode: 'pessimistic_write' },
    });
    if (!row) throw new NotFoundException('Referral not found');
    return row;
  }

  private async mutate(
    id: number,
    actor: Actor,
    to: ReferralStatus,
    beforeSave: (row: Referrals, manager: EntityManager) => Promise<void>,
    extra?: (row: Referrals, manager: EntityManager) => void | Promise<void>,
  ) {
    await this.dataSource.transaction(async (manager) => {
      const row = await this.lockReferral(manager, id);
      const from = row.status;
      assertReferralTransition(from, to);
      await beforeSave(row, manager);
      row.status = to;
      row.statusVersion += 1;
      row.statusChangedAt = new Date();
      if (extra) await extra(row, manager);
      await manager.save(row);
      if (from !== to) {
        // beforeSave owns the history note; mutate only records when it did not.
        const already = await manager.count(ReferralStatusHistory, {
          where: { referral: { id }, fromStatus: from, toStatus: to },
        });
        if (!already) {
          await manager.save(
            manager.create(ReferralStatusHistory, {
              referral: { id } as any,
              fromStatus: from,
              toStatus: to,
              actor: { id: actor.id } as any,
            }),
          );
        }
      }
    });
  }

  private async saveHistory(
    manager: EntityManager,
    referralId: number,
    from: ReferralStatus | null,
    to: ReferralStatus,
    actor: Actor,
    note?: string,
  ) {
    await manager.save(
      manager.create(ReferralStatusHistory, {
        referral: { id: referralId } as any,
        fromStatus: from,
        toStatus: to,
        actor: { id: actor.id } as any,
        note,
      }),
    );
  }

  private assertFacilityManager(row: Referrals, me: Users) {
    if (me.role === UserRole.ADMIN) return;
    if (
      me.role === UserRole.FACILITY_COORDINATOR &&
      me.facility?.id &&
      row.destinationFacility?.id === me.facility.id
    ) {
      return;
    }
    throw new ForbiddenException('Only the receiving facility can act on this referral');
  }

  private assertReferrerOrAdmin(row: Referrals, actor: Actor) {
    if (actor.role === UserRole.ADMIN) return;
    if (row.referredBy?.id === actor.id) return;
    throw new ForbiddenException('Only the referring clinician or an admin can do this');
  }

  private async assertCanView(referral: Referrals, actor: Actor) {
    if (actor.role === UserRole.ADMIN) return;
    if (referral.referredBy?.id === actor.id) return;
    if (referral.patient?.user?.id === actor.id) return;
    if (actor.role === UserRole.FACILITY_COORDINATOR) {
      const me = await this.loadActor(actor);
      if (me.facility?.id && referral.destinationFacility?.id === me.facility.id) return;
    }
    if (actor.role === UserRole.TRANSPORT_COORDINATOR) {
      const assigned = await this.transportRepo.count({
        where: {
          referral: { id: referral.id },
          assignedCoordinator: { id: actor.id },
        },
      });
      if (assigned > 0) return;
    }
    throw new ForbiddenException('You do not have access to this referral');
  }

  private async notifyReferrer(id: number, title: string, body: string) {
    const referral = await this.referralsRepo.findOne({
      where: { id },
      relations: { referredBy: true },
    });
    if (!referral?.referredBy?.id) return;
    const link =
      referral.referredBy.role === UserRole.CHW
        ? `/chw/referrals/${id}`
        : `/doctor/referrals/${id}`;
    await this.notifications.create(
      referral.referredBy.id,
      NotificationType.REFERRAL_ACCEPTED,
      title,
      body,
      id,
      undefined,
      link,
    );
  }

  private async notifyPatient(referral: Referrals, title: string, body: string) {
    if (!referral.patient?.user?.id) return;
    await this.notifications.create(
      referral.patient.user.id,
      NotificationType.REFERRAL_OUTCOME,
      title,
      body,
      referral.id,
      undefined,
      '/patient/referrals',
    );
  }

  private async notifyPatientById(id: number, title: string, body: string) {
    const referral = await this.referralsRepo.findOne({
      where: { id },
      relations: { patient: { user: true } },
    });
    if (referral) await this.notifyPatient(referral, title, body);
  }

  private async notifyFacilityById(id: number, title: string, body: string) {
    const referral = await this.referralsRepo.findOne({
      where: { id },
      relations: { destinationFacility: true },
    });
    if (!referral?.destinationFacility?.id) return;
    await this.notifications.createForFacility(
      referral.destinationFacility.id,
      NotificationType.REFERRAL_CANCELLED,
      title,
      body,
      id,
      undefined,
      `/facility/referrals/${id}`,
    );
  }
}
