import { createHash } from 'node:crypto';
import { ConflictException, ForbiddenException } from '@nestjs/common';
import { EvaluationStatus, Prisma } from '@prisma/client';
import { formatProductCode } from './product-code';

export interface EvaluationScoreVersionInput {
  readonly subCriterionId: string;
  readonly optionId: string;
  readonly note?: string | null;
}

export interface EvaluationDraftCriterion {
  readonly id: string;
  readonly subCriteria: ReadonlyArray<{
    readonly id: string;
    readonly options: ReadonlyArray<{ readonly id: string }>;
  }>;
}

export interface EvaluationSubmissionScoreInput {
  readonly subCriterionId: string;
  readonly optionId: string;
  readonly note: string | null;
  readonly subCriterion: {
    readonly id: string;
    readonly code: string;
    readonly content: string;
    readonly criterion: {
      readonly id: string;
      readonly code: string;
      readonly name: string;
    };
  };
  readonly option: {
    readonly id: string;
    readonly label: string;
    readonly points: number;
  };
}

export interface EvaluationSubmissionPlanInput {
  readonly submittedAt: Date;
  readonly assignedCriterionIds: readonly string[];
  readonly expectedSubCriterionIds: readonly string[];
  readonly product: {
    readonly id: string;
    readonly codeNumber?: number | null;
    readonly name: string;
    readonly description: string | null;
    readonly formData: Prisma.JsonValue;
    readonly category: {
      readonly id: string;
      readonly name: string;
    };
  };
  readonly criteriaSet: {
    readonly id: string;
    readonly name: string | null;
    readonly source: string | null;
    readonly version: string;
    readonly sourceHash: string | null;
  } | null;
  readonly judge: {
    readonly id: string;
    readonly fullName: string;
    readonly organizationUnit: {
      readonly id: string;
      readonly code: string;
      readonly name: string;
    } | null;
  };
  readonly scores: readonly EvaluationSubmissionScoreInput[];
}

export function resolveAllowedCriterionIds(
  assignedCriterionIds: readonly string[],
  criteria: ReadonlyArray<{ readonly id: string }>,
): string[] {
  return assignedCriterionIds.length
    ? criteria
        .filter((criterion) => assignedCriterionIds.includes(criterion.id))
        .map((criterion) => criterion.id)
    : criteria.map((criterion) => criterion.id);
}

export function computeEvaluationVersionToken(
  status: EvaluationStatus,
  scores: ReadonlyArray<EvaluationScoreVersionInput>,
  assignedCriterionIds: readonly string[],
): string {
  const payload = {
    status,
    assignedCriterionIds: [...assignedCriterionIds].sort(),
    scores: [...scores]
      .sort((a, b) => a.subCriterionId.localeCompare(b.subCriterionId))
      .map((score) => [
        score.subCriterionId,
        score.optionId,
        score.note?.trim() ?? '',
      ]),
  };
  return createHash('sha256').update(JSON.stringify(payload)).digest('hex');
}

export function assertEditableEvaluationVersion(
  existing: {
    readonly status: EvaluationStatus;
    readonly scores: ReadonlyArray<EvaluationScoreVersionInput>;
  } | null,
  expectedVersionToken: string | undefined,
  assignedCriterionIds: readonly string[],
  messages: { readonly submitted: string; readonly versionMismatch: string },
): void {
  if (existing?.status === EvaluationStatus.SUBMITTED) {
    throw new ConflictException(messages.submitted);
  }
  if (existing?.status === EvaluationStatus.EXCLUDED) {
    throw new ConflictException('Excluded evaluations are read-only');
  }
  if (expectedVersionToken === undefined) return;
  const currentVersionToken = computeEvaluationVersionToken(
    existing?.status ?? EvaluationStatus.IN_PROGRESS,
    existing?.scores ?? [],
    assignedCriterionIds,
  );
  if (expectedVersionToken !== currentVersionToken) {
    throw new ConflictException(messages.versionMismatch);
  }
}

export function assertDraftScoresInScope(
  scores: ReadonlyArray<{
    readonly subCriterionId: string;
    readonly optionId: string;
  }>,
  criteria: ReadonlyArray<EvaluationDraftCriterion>,
  allowedCriterionIds: readonly string[],
): void {
  const allowedCriterionSet = new Set(allowedCriterionIds);
  const optionIdsBySubcriterion = new Map<string, Set<string>>();
  for (const criterion of criteria) {
    if (!allowedCriterionSet.has(criterion.id)) continue;
    for (const sub of criterion.subCriteria) {
      optionIdsBySubcriterion.set(
        sub.id,
        new Set(sub.options.map((option) => option.id)),
      );
    }
  }
  const seenSubIds = new Set<string>();
  const hasInvalidScore = scores.some((score) => {
    if (seenSubIds.has(score.subCriterionId)) return true;
    seenSubIds.add(score.subCriterionId);
    return !optionIdsBySubcriterion
      .get(score.subCriterionId)
      ?.has(score.optionId);
  });
  if (hasInvalidScore) {
    throw new ForbiddenException(
      'Scores must use options in assigned criteria',
    );
  }
}

export function planEvaluationSubmission(
  input: EvaluationSubmissionPlanInput,
): {
  readonly total: number;
  readonly submissionSnapshot: Prisma.InputJsonValue;
  readonly nextVersionToken: string;
} {
  if (!input.scores.length) {
    throw new ConflictException(
      'Score at least one assigned subcriterion before submitting',
    );
  }
  const expectedSet = new Set(input.expectedSubCriterionIds);
  if (input.scores.some((score) => !expectedSet.has(score.subCriterionId))) {
    throw new ConflictException(
      'Submitted evaluation does not match its assigned criteria',
    );
  }
  if (!input.criteriaSet) {
    throw new ConflictException(
      'No scoring criteria are configured for this product',
    );
  }

  const total = input.scores.reduce(
    (sum, score) => sum + score.option.points,
    0,
  );
  const scoreBySubCriterion = new Map(
    input.scores.map((score) => [score.subCriterionId, score]),
  );

  const submissionSnapshot = {
    version: 2,
    submittedAt: input.submittedAt.toISOString(),
    product: {
      id: input.product.id,
      ...(typeof input.product.codeNumber === 'number'
        ? {
            codeNumber: input.product.codeNumber,
            code: formatProductCode(input.product.codeNumber),
          }
        : {}),
      name: input.product.name,
      description: input.product.description,
      formData: input.product.formData,
      category: {
        id: input.product.category.id,
        name: input.product.category.name,
      },
    },
    criteriaSet: {
      id: input.criteriaSet.id,
      name: input.criteriaSet.name,
      source: input.criteriaSet.source,
      version: input.criteriaSet.version,
      sourceHash: input.criteriaSet.sourceHash,
    },
    judge: {
      id: input.judge.id,
      fullName: input.judge.fullName,
      organizationUnit: input.judge.organizationUnit,
    },
    assignedCriterionIds: [...input.assignedCriterionIds],
    scores: input.expectedSubCriterionIds
      .map((subCriterionId) => scoreBySubCriterion.get(subCriterionId))
      .filter((score): score is NonNullable<typeof score> => Boolean(score))
      .map((score) => ({
        criterion: score.subCriterion.criterion,
        subCriterion: {
          id: score.subCriterion.id,
          code: score.subCriterion.code,
          content: score.subCriterion.content,
        },
        option: score.option,
        note: score.note,
      })),
    total,
  } as Prisma.InputJsonValue;

  return {
    total,
    submissionSnapshot,
    nextVersionToken: computeEvaluationVersionToken(
      EvaluationStatus.SUBMITTED,
      input.scores,
      input.assignedCriterionIds,
    ),
  };
}
