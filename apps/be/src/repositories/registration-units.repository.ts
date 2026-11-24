import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { REGISTRATION_UNIT_SELECT } from '../prisma/selects';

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

  async list(registrantId: string) {
    return this.prisma.registrationUnit.findMany({
      where: { registrantId },
      orderBy: [{ updatedAt: 'desc' }, { createdAt: 'desc' }],
      select: REGISTRATION_UNIT_SELECT,
    });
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
