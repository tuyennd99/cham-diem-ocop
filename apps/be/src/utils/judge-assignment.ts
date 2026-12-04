import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { EvaluationStatus, Prisma, ProductStatus } from '@prisma/client';
import type {
  ApprovalJudgeCandidate,
  ManagingAgencySummary,
} from '@ocop/shared';
import type { PrismaService } from '../prisma/prisma.service';
import {
  ACTIVE_JUDGE_WHERE,
  activeJudgeUserSql,
  isActiveJudgeUser,
  MANAGING_AGENCY_SUMMARY_SELECT,
  ORG_UNIT_WITH_FULL_AGENCY_SELECT,
  USER_ROLE_LINK_SELECT,
} from '../prisma/selects';
import { databaseObject } from '../prisma/sql';

export type ScoringDb = PrismaService | Prisma.TransactionClient;
export type ScoringAssignmentMode = 'per-product' | 'legacy';
export type AgencyResolutionMode = 'display' | 'assignment';
export type JudgeProductAccessKind = 'score' | 'read' | 'attachment';
export type ProductRosterPolicy = 'active-judges' | 'scoring';

export const OPEN_SCORING_PRODUCT_STATUSES = [
  ProductStatus.SUBMITTED,
  ProductStatus.APPROVED,
  ProductStatus.SCORING,
] as const;

const PER_PRODUCT_QUEUE_STATUSES = [
  ProductStatus.APPROVED,
  ProductStatus.SCORING,
  ProductStatus.COMPLETED,
] as const;

const PER_PRODUCT_OPEN_STATUSES = [
  ProductStatus.APPROVED,
  ProductStatus.SCORING,
] as const;

export interface RequiredAgencySource {
  readonly requiredAgencySnapshot: Prisma.JsonValue | null | undefined;
  readonly categoryAgencies: readonly ManagingAgencySummary[];
  readonly activeAgencyIds?: ReadonlySet<string>;
}

export interface JudgeProductAccessInput {
  readonly mode: ScoringAssignmentMode;
  readonly access: JudgeProductAccessKind;
  readonly productStatus: ProductStatus;
  readonly isActiveJudge: boolean;
  readonly hasActivePerProductAssignment: boolean;
  readonly hasLegacyCategoryAssignment: boolean;
  readonly evaluationStatus?: EvaluationStatus | null;
}

export type JudgeProductAccessDecision =
  | {
      readonly allowed: true;
      readonly mode: ScoringAssignmentMode;
      readonly reason: 'active-assignment' | 'excluded-evaluation';
    }
  | {
      readonly allowed: false;
      readonly reason:
        'not-assigned' | 'product-not-open' | 'evaluation-not-found';
    };

export interface ProductScoringSummaryInput {
  readonly totalPerProductAssignments: number;
  readonly activePerProductJudgeIds: readonly string[];
  readonly legacyJudgeIds: readonly string[];
  readonly submittedJudgeIds: readonly string[];
}

export interface ProductScoringSummary {
  readonly mode: ScoringAssignmentMode;
  readonly assignedJudgeIds: string[];
  readonly assignedJudgeCount: number;
  readonly submittedEvaluationCount: number;
  readonly pendingEvaluationCount: number;
}

export const ELIGIBLE_JUDGE_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  verified: true,
  isActive: true,
  createdAt: true,
  organizationUnit: {
    select: {
      ...ORG_UNIT_WITH_FULL_AGENCY_SELECT,
      isActive: true,
    },
  },
} satisfies Prisma.UserSelect;

export type EligibleJudgeRecord = Prisma.UserGetPayload<{
  select: typeof ELIGIBLE_JUDGE_SELECT;
}>;

const PRODUCT_ACCESS_JUDGE_SELECT = {
  id: true,
  fullName: true,
  kind: true,
  isActive: true,
  verified: true,
  userRoles: USER_ROLE_LINK_SELECT,
  organizationUnit: {
    select: { id: true, code: true, name: true },
  },
} satisfies Prisma.UserSelect;

export interface ResolvedJudgeProductAccess {
  readonly mode: ScoringAssignmentMode;
  readonly reason: 'active-assignment' | 'excluded-evaluation';
  readonly criterionIds: string[];
  readonly judge: {
    readonly id: string;
    readonly fullName: string;
    readonly organizationUnit: {
      readonly id: string;
      readonly code: string;
      readonly name: string;
    } | null;
  };
}

export interface ProductRosterEntry {
  readonly judgeId: string;
  readonly mustSubmitToComplete: boolean;
  readonly criterionIds: readonly string[];
}

export interface ProductRoster {
  readonly productId: string;
  readonly mode: ScoringAssignmentMode;
  readonly totalPerProductAssignments: number;
  readonly entries: readonly ProductRosterEntry[];
  readonly activeJudgeIds: readonly string[];
}

export interface JudgeProgressRow {
  readonly judgeId: string;
  readonly fullName: string;
  readonly assigned: number;
  readonly submitted: number;
}

function parseSnapshotAgencies(
  raw: Prisma.JsonValue | null | undefined,
): ManagingAgencySummary[] {
  if (!Array.isArray(raw)) return [];
  const items: ManagingAgencySummary[] = [];
  for (const entry of raw) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
    const rec = entry as Record<string, unknown>;
    if (
      typeof rec.id === 'string' &&
      typeof rec.code === 'string' &&
      typeof rec.name === 'string'
    ) {
      items.push({
        id: rec.id,
        code: rec.code,
        name: rec.name,
        order: typeof rec.order === 'number' ? rec.order : 0,
        isActive: typeof rec.isActive === 'boolean' ? rec.isActive : true,
      });
    }
  }
  return items;
}

function sortAgencies(
  agencies: readonly ManagingAgencySummary[],
): ManagingAgencySummary[] {
  return [...agencies].sort(
    (a, b) => (a.order ?? 0) - (b.order ?? 0) || a.code.localeCompare(b.code),
  );
}

/**
 * Resolves required managing agencies for historical display or live assignment.
 */
export function resolveRequiredAgencies(
  source: RequiredAgencySource,
  mode: AgencyResolutionMode,
): ManagingAgencySummary[] {
  const snapshotAgencies = parseSnapshotAgencies(
    source.requiredAgencySnapshot,
  ).filter((agency) => agency.isActive);

  if (mode === 'display') {
    if (snapshotAgencies.length > 0) {
      return snapshotAgencies;
    }
    return sortAgencies(
      source.categoryAgencies.filter((agency) => agency.isActive),
    );
  }

  const inactiveCategoryAgencyIds = new Set(
    source.categoryAgencies
      .filter((agency) => !agency.isActive)
      .map((agency) => agency.id),
  );
  const isLiveActive = (agency: ManagingAgencySummary) =>
    agency.isActive &&
    !inactiveCategoryAgencyIds.has(agency.id) &&
    (source.activeAgencyIds === undefined ||
      source.activeAgencyIds.has(agency.id));

  if (snapshotAgencies.length > 0) {
    return snapshotAgencies.filter(isLiveActive);
  }
  return sortAgencies(source.categoryAgencies.filter(isLiveActive));
}

function isStatusIn(
  status: ProductStatus,
  allowed: readonly ProductStatus[],
): boolean {
  return allowed.includes(status);
}

/**
 * Pure access decision across assignment mode, access intent, product status, and evaluation status.
 */
export function evaluateJudgeProductAccess(
  input: JudgeProductAccessInput,
): JudgeProductAccessDecision {
  const isExcluded = input.evaluationStatus === EvaluationStatus.EXCLUDED;

  if (input.mode === 'per-product') {
    const activeAssigned =
      input.hasActivePerProductAssignment && input.isActiveJudge;
    if (input.access === 'score') {
      if (!activeAssigned) {
        return { allowed: false, reason: 'not-assigned' };
      }
      if (!isStatusIn(input.productStatus, PER_PRODUCT_QUEUE_STATUSES)) {
        return { allowed: false, reason: 'product-not-open' };
      }
      return {
        allowed: true,
        mode: 'per-product',
        reason: 'active-assignment',
      };
    }

    if (!activeAssigned && !isExcluded) {
      return { allowed: false, reason: 'not-assigned' };
    }
    if (!isStatusIn(input.productStatus, PER_PRODUCT_QUEUE_STATUSES)) {
      return { allowed: false, reason: 'product-not-open' };
    }
    return {
      allowed: true,
      mode: 'per-product',
      reason: activeAssigned ? 'active-assignment' : 'excluded-evaluation',
    };
  }

  const legacyAssigned =
    input.hasLegacyCategoryAssignment && input.isActiveJudge;
  if (input.access === 'score') {
    if (!legacyAssigned) {
      return { allowed: false, reason: 'not-assigned' };
    }
    if (!isStatusIn(input.productStatus, OPEN_SCORING_PRODUCT_STATUSES)) {
      return { allowed: false, reason: 'product-not-open' };
    }
    return { allowed: true, mode: 'legacy', reason: 'active-assignment' };
  }

  if (!legacyAssigned && !isExcluded) {
    return { allowed: false, reason: 'not-assigned' };
  }
  if (isStatusIn(input.productStatus, OPEN_SCORING_PRODUCT_STATUSES)) {
    return {
      allowed: true,
      mode: 'legacy',
      reason: legacyAssigned ? 'active-assignment' : 'excluded-evaluation',
    };
  }
  if (input.productStatus === ProductStatus.COMPLETED) {
    const completedReadable =
      input.evaluationStatus === EvaluationStatus.SUBMITTED || isExcluded;
    if (completedReadable) {
      return {
        allowed: true,
        mode: 'legacy',
        reason: isExcluded ? 'excluded-evaluation' : 'active-assignment',
      };
    }
    return {
      allowed: false,
      reason:
        input.access === 'read' ? 'evaluation-not-found' : 'product-not-open',
    };
  }
  return { allowed: false, reason: 'product-not-open' };
}

/**
 * Summarizes assigned/submitted/pending counts while latching mode on total per-product records.
 */
export function summarizeProductScoring(
  input: ProductScoringSummaryInput,
): ProductScoringSummary {
  const mode: ScoringAssignmentMode =
    input.totalPerProductAssignments > 0 ? 'per-product' : 'legacy';
  const assignedJudgeIds = [
    ...new Set(
      mode === 'per-product'
        ? input.activePerProductJudgeIds
        : input.legacyJudgeIds,
    ),
  ];
  const assignedSet = new Set(assignedJudgeIds);
  const submittedSet = new Set(
    input.submittedJudgeIds.filter((judgeId) => assignedSet.has(judgeId)),
  );
  return {
    mode,
    assignedJudgeIds,
    assignedJudgeCount: assignedJudgeIds.length,
    submittedEvaluationCount: submittedSet.size,
    pendingEvaluationCount: assignedJudgeIds.length - submittedSet.size,
  };
}

function sqlStatusList(statuses: readonly ProductStatus[]): Prisma.Sql {
  return Prisma.join(
    statuses.map(
      (status) => Prisma.sql`${status}::${databaseObject('ProductStatus')}`,
    ),
  );
}

/**
 * Builds equivalent Prisma and raw SQL filters for the judge's product queue.
 */
export function judgeQueueFilter(judgeId: string): {
  readonly prisma: Prisma.ProductWhereInput;
  readonly sql: (productAlias?: 'p') => Prisma.Sql;
} {
  const perProductStatuses = [...PER_PRODUCT_QUEUE_STATUSES];
  const legacyStatuses = [...OPEN_SCORING_PRODUCT_STATUSES];

  const prisma: Prisma.ProductWhereInput = {
    OR: [
      {
        judgeAssignments: {
          some: {
            judgeId,
            isActive: true,
            judge: { is: ACTIVE_JUDGE_WHERE },
          },
        },
        status: { in: perProductStatuses },
      },
      {
        evaluations: {
          some: {
            judgeId,
            status: EvaluationStatus.EXCLUDED,
          },
        },
        status: { in: perProductStatuses },
      },
      {
        judgeAssignments: { none: {} },
        category: {
          assignments: {
            some: {
              judgeId,
              judge: { is: ACTIVE_JUDGE_WHERE },
            },
          },
        },
        status: { in: legacyStatuses },
      },
    ],
  };

  const sql = (productAlias: 'p' = 'p'): Prisma.Sql => {
    const p = Prisma.raw(productAlias);
    const perProductStatusSql = sqlStatusList(perProductStatuses);
    const legacyStatusSql = sqlStatusList(legacyStatuses);
    return Prisma.sql`(
      (
        ${p}."status" IN (${perProductStatusSql})
        AND EXISTS (
          SELECT 1 FROM ${databaseObject('product_judge_assignments')} pja
          JOIN ${databaseObject('users')} ju ON ju."id" = pja."judgeId"
          WHERE pja."productId" = ${p}."id"
            AND pja."judgeId" = ${judgeId}
            AND pja."isActive" = true
            AND ${activeJudgeUserSql('ju')}
        )
      )
      OR (
        ${p}."status" IN (${perProductStatusSql})
        AND EXISTS (
          SELECT 1 FROM ${databaseObject('evaluations')} ev
          WHERE ev."productId" = ${p}."id"
            AND ev."judgeId" = ${judgeId}
            AND ev."status" = ${EvaluationStatus.EXCLUDED}::${databaseObject('EvaluationStatus')}
        )
      )
      OR (
        ${p}."status" IN (${legacyStatusSql})
        AND NOT EXISTS (
          SELECT 1 FROM ${databaseObject('product_judge_assignments')} pja2
          WHERE pja2."productId" = ${p}."id"
        )
        AND EXISTS (
          SELECT 1 FROM ${databaseObject('judge_assignments')} ja
          JOIN ${databaseObject('users')} ju ON ju."id" = ja."judgeId"
          WHERE ja."categoryId" = ${p}."categoryId"
            AND ja."judgeId" = ${judgeId}
            AND ${activeJudgeUserSql('ju')}
        )
      )
    )`;
  };

  return { prisma, sql };
}

/**
 * Builds the Prisma category visibility filter for a judge across all 3 access branches.
 */
export function judgeVisibleCategoryWhere(
  judgeId: string,
): Prisma.ProductCategoryWhereInput {
  return {
    OR: [
      {
        assignments: {
          some: {
            judgeId,
            judge: { is: ACTIVE_JUDGE_WHERE },
          },
        },
      },
      {
        products: {
          some: {
            judgeAssignments: {
              some: {
                judgeId,
                isActive: true,
                judge: { is: ACTIVE_JUDGE_WHERE },
              },
            },
          },
        },
      },
      {
        agencyLinks: {
          some: {
            agency: {
              is: {
                isActive: true,
                organizationUnits: {
                  some: {
                    isActive: true,
                    users: {
                      some: {
                        id: judgeId,
                        ...ACTIVE_JUDGE_WHERE,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  };
}

/**
 * Locks categories then users in global lock order and rejects if any judge has open scoring work.
 */
export async function assertNoOpenScoringWork(
  tx: Prisma.TransactionClient,
  scope:
    | { readonly judgeIds: readonly string[] }
    | { readonly organizationUnitId: string },
  conflictMessage: string,
): Promise<void> {
  let judgeIds: string[];
  if ('judgeIds' in scope) {
    judgeIds = [
      ...new Set(scope.judgeIds.map((id) => id.trim()).filter(Boolean)),
    ].sort();
  } else {
    const unitJudges = await tx.user.findMany({
      where: {
        organizationUnitId: scope.organizationUnitId,
        ...ACTIVE_JUDGE_WHERE,
      },
      select: { id: true },
    });
    judgeIds = [...new Set(unitJudges.map((judge) => judge.id))].sort();
  }

  if (judgeIds.length === 0) return;

  // Global lock order: product_categories (ORDER BY id) before users (ORDER BY id).
  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM ${databaseObject('product_categories')}
      WHERE "id" IN (
        SELECT "categoryId" FROM ${databaseObject('judge_assignments')}
        WHERE "judgeId" IN (${Prisma.join(judgeIds)})
      )
      ORDER BY "id" FOR UPDATE`,
  );
  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM ${databaseObject('users')}
      WHERE "id" IN (${Prisma.join(judgeIds)})
      ORDER BY "id" FOR UPDATE`,
  );

  const openStatuses = [...OPEN_SCORING_PRODUCT_STATUSES];
  const openProductAssignments = await tx.productJudgeAssignment.count({
    where: {
      judgeId: { in: judgeIds },
      isActive: true,
      product: { status: { in: openStatuses } },
    },
  });
  const openCategoryProducts = await tx.product.count({
    where: {
      status: { in: openStatuses },
      judgeAssignments: { none: {} },
      category: {
        assignments: { some: { judgeId: { in: judgeIds } } },
      },
    },
  });

  if (openProductAssignments > 0 || openCategoryProducts > 0) {
    throw new ConflictException(conflictMessage);
  }
}

async function resolveLiveProductAgencyScope(
  db: ScoringDb,
  productId: string,
  includeActiveAssignedIds: boolean,
) {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      requiredAgencySnapshot: true,
      category: {
        select: {
          agencyLinks: {
            orderBy: [
              { agency: { order: 'asc' } },
              { agency: { code: 'asc' } },
            ],
            select: {
              agency: { select: MANAGING_AGENCY_SUMMARY_SELECT },
            },
          },
        },
      },
      ...(includeActiveAssignedIds
        ? {
            judgeAssignments: {
              where: { isActive: true },
              select: { judgeId: true },
            },
          }
        : {}),
    },
  });
  if (!product) {
    throw new NotFoundException('Product not found');
  }

  const snapshotAgencies = parseSnapshotAgencies(
    product.requiredAgencySnapshot,
  ).filter((agency) => agency.isActive);
  const categoryAgencies = product.category.agencyLinks.map(
    (link) => link.agency,
  );
  const activeAgencyIds =
    snapshotAgencies.length > 0
      ? new Set(
          (
            await db.managingAgency.findMany({
              where: {
                id: { in: snapshotAgencies.map((agency) => agency.id) },
                isActive: true,
              },
              select: { id: true },
            })
          ).map((agency) => agency.id),
        )
      : undefined;

  const requiredAgencies = resolveRequiredAgencies(
    {
      requiredAgencySnapshot: product.requiredAgencySnapshot,
      categoryAgencies,
      activeAgencyIds,
    },
    'assignment',
  );
  const hasConfiguredAgencies =
    snapshotAgencies.length > 0 || categoryAgencies.length > 0;
  const activeAssignedJudgeIds =
    'judgeAssignments' in product && Array.isArray(product.judgeAssignments)
      ? product.judgeAssignments.map((assignment) => assignment.judgeId)
      : [];

  return {
    requiredAgencies,
    hasConfiguredAgencies,
    activeAssignedJudgeIds,
  };
}

/**
 * Lists all active judges for the approval modal, flagging judges from the
 * product category's managing agencies as recommended (pre-selected by default).
 */
export async function listApprovalJudgeCandidates(
  db: ScoringDb,
  productId: string,
): Promise<ApprovalJudgeCandidate[]> {
  const product = await db.product.findUnique({
    where: { id: productId },
    select: { id: true, categoryId: true },
  });
  if (!product) {
    throw new NotFoundException('Product not found');
  }

  const [{ judges: recommended }, allActiveJudges] = await Promise.all([
    listEligibleJudges(db, {
      mode: 'auto',
      categoryId: product.categoryId,
    }),
    db.user.findMany({
      where: ACTIVE_JUDGE_WHERE,
      select: ELIGIBLE_JUDGE_SELECT,
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    }),
  ]);

  const recommendedIds = new Set(recommended.map((judge) => judge.id));

  return allActiveJudges
    .map((judge) => ({
      id: judge.id,
      email: judge.email,
      fullName: judge.fullName,
      phone: judge.phone,
      organizationUnitId: judge.organizationUnit?.id ?? null,
      organizationUnit: judge.organizationUnit ?? null,
      isRecommended: recommendedIds.has(judge.id),
    }))
    .sort(
      (a, b) =>
        Number(b.isRecommended) - Number(a.isRecommended) ||
        a.fullName.localeCompare(b.fullName, 'vi') ||
        a.id.localeCompare(b.id),
    );
}

/**
 * Lists eligible active judges for auto-approval (by category) or manual assignment (by product).
 */
export async function listEligibleJudges(
  db: ScoringDb,
  target:
    | { readonly mode: 'auto'; readonly categoryId: string }
    | {
        readonly mode: 'manual';
        readonly productId: string;
        readonly excludeAssigned?: boolean;
      },
): Promise<{
  readonly requiredAgencies: ManagingAgencySummary[];
  readonly judges: EligibleJudgeRecord[];
}> {
  if (target.mode === 'auto') {
    const category = await db.productCategory.findUnique({
      where: { id: target.categoryId },
      select: {
        agencyLinks: {
          orderBy: [{ agency: { order: 'asc' } }, { agency: { code: 'asc' } }],
          select: {
            agency: { select: MANAGING_AGENCY_SUMMARY_SELECT },
          },
        },
      },
    });
    if (!category) {
      throw new NotFoundException('Product category not found');
    }
    const requiredAgencies = resolveRequiredAgencies(
      {
        requiredAgencySnapshot: null,
        categoryAgencies: category.agencyLinks.map((link) => link.agency),
      },
      'assignment',
    );
    if (requiredAgencies.length === 0) {
      return { requiredAgencies: [], judges: [] };
    }
    const judges = await db.user.findMany({
      where: {
        ...ACTIVE_JUDGE_WHERE,
        organizationUnit: {
          is: {
            isActive: true,
            managingAgency: {
              is: {
                isActive: true,
                id: { in: requiredAgencies.map((agency) => agency.id) },
              },
            },
          },
        },
      },
      select: ELIGIBLE_JUDGE_SELECT,
      orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
    });
    return { requiredAgencies, judges };
  }

  const excludeAssigned = target.excludeAssigned ?? true;
  const { requiredAgencies, hasConfiguredAgencies, activeAssignedJudgeIds } =
    await resolveLiveProductAgencyScope(db, target.productId, excludeAssigned);

  if (requiredAgencies.length === 0 && hasConfiguredAgencies) {
    return { requiredAgencies: [], judges: [] };
  }

  const organizationUnitFilter: Prisma.UserWhereInput =
    requiredAgencies.length > 0
      ? {
          organizationUnit: {
            is: {
              isActive: true,
              managingAgency: {
                is: {
                  isActive: true,
                  id: { in: requiredAgencies.map((agency) => agency.id) },
                },
              },
            },
          },
        }
      : {
          OR: [
            { organizationUnitId: null },
            {
              organizationUnit: {
                is: {
                  isActive: true,
                  OR: [
                    { managingAgencyId: null },
                    { managingAgency: { is: { isActive: true } } },
                  ],
                },
              },
            },
          ],
        };

  const judges = await db.user.findMany({
    where: {
      ...ACTIVE_JUDGE_WHERE,
      ...(excludeAssigned && activeAssignedJudgeIds.length > 0
        ? { id: { notIn: activeAssignedJudgeIds } }
        : {}),
      ...organizationUnitFilter,
    },
    select: ELIGIBLE_JUDGE_SELECT,
    orderBy: [{ fullName: 'asc' }, { id: 'asc' }],
  });
  return { requiredAgencies, judges };
}

/**
 * Verifies a judge is active and belongs to an active unit and active required managing agency.
 */
export async function assertJudgeEligibleForProduct(
  tx: Prisma.TransactionClient,
  productId: string,
  judgeId: string,
): Promise<EligibleJudgeRecord> {
  const { requiredAgencies, hasConfiguredAgencies } =
    await resolveLiveProductAgencyScope(tx, productId, false);

  await tx.$queryRaw(
    Prisma.sql`SELECT "id" FROM ${databaseObject('users')} WHERE "id" = ${judgeId} FOR UPDATE`,
  );

  const judge = await tx.user.findUnique({
    where: { id: judgeId },
    select: {
      ...ELIGIBLE_JUDGE_SELECT,
      kind: true,
      userRoles: USER_ROLE_LINK_SELECT,
    },
  });
  if (!judge || !isActiveJudgeUser(judge)) {
    throw new BadRequestException(
      'Giám khảo được chọn không hợp lệ hoặc đang bị vô hiệu hóa.',
    );
  }

  const requiredAgencyIds = new Set(requiredAgencies.map((a) => a.id));
  if (requiredAgencyIds.size > 0 || hasConfiguredAgencies) {
    if (!judge.organizationUnit?.isActive) {
      throw new BadRequestException(
        'Đơn vị công tác của giám khảo đang bị vô hiệu hóa.',
      );
    }
    const agency = judge.organizationUnit.managingAgency;
    if (!agency?.isActive || !requiredAgencyIds.has(agency.id)) {
      throw new BadRequestException(
        'Giám khảo không thuộc cơ quan quản lý của phân loại sản phẩm này.',
      );
    }
  } else {
    if (judge.organizationUnit && !judge.organizationUnit.isActive) {
      throw new BadRequestException(
        'Đơn vị công tác của giám khảo đang bị vô hiệu hóa.',
      );
    }
    if (
      judge.organizationUnit?.managingAgency &&
      !judge.organizationUnit.managingAgency.isActive
    ) {
      throw new BadRequestException(
        'Giám khảo không thuộc cơ quan quản lý của phân loại sản phẩm này.',
      );
    }
  }

  const { kind: _kind, userRoles: _userRoles, ...eligibleRecord } = judge;
  return eligibleRecord;
}

export async function resolveJudgeProductAccess(
  db: ScoringDb,
  params: {
    readonly judgeId: string;
    readonly productId: string;
    readonly access: 'score' | 'read';
  },
): Promise<ResolvedJudgeProductAccess>;
export async function resolveJudgeProductAccess(
  db: ScoringDb,
  params: {
    readonly judgeId: string;
    readonly productId: string;
    readonly access: 'attachment';
  },
): Promise<ResolvedJudgeProductAccess | null>;
export async function resolveJudgeProductAccess(
  db: ScoringDb,
  params: {
    readonly judgeId: string;
    readonly productId: string;
    readonly access: JudgeProductAccessKind;
  },
): Promise<ResolvedJudgeProductAccess | null> {
  const product = await db.product.findUnique({
    where: { id: params.productId },
    select: {
      id: true,
      categoryId: true,
      status: true,
      judgeAssignments: {
        where: { judgeId: params.judgeId },
        select: {
          isActive: true,
          judge: { select: PRODUCT_ACCESS_JUDGE_SELECT },
        },
      },
      _count: { select: { judgeAssignments: true } },
      evaluations: {
        where: { judgeId: params.judgeId },
        select: { status: true },
      },
    },
  });

  if (!product) {
    if (params.access === 'attachment') return null;
    throw new NotFoundException('Product not found');
  }

  const mode: ScoringAssignmentMode =
    product._count.judgeAssignments > 0 ? 'per-product' : 'legacy';
  const perProduct = product.judgeAssignments[0] ?? null;
  const evaluationStatus = product.evaluations[0]?.status ?? null;
  const legacyAssignment =
    mode === 'legacy'
      ? await db.judgeAssignment.findUnique({
          where: {
            judgeId_categoryId: {
              judgeId: params.judgeId,
              categoryId: product.categoryId,
            },
          },
          select: {
            criterionIds: true,
            judge: { select: PRODUCT_ACCESS_JUDGE_SELECT },
          },
        })
      : null;

  const isActiveJudge =
    mode === 'per-product'
      ? Boolean(perProduct && isActiveJudgeUser(perProduct.judge))
      : Boolean(legacyAssignment && isActiveJudgeUser(legacyAssignment.judge));

  const decision = evaluateJudgeProductAccess({
    mode,
    access: params.access,
    productStatus: product.status,
    isActiveJudge,
    hasActivePerProductAssignment: Boolean(perProduct?.isActive),
    hasLegacyCategoryAssignment: Boolean(legacyAssignment),
    evaluationStatus,
  });

  if (!decision.allowed) {
    if (decision.reason === 'not-assigned') {
      throw new ForbiddenException('Product is outside the judge assignment');
    }
    if (decision.reason === 'evaluation-not-found') {
      throw new NotFoundException('Evaluation not found');
    }
    if (params.access === 'attachment') {
      return null;
    }
    throw new ConflictException('Product is not open for evaluation');
  }

  let judge: Prisma.UserGetPayload<{
    select: typeof PRODUCT_ACCESS_JUDGE_SELECT;
  }> | null = perProduct?.judge ?? legacyAssignment?.judge ?? null;
  if (!judge) {
    judge = await db.user.findUnique({
      where: { id: params.judgeId },
      select: PRODUCT_ACCESS_JUDGE_SELECT,
    });
  }

  return {
    mode,
    reason: decision.reason,
    criterionIds:
      mode === 'legacy' ? (legacyAssignment?.criterionIds ?? []) : [],
    judge: judge
      ? {
          id: judge.id,
          fullName: judge.fullName,
          organizationUnit: judge.organizationUnit,
        }
      : {
          id: params.judgeId,
          fullName: '',
          organizationUnit: null,
        },
  };
}

/**
 * Loads per-product or legacy judge rosters for a batch of products under the requested policy.
 */
export async function resolveProductRosters(
  db: ScoringDb,
  productIds: readonly string[],
  policy: ProductRosterPolicy,
): Promise<Map<string, ProductRoster>> {
  const uniqueIds = [...new Set(productIds)];
  const result = new Map<string, ProductRoster>();
  if (uniqueIds.length === 0) return result;

  const products = await db.product.findMany({
    where: { id: { in: uniqueIds } },
    select: {
      id: true,
      categoryId: true,
      _count: { select: { judgeAssignments: true } },
      judgeAssignments: {
        where:
          policy === 'active-judges'
            ? { isActive: true, judge: { is: ACTIVE_JUDGE_WHERE } }
            : { isActive: true },
        select: {
          judgeId: true,
          mustSubmitToComplete: true,
        },
        orderBy: [{ assignedAt: 'asc' }, { id: 'asc' }],
      },
    },
  });

  const legacyCategoryIds = [
    ...new Set(
      products
        .filter((product) => product._count.judgeAssignments === 0)
        .map((product) => product.categoryId),
    ),
  ];

  const legacyByCategory = new Map<string, ProductRosterEntry[]>();
  if (legacyCategoryIds.length > 0) {
    const legacyAssignments = await db.judgeAssignment.findMany({
      where: {
        categoryId: { in: legacyCategoryIds },
        judge: { is: ACTIVE_JUDGE_WHERE },
      },
      select: {
        categoryId: true,
        judgeId: true,
        criterionIds: true,
      },
      orderBy: { judgeId: 'asc' },
    });
    for (const assignment of legacyAssignments) {
      const list = legacyByCategory.get(assignment.categoryId) ?? [];
      list.push({
        judgeId: assignment.judgeId,
        mustSubmitToComplete: true,
        criterionIds: assignment.criterionIds,
      });
      legacyByCategory.set(assignment.categoryId, list);
    }
  }

  for (const product of products) {
    const totalPerProductAssignments = product._count.judgeAssignments;
    const mode: ScoringAssignmentMode =
      totalPerProductAssignments > 0 ? 'per-product' : 'legacy';
    const entries: ProductRosterEntry[] =
      mode === 'per-product'
        ? product.judgeAssignments.map((assignment) => ({
            judgeId: assignment.judgeId,
            mustSubmitToComplete: assignment.mustSubmitToComplete,
            criterionIds: [],
          }))
        : (legacyByCategory.get(product.categoryId) ?? []);
    result.set(product.id, {
      productId: product.id,
      mode,
      totalPerProductAssignments,
      entries,
      activeJudgeIds: entries.map((entry) => entry.judgeId),
    });
  }

  return result;
}

/**
 * Queries active judge assigned/submitted counts across per-product and legacy modes.
 */
export async function queryJudgeProgress(
  db: ScoringDb,
): Promise<JudgeProgressRow[]> {
  return db.$queryRaw<JudgeProgressRow[]>(Prisma.sql`
    WITH active_judges AS (
      SELECT u."id", u."fullName"
      FROM ${databaseObject('users')} u
      WHERE ${activeJudgeUserSql('u')}
    ),
    assigned_products AS (
      SELECT pja."judgeId", p."id" AS "productId"
      FROM ${databaseObject('product_judge_assignments')} pja
      JOIN ${databaseObject('products')} p ON p."id" = pja."productId"
      WHERE pja."isActive" = true
        AND p."status" IN (${sqlStatusList(PER_PRODUCT_OPEN_STATUSES)})
      UNION
      SELECT ja."judgeId", p."id" AS "productId"
      FROM ${databaseObject('judge_assignments')} ja
      JOIN ${databaseObject('products')} p ON p."categoryId" = ja."categoryId"
      WHERE p."status" IN (${sqlStatusList(OPEN_SCORING_PRODUCT_STATUSES)})
        AND NOT EXISTS (
          SELECT 1
          FROM ${databaseObject('product_judge_assignments')} pja2
          WHERE pja2."productId" = p."id"
        )
    )
    SELECT j."id" AS "judgeId", j."fullName",
      COUNT(ap."productId")::int AS "assigned",
      COUNT(ap."productId") FILTER (WHERE e."status" = ${EvaluationStatus.SUBMITTED}::${databaseObject('EvaluationStatus')})::int AS "submitted"
    FROM active_judges j
    LEFT JOIN assigned_products ap ON ap."judgeId" = j."id"
    LEFT JOIN ${databaseObject('evaluations')} e ON e."judgeId" = j."id" AND e."productId" = ap."productId"
    GROUP BY j."id", j."fullName"
    ORDER BY j."fullName" ASC, j."id" ASC
  `);
}

/**
 * Returns the set of category IDs currently covered by active managing agencies or legacy assignments.
 */
export async function loadCoveredCategoryIds(
  db: ScoringDb,
): Promise<Set<string>> {
  const categories = await db.productCategory.findMany({
    select: {
      id: true,
      criteriaSet: {
        select: {
          criteria: { select: { id: true } },
        },
      },
      agencyLinks: {
        where: { agency: { is: { isActive: true } } },
        select: {
          agency: {
            select: {
              id: true,
              organizationUnits: {
                where: { isActive: true },
                select: {
                  users: {
                    where: ACTIVE_JUDGE_WHERE,
                    select: { id: true },
                  },
                },
              },
            },
          },
        },
      },
      assignments: {
        where: {
          judge: { is: ACTIVE_JUDGE_WHERE },
        },
        select: { criterionIds: true },
      },
    },
  });

  const coveredIds = new Set<string>();
  for (const cat of categories) {
    const allCriterionIds = cat.criteriaSet?.criteria.map((c) => c.id) ?? [];
    if (!allCriterionIds.length) continue;
    if (
      cat.agencyLinks.length > 0 &&
      cat.agencyLinks.every((link) =>
        link.agency.organizationUnits.some((unit) => unit.users.length > 0),
      )
    ) {
      coveredIds.add(cat.id);
      continue;
    }
    if (!cat.assignments.length) continue;
    const covered = new Set(
      cat.assignments.flatMap((assignment) =>
        assignment.criterionIds.length
          ? assignment.criterionIds
          : allCriterionIds,
      ),
    );
    if (allCriterionIds.every((id) => covered.has(id))) {
      coveredIds.add(cat.id);
    }
  }
  return coveredIds;
}
