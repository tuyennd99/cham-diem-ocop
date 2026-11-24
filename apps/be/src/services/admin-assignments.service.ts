import { Injectable, Optional } from '@nestjs/common';
import { ReplaceAssignmentsDto } from '../dtos/admin.dto';
import { AdminAssignmentsRepository } from '../repositories/admin/admin-assignments.repository';
import type { RequestMeta } from '../types/auth';
import {
  CACHE_PREFIXES,
  invalidatePublicCachePrefixes,
} from '../utils/public-cache';
import { RedisService } from './redis.service';

@Injectable()
export class AdminAssignmentsService {
  constructor(
    private readonly assignments: AdminAssignmentsRepository,
    @Optional() private readonly redis?: RedisService,
  ) {}

  listAssignments() {
    return this.assignments.listAssignments();
  }

  async replaceAssignments(
    input: ReplaceAssignmentsDto,
    actorId: string,
    meta: RequestMeta,
  ) {
    const result = await this.assignments.replaceAssignments(
      input.assignments,
      actorId,
      input.reason,
      meta,
    );
    await invalidatePublicCachePrefixes(
      this.redis,
      CACHE_PREFIXES.PUBLIC_PRODUCTS,
    );
    return result;
  }
}
