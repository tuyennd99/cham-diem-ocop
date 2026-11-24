import { ConflictException } from '@nestjs/common';
import {
  EvaluationStatus,
  Prisma,
  ProductPublicationState,
  ProductStatus,
} from '@prisma/client';
import { PRODUCT_RESULT_HISTORY_ACTION } from '../constants/products';
import { databaseObject } from '../prisma/sql';
import { resolveProductRosters } from './judge-assignment';
import { calculateFinalScore, calculateStars } from './scoring';
import { recordProductStatusEvent } from './product-status';

export async function lockEvaluationCategory(
  tx: Prisma.TransactionClient,
  categoryId: string,
): Promise<void> {
  // shortcut: serialize scoring writes per category; use finer locks if measured contention warrants
  await tx.$queryRaw(Prisma.sql`
    SELECT "id" FROM ${databaseObject('product_categories')}
    WHERE "id" = ${categoryId} FOR UPDATE
  `);
}

export interface RecomputeProductResultInput {
  readonly mode: 'per-product' | 'legacy';
  readonly now: Date;
  readonly product: {
    readonly status: ProductStatus;
    readonly completedAt: Date | null;
    readonly finalScore: number | null;
    readonly starRating: number | null;
    readonly publicationState: ProductPublicationState;
  };
  readonly criteria: ReadonlyArray<{
    readonly id: string;
    readonly subCriterionIds: readonly string[];
  }>;
  readonly activeAssignments: ReadonlyArray<{
    readonly judgeId: string;
    readonly mustSubmitToComplete?: boolean;
    readonly criterionIds: readonly string[];
  }>;
  readonly evaluations: ReadonlyArray<{
    readonly judgeId: string;
    readonly status: EvaluationStatus;
    readonly scores: ReadonlyArray<{
      readonly subCriterionId: string;
      readonly criterionId: string;
      readonly optionSubCriterionId: string;
      readonly points: number;
    }>;
  }>;
  readonly legacyExistingEvaluationCount?: number;
}

export interface RecomputeProductResultPlan {
  readonly skip: boolean;
  readonly nextStatus: ProductStatus;
  readonly finalScore: number | null;
  readonly starRating: number | null;
  readonly completedAt: Date | null | undefined;
  readonly nextPublicationState: ProductPublicationState;
  readonly statusChanged: boolean;
  readonly recordResultHistory: boolean;
  readonly evaluationCount: number;
}

export function planProductResultRecompute(
  input: RecomputeProductResultInput,
): RecomputeProductResultPlan {
  const { mode, now, product, criteria, activeAssignments, evaluations } =
    input;

  if (mode === 'legacy' && product.status === ProductStatus.COMPLETED) {
    return {
      skip: true,
      nextStatus: product.status,
      finalScore: product.finalScore,
      starRating: product.starRating,
      completedAt: product.completedAt,
      nextPublicationState: product.publicationState,
      statusChanged: false,
      recordResultHistory: false,
      evaluationCount: 0,
    };
  }

  const criterionIds = criteria.map(({ id }) => id);
  const allSubcriterionIds = criteria.flatMap(
    ({ subCriterionIds }) => subCriterionIds,
  );

  if (mode === 'per-product') {
    const submittedByJudge = new Map(
      evaluations
        .filter((e) => e.status === EvaluationStatus.SUBMITTED)
        .map((e) => [e.judgeId, e]),
    );

    const totals: Array<{
      total: number;
      criterionTotals: Record<string, number>;
    }> = [];

    for (const assignment of activeAssignments) {
      const evaluation = submittedByJudge.get(assignment.judgeId);
      if (!evaluation) continue;
      if (
        evaluation.scores.some(
          (score) =>
            !allSubcriterionIds.includes(score.subCriterionId) ||
            score.optionSubCriterionId !== score.subCriterionId,
        )
      ) {
        throw new ConflictException(
          'Submitted evaluation does not match its assigned criteria',
        );
      }

      const criterionTotals: Record<string, number> = {};
      for (const score of evaluation.scores) {
        criterionTotals[score.criterionId] =
          (criterionTotals[score.criterionId] ?? 0) + score.points;
      }
      totals.push({
        total: evaluation.scores.reduce((sum, score) => sum + score.points, 0),
        criterionTotals,
      });
    }

    const mandatoryAssignments = activeAssignments.filter(
      (a) => a.mustSubmitToComplete,
    );
    const allMandatorySubmitted = mandatoryAssignments.every((a) =>
      submittedByJudge.has(a.judgeId),
    );
    const complete =
      criteria.length > 0 && totals.length >= 1 && allMandatorySubmitted;

    const finalScore = complete
      ? calculateFinalScore(totals, criterionIds)
      : null;
    const starRating = finalScore !== null ? calculateStars(finalScore) : null;

    const hasAnyActiveEvaluation = evaluations.length > 0;
    const nextStatus =
      finalScore !== null
        ? ProductStatus.COMPLETED
        : hasAnyActiveEvaluation || product.status === ProductStatus.SCORING
          ? ProductStatus.SCORING
          : ProductStatus.APPROVED;

    const scoreOrStarChanged =
      product.finalScore !== finalScore || product.starRating !== starRating;

    let nextPublicationState = product.publicationState;
    if (
      product.publicationState === ProductPublicationState.PUBLISHED &&
      scoreOrStarChanged
    ) {
      nextPublicationState = ProductPublicationState.UPDATING;
    }

    const statusChanged = nextStatus !== product.status;
    const completedAt =
      nextStatus === ProductStatus.COMPLETED
        ? (product.completedAt ?? now)
        : null;

    return {
      skip: false,
      nextStatus,
      finalScore,
      starRating,
      completedAt,
      nextPublicationState,
      statusChanged,
      recordResultHistory:
        scoreOrStarChanged || nextPublicationState !== product.publicationState,
      evaluationCount: totals.length,
    };
  }

  // Legacy fallback for products without ProductJudgeAssignment rows
  const evaluationsByJudge = new Map(
    evaluations
      .filter((evaluation) => evaluation.status === EvaluationStatus.SUBMITTED)
      .map((evaluation) => [evaluation.judgeId, evaluation]),
  );
  const totals: Array<{
    total: number;
    criterionTotals: Record<string, number>;
  }> = [];
  let complete = activeAssignments.length > 0 && criteria.length > 0;

  for (const assignment of activeAssignments) {
    const allowed = assignment.criterionIds.length
      ? criterionIds.filter((id) => assignment.criterionIds.includes(id))
      : criterionIds;
    const expectedSubcriteria = criteria
      .filter(({ id }) => allowed.includes(id))
      .flatMap(({ subCriterionIds }) => subCriterionIds);
    const evaluation = evaluationsByJudge.get(assignment.judgeId);
    if (!evaluation) {
      complete = false;
      continue;
    }
    if (
      evaluation.scores.some(
        (score) =>
          !expectedSubcriteria.includes(score.subCriterionId) ||
          score.optionSubCriterionId !== score.subCriterionId,
      )
    ) {
      throw new ConflictException(
        'Submitted evaluation does not match its assigned criteria',
      );
    }

    const criterionTotals: Record<string, number> = {};
    for (const score of evaluation.scores) {
      criterionTotals[score.criterionId] =
        (criterionTotals[score.criterionId] ?? 0) + score.points;
    }
    totals.push({
      total: evaluation.scores.reduce((sum, score) => sum + score.points, 0),
      criterionTotals,
    });
  }

  const coveredCriteria = new Set(
    activeAssignments.flatMap((assignment) =>
      assignment.criterionIds.length
        ? criterionIds.filter((id) => assignment.criterionIds.includes(id))
        : criterionIds,
    ),
  );
  if (criterionIds.some((id) => !coveredCriteria.has(id))) complete = false;

  const finalScore = complete
    ? calculateFinalScore(totals, criterionIds)
    : null;
  const starRating = finalScore !== null ? calculateStars(finalScore) : null;
  const existingEvaluationCount = input.legacyExistingEvaluationCount ?? 0;
  const nextStatus =
    finalScore === null
      ? existingEvaluationCount
        ? ProductStatus.SCORING
        : product.status
      : ProductStatus.COMPLETED;
  const statusChanged = nextStatus !== product.status;
  const completedAt =
    nextStatus === ProductStatus.COMPLETED
      ? (product.completedAt ?? now)
      : undefined;

  return {
    skip: false,
    nextStatus,
    finalScore,
    starRating,
    completedAt,
    nextPublicationState: product.publicationState,
    statusChanged,
    recordResultHistory: false,
    evaluationCount: totals.length,
  };
}

export async function recomputeProductResult(
  tx: Prisma.TransactionClient,
  productId: string,
  actorId: string,
  triggerEvent: string = PRODUCT_RESULT_HISTORY_ACTION.RECOMPUTE,
): Promise<void> {
  const product = await tx.product.findUnique({
    where: { id: productId },
    select: {
      status: true,
      completedAt: true,
      finalScore: true,
      starRating: true,
      publicationState: true,
      categoryId: true,
      category: {
        select: {
          criteriaSet: {
            select: {
              criteria: {
                select: { id: true, subCriteria: { select: { id: true } } },
              },
            },
          },
        },
      },
    },
  });
  if (!product) {
    throw new ConflictException(
      'Product changed while recomputing evaluation result',
    );
  }

  const rosters = await resolveProductRosters(tx, [productId], 'scoring');
  const roster = rosters.get(productId);
  const mode = roster?.mode ?? 'legacy';

  if (mode === 'legacy' && product.status === ProductStatus.COMPLETED) {
    return;
  }

  const criteria = (product.category?.criteriaSet?.criteria ?? []).map((c) => ({
    id: c.id,
    subCriterionIds: c.subCriteria.map(({ id }) => id),
  }));
  const activeAssignments = roster?.entries ?? [];

  const evaluationJudgeIds =
    mode === 'per-product'
      ? (roster?.activeJudgeIds ?? [])
      : activeAssignments.map(({ judgeId }) => judgeId);

  const legacyExistingEvaluationCount =
    mode === 'legacy'
      ? await tx.evaluation.count({
          where: { productId, status: { not: EvaluationStatus.EXCLUDED } },
        })
      : undefined;

  const evaluations = evaluationJudgeIds.length
    ? await tx.evaluation.findMany({
        where: {
          productId,
          judgeId: { in: [...evaluationJudgeIds] },
          status: { not: EvaluationStatus.EXCLUDED },
        },
        include: {
          scores: {
            include: {
              subCriterion: { select: { id: true, criterionId: true } },
              option: { select: { subCriterionId: true, points: true } },
            },
          },
        },
      })
    : [];

  const now = new Date();
  const plan = planProductResultRecompute({
    mode,
    now,
    product: {
      status: product.status,
      completedAt: product.completedAt,
      finalScore: product.finalScore,
      starRating: product.starRating,
      publicationState: product.publicationState,
    },
    criteria,
    activeAssignments,
    evaluations: evaluations.map((e) => ({
      judgeId: e.judgeId,
      status: e.status,
      scores: e.scores.map((s) => ({
        subCriterionId: s.subCriterionId,
        criterionId: s.subCriterion.criterionId,
        optionSubCriterionId: s.option.subCriterionId,
        points: s.option.points,
      })),
    })),
    legacyExistingEvaluationCount,
  });

  if (plan.skip) return;

  if (mode === 'per-product') {
    await tx.product.update({
      where: { id: productId },
      data: {
        status: plan.nextStatus,
        finalScore: plan.finalScore,
        starRating: plan.starRating,
        completedAt: plan.completedAt,
        publicationState: plan.nextPublicationState,
      },
    });
  } else {
    await tx.product.update({
      where: { id: productId },
      data:
        plan.finalScore === null
          ? {
              status: plan.nextStatus,
              finalScore: null,
              starRating: null,
            }
          : {
              status: plan.nextStatus,
              finalScore: plan.finalScore,
              starRating: plan.starRating,
              ...(plan.completedAt ? { completedAt: plan.completedAt } : {}),
            },
    });
  }

  if (plan.statusChanged) {
    await recordProductStatusEvent(
      tx,
      productId,
      product.status,
      plan.nextStatus,
      actorId,
      now,
    );
  }

  if (plan.recordResultHistory) {
    await tx.productResultHistory.updateMany({
      where: { productId, isCurrent: true },
      data: { isCurrent: false },
    });
    await tx.productResultHistory.create({
      data: {
        productId,
        action: triggerEvent,
        finalScore: plan.finalScore,
        starRating: plan.starRating,
        isCurrent: true,
        actorId,
        snapshot: {
          evaluationCount: plan.evaluationCount,
          publicationState: plan.nextPublicationState,
        },
      },
    });
  }
}
