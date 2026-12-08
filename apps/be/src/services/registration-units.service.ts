import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { RegistrationUnitQuery } from '@ocop/shared';
import {
  computePaginationSkip,
  MAX_PAGINATION_LIMIT,
  toPaginatedResponse,
} from '../dtos/common.dto';
import type { RegistrationUnitWriteDto } from '../dtos/products.dto';
import { RegistrationUnitsRepository } from '../repositories/registration-units.repository';

@Injectable()
export class RegistrationUnitsService {
  constructor(private readonly repository: RegistrationUnitsRepository) {}

  async list(registrantId: string, query: RegistrationUnitQuery = {}) {
    const page = query.page ?? 1;
    const limit = query.limit ?? MAX_PAGINATION_LIMIT;
    computePaginationSkip(page, limit);
    const { data, total } = await this.repository.list(registrantId, {
      page,
      limit,
    });
    return toPaginatedResponse(data, total, page, limit);
  }

  create(registrantId: string, input: RegistrationUnitWriteDto) {
    return this.repository.create(
      registrantId,
      this.normalizeRegistrationUnitInput(input),
    );
  }

  async update(
    id: string,
    registrantId: string,
    input: RegistrationUnitWriteDto,
  ) {
    const updated = await this.repository.update(
      id,
      registrantId,
      this.normalizeRegistrationUnitInput(input),
    );
    if (!updated) {
      throw new NotFoundException('Registration unit not found');
    }
    return updated;
  }

  async remove(id: string, registrantId: string) {
    const removed = await this.repository.remove(id, registrantId);
    if (!removed) {
      throw new NotFoundException('Registration unit not found');
    }
    return { deleted: true };
  }

  private normalizeRegistrationUnitInput(input: RegistrationUnitWriteDto) {
    return {
      entityName: this.requiredText(input.entityName, 'Entity name'),
      representativeName: this.requiredText(
        input.representativeName,
        'Representative name',
      ),
      representativeTitle: this.requiredText(
        input.representativeTitle,
        'Representative title',
      ),
      contactAddress: this.requiredText(
        input.contactAddress,
        'Contact address',
      ),
      provinceName: this.requiredText(input.provinceName, 'Province name'),
      localityName: this.requiredText(input.localityName, 'Locality name'),
      localityCode: input.localityCode?.trim() || null,
      phone: input.phone?.trim() || null,
    };
  }

  private requiredText(value: string, label: string) {
    const trimmed = value.trim();
    if (!trimmed) throw new BadRequestException(`${label} is required`);
    return trimmed;
  }
}
