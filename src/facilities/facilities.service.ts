import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Facilities } from './facilities.entity';
import { FacilityServices } from './facility-services.entity';
import {
  CreateFacilityDto,
  FindFacilitiesQueryDto,
  UpdateFacilityDto,
} from './dtos/facility.dto';

/**
 * Facility discovery. Only verified/active records are presented as available;
 * callers must still treat availability as evidence, not a guaranteed booking.
 */
@Injectable()
export class FacilitiesService {
  constructor(
    @InjectRepository(Facilities) private facilitiesRepo: Repository<Facilities>,
    private dataSource: DataSource,
  ) {}

  async findAll(query: FindFacilitiesQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

    const qb = this.facilitiesRepo
      .createQueryBuilder('f')
      .leftJoinAndSelect('f.services', 's')
      .where('f.isActive = true')
      .orderBy('f.isVerified', 'DESC')
      .addOrderBy('f.name', 'ASC')
      .skip((page - 1) * limit)
      .take(limit);

    if (query.search) {
      qb.andWhere(
        '(f.name ILIKE :s OR f.district ILIKE :s OR f.upazila ILIKE :s OR f.address ILIKE :s)',
        { s: `%${query.search}%` },
      );
    }
    if (query.district) qb.andWhere('f.district = :district', { district: query.district });
    if (query.type) qb.andWhere('f.type = :type', { type: query.type });
    if (query.emergency === 'true') qb.andWhere('f.emergencyAvailable = true');
    if (query.accepting === 'true') qb.andWhere('f.acceptingReferrals = true');

    const [items, total] = await qb.getManyAndCount();
    return { items, total, page, pages: Math.ceil(total / limit) };
  }

  async findOne(id: number) {
    const facility = await this.facilitiesRepo.findOne({
      where: { id },
      relations: { services: true },
    });
    if (!facility) throw new NotFoundException('Facility not found');
    return facility;
  }

  async create(dto: CreateFacilityDto) {
    const { services, ...fields } = dto;
    return this.dataSource.transaction(async (manager) => {
      const facility = await manager.save(
        manager.create(Facilities, {
          ...fields,
          emergencyAvailability: fields.emergencyAvailability,
        }),
      );

      if (services?.length) {
        await manager.save(
          services.map((s) =>
            manager.create(FacilityServices, {
              facility,
              name: s.name,
              specialty: s.specialty,
              isEmergency: s.isEmergency ?? false,
              availability: s.availability,
              notes: s.notes,
              lastUpdatedAt: new Date(),
            }),
          ),
        );
      }
      return manager.findOne(Facilities, {
        where: { id: facility.id },
        relations: { services: true },
      });
    });
  }

  async update(id: number, dto: UpdateFacilityDto) {
    const { services, ...fields } = dto;
    return this.dataSource.transaction(async (manager) => {
      const facility = await manager.findOne(Facilities, { where: { id } });
      if (!facility) throw new NotFoundException('Facility not found');

      Object.assign(facility, fields);
      if (fields.type || fields.address || fields.district) facility.lastVerifiedAt = new Date();
      await manager.save(facility);

      if (services) {
        await manager.delete(FacilityServices, { facility: { id } });
        if (services.length) {
          await manager.save(
            services.map((s) =>
              manager.create(FacilityServices, {
                facility,
                name: s.name,
                specialty: s.specialty,
                isEmergency: s.isEmergency ?? false,
                availability: s.availability,
                notes: s.notes,
                lastUpdatedAt: new Date(),
              }),
            ),
          );
        }
      }

      return manager.findOne(Facilities, {
        where: { id },
        relations: { services: true },
      });
    });
  }

  /** Soft delete: existing referrals keep their destination for audit purposes. */
  async deactivate(id: number) {
    const facility = await this.facilitiesRepo.findOne({ where: { id } });
    if (!facility) throw new NotFoundException('Facility not found');
    facility.isActive = false;
    facility.acceptingReferrals = false;
    return this.facilitiesRepo.save(facility);
  }
}
