import { Injectable } from '@nestjs/common';
import {
  computePaginationSkip,
  MAX_PAGINATION_LIMIT,
} from '../dtos/common.dto';
import { PrismaService } from '../prisma/prisma.service';
import { REGISTRATION_UNIT_SELECT } from '../prisma/selects';

export interface RegistrationUnitListQuery {
  page?: number;
  limit?: number;
}

export interface RegistrationUnitInput {
  entityName: string;
  representativeName: string;
  representativeTitle: string;
  contactAddress: string;
  provinceName: string;
  localityName: string;
  localityCode: string | null;
  phone: string | null;
}

@Injectable()
export class RegistrationUnitsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async list(registrantId: string, query: RegistrationUnitListQuery = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? MAX_PAGINATION_LIMIT;
    const skip = computePaginationSkip(page, limit);
    const where = { registrantId };
    const [data, total] = await Promise.all([
      this.prisma.registrationUnit.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }, { id: 'desc' }],
        skip,
        take: limit,
        select: REGISTRATION_UNIT_SELECT,
      }),
      this.prisma.registrationUnit.count({ where }),
    ]);
    return { data, total };
  }

  async create(registrantId: string, input: RegistrationUnitInput) {
    return this.prisma.registrationUnit.create({
      data: {
        registrantId,
        entityName: input.entityName,
        representativeName: input.representativeName,
        representativeTitle: input.representativeTitle,
        contactAddress: input.contactAddress,
        provinceName: input.provinceName,
        localityName: input.localityName,
        localityCode: input.localityCode,
        phone: input.phone,
      },
      select: REGISTRATION_UNIT_SELECT,
    });
  }

  async update(id: string, registrantId: string, input: RegistrationUnitInput) {
    const existing = await this.prisma.registrationUnit.findFirst({
      where: { id, registrantId },
      select: { id: true },
    });
    if (!existing) return null;
    return this.prisma.registrationUnit.update({
      where: { id: existing.id },
      data: {
        entityName: input.entityName,
        representativeName: input.representativeName,
        representativeTitle: input.representativeTitle,
        contactAddress: input.contactAddress,
        provinceName: input.provinceName,
        localityName: input.localityName,
        localityCode: input.localityCode,
        phone: input.phone,
      },
      select: REGISTRATION_UNIT_SELECT,
    });
  }

  async remove(id: string, registrantId: string) {
    const deleted = await this.prisma.registrationUnit.deleteMany({
      where: { id, registrantId },
    });
    return deleted.count > 0;
  }
}
