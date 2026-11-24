import { ConflictException } from '@nestjs/common';
import {
  EvaluationStatus,
  ProductPublicationState,
  ProductStatus,
} from '@prisma/client';
import {
  planProductResultRecompute,
  type RecomputeProductResultInput,
} from './evaluation-result';

const NOW = new Date('2026-11-24T10:00:00.000Z');

const BASE_CRITERIA = [
  { id: 'crit-1', subCriterionIds: ['sub-1', 'sub-2'] },
  { id: 'crit-2', subCriterionIds: ['sub-3'] },
];

function makeScores(sub1Points: number, sub3Points = 30) {
  return [
    {
      subCriterionId: 'sub-1',
      criterionId: 'crit-1',
      optionSubCriterionId: 'sub-1',
      points: sub1Points,
    },
    {
      subCriterionId: 'sub-3',
      criterionId: 'crit-2',
      optionSubCriterionId: 'sub-3',
      points: sub3Points,
    },
  ];
}

function makePerProductInput(
  overrides: Partial<RecomputeProductResultInput> = {},
): RecomputeProductResultInput {
  return {
    mode: 'per-product',
    now: NOW,
    product: {
      status: ProductStatus.APPROVED,
      completedAt: null,
      finalScore: null,
      starRating: null,
      publicationState: ProductPublicationState.UNPUBLISHED,
    },
    criteria: BASE_CRITERIA,
    activeAssignments: [
      { judgeId: 'judge-1', mustSubmitToComplete: true, criterionIds: [] },
      { judgeId: 'judge-2', mustSubmitToComplete: false, criterionIds: [] },
    ],
    evaluations: [],
    ...overrides,
  };
}

describe('planProductResultRecompute', () => {
  describe('per-product mode', () => {
    it('stays APPROVED when there are no active evaluations and product is APPROVED', () => {
      const plan = planProductResultRecompute(makePerProductInput());

      expect(plan).toEqual({
        skip: false,
        nextStatus: ProductStatus.APPROVED,
        finalScore: null,
        starRating: null,
        completedAt: null,
        nextPublicationState: ProductPublicationState.UNPUBLISHED,
        statusChanged: false,
        recordResultHistory: false,
        evaluationCount: 0,
      });
    });

    it('moves APPROVED to SCORING when an active in-progress evaluation exists', () => {
      const plan = planProductResultRecompute(
        makePerProductInput({
          evaluations: [
            {
              judgeId: 'judge-1',
              status: EvaluationStatus.IN_PROGRESS,
              scores: [],
            },
          ],
        }),
      );

      expect(plan.nextStatus).toBe(ProductStatus.SCORING);
      expect(plan.statusChanged).toBe(true);
      expect(plan.finalScore).toBeNull();
      expect(plan.completedAt).toBeNull();
    });

    it('stays SCORING while a mandatory judge has not submitted even when another judge submitted', () => {
      const plan = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.SCORING,
            completedAt: null,
            finalScore: null,
            starRating: null,
            publicationState: ProductPublicationState.UNPUBLISHED,
          },
          evaluations: [
            {
              judgeId: 'judge-2',
              status: EvaluationStatus.SUBMITTED,
              scores: makeScores(50),
            },
          ],
        }),
      );

      expect(plan.nextStatus).toBe(ProductStatus.SCORING);
      expect(plan.finalScore).toBeNull();
      expect(plan.starRating).toBeNull();
      expect(plan.completedAt).toBeNull();
      expect(plan.evaluationCount).toBe(1);
    });

    it('completes once >= 1 evaluation is submitted and all mandatory judges submitted', () => {
      const plan = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.SCORING,
            completedAt: null,
            finalScore: null,
            starRating: null,
            publicationState: ProductPublicationState.UNPUBLISHED,
          },
          evaluations: [
            {
              judgeId: 'judge-1',
              status: EvaluationStatus.SUBMITTED,
              scores: makeScores(60, 32),
            },
          ],
        }),
      );

      expect(plan).toEqual({
        skip: false,
        nextStatus: ProductStatus.COMPLETED,
        finalScore: 92,
        starRating: 5,
        completedAt: NOW,
        nextPublicationState: ProductPublicationState.UNPUBLISHED,
        statusChanged: true,
        recordResultHistory: true,
        evaluationCount: 1,
      });
    });

    it('preserves existing completedAt when a completed product recalculates with an additional submission', () => {
      const originalCompletedAt = new Date('2026-11-20T08:00:00.000Z');
      const plan = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.COMPLETED,
            completedAt: originalCompletedAt,
            finalScore: 92,
            starRating: 5,
            publicationState: ProductPublicationState.UNPUBLISHED,
          },
          evaluations: [
            {
              judgeId: 'judge-1',
              status: EvaluationStatus.SUBMITTED,
              scores: makeScores(60, 32),
            },
            {
              judgeId: 'judge-2',
              status: EvaluationStatus.SUBMITTED,
              scores: makeScores(40, 28),
            },
          ],
        }),
      );

      expect(plan.nextStatus).toBe(ProductStatus.COMPLETED);
      expect(plan.finalScore).toBe(80);
      expect(plan.starRating).toBe(4);
      expect(plan.completedAt).toBe(originalCompletedAt);
      expect(plan.statusChanged).toBe(false);
      expect(plan.recordResultHistory).toBe(true);
      expect(plan.evaluationCount).toBe(2);
    });

    it('flips PUBLISHED to UPDATING when score or star rating changes and records history', () => {
      const originalCompletedAt = new Date('2026-11-20T08:00:00.000Z');
      const plan = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.COMPLETED,
            completedAt: originalCompletedAt,
            finalScore: 80,
            starRating: 4,
            publicationState: ProductPublicationState.PUBLISHED,
          },
          evaluations: [
            {
              judgeId: 'judge-1',
              status: EvaluationStatus.SUBMITTED,
              scores: makeScores(60, 32),
            },
          ],
        }),
      );

      expect(plan.nextPublicationState).toBe(ProductPublicationState.UPDATING);
      expect(plan.recordResultHistory).toBe(true);
    });

    it('keeps PUBLISHED and skips history when recomputed score and star rating are unchanged', () => {
      const originalCompletedAt = new Date('2026-11-20T08:00:00.000Z');
      const plan = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.COMPLETED,
            completedAt: originalCompletedAt,
            finalScore: 92,
            starRating: 5,
            publicationState: ProductPublicationState.PUBLISHED,
          },
          evaluations: [
            {
              judgeId: 'judge-1',
              status: EvaluationStatus.SUBMITTED,
              scores: makeScores(60, 32),
            },
          ],
        }),
      );

      expect(plan.nextPublicationState).toBe(ProductPublicationState.PUBLISHED);
      expect(plan.recordResultHistory).toBe(false);
    });

    it('reverts COMPLETED back to SCORING or APPROVED and clears completedAt when submissions are revoked', () => {
      const originalCompletedAt = new Date('2026-11-20T08:00:00.000Z');

      const backToScoring = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.COMPLETED,
            completedAt: originalCompletedAt,
            finalScore: 92,
            starRating: 5,
            publicationState: ProductPublicationState.PUBLISHED,
          },
          evaluations: [
            {
              judgeId: 'judge-1',
              status: EvaluationStatus.IN_PROGRESS,
              scores: [],
            },
          ],
        }),
      );
      expect(backToScoring.nextStatus).toBe(ProductStatus.SCORING);
      expect(backToScoring.finalScore).toBeNull();
      expect(backToScoring.starRating).toBeNull();
      expect(backToScoring.completedAt).toBeNull();
      expect(backToScoring.nextPublicationState).toBe(
        ProductPublicationState.UPDATING,
      );
      expect(backToScoring.recordResultHistory).toBe(true);

      const backToApproved = planProductResultRecompute(
        makePerProductInput({
          product: {
            status: ProductStatus.COMPLETED,
            completedAt: originalCompletedAt,
            finalScore: 92,
            starRating: 5,
            publicationState: ProductPublicationState.UNPUBLISHED,
          },
          evaluations: [],
        }),
      );
      expect(backToApproved.nextStatus).toBe(ProductStatus.APPROVED);
      expect(backToApproved.completedAt).toBeNull();
    });

    it('rejects scores whose subCriterionId or optionSubCriterionId is outside the product criteria', () => {
      expect(() =>
        planProductResultRecompute(
          makePerProductInput({
            evaluations: [
              {
                judgeId: 'judge-1',
                status: EvaluationStatus.SUBMITTED,
                scores: [
                  {
                    subCriterionId: 'foreign-sub',
                    criterionId: 'crit-1',
                    optionSubCriterionId: 'foreign-sub',
                    points: 50,
                  },
                ],
              },
            ],
          }),
        ),
      ).toThrow(ConflictException);

      expect(() =>
        planProductResultRecompute(
          makePerProductInput({
            evaluations: [
              {
                judgeId: 'judge-1',
                status: EvaluationStatus.SUBMITTED,
                scores: [
                  {
                    subCriterionId: 'sub-1',
                    criterionId: 'crit-1',
                    optionSubCriterionId: 'sub-2',
                    points: 50,
                  },
                ],
              },
            ],
          }),
        ),
      ).toThrow(ConflictException);
    });
  });

  describe('legacy mode', () => {
    it('skips when legacy product is already COMPLETED', () => {
      const plan = planProductResultRecompute({
        mode: 'legacy',
        now: NOW,
        product: {
          status: ProductStatus.COMPLETED,
          completedAt: null,
          finalScore: 85,
          starRating: 4,
          publicationState: ProductPublicationState.UNPUBLISHED,
        },
        criteria: BASE_CRITERIA,
        activeAssignments: [],
        evaluations: [],
      });

      expect(plan.skip).toBe(true);
    });

    it('stays incomplete with undefined completedAt when assigned criteria coverage is missing', () => {
      const plan = planProductResultRecompute({
        mode: 'legacy',
        now: NOW,
        product: {
          status: ProductStatus.APPROVED,
          completedAt: null,
          finalScore: null,
          starRating: null,
          publicationState: ProductPublicationState.UNPUBLISHED,
        },
        criteria: BASE_CRITERIA,
        activeAssignments: [
          { judgeId: 'judge-1', criterionIds: ['crit-1'] },
          { judgeId: 'judge-2', criterionIds: ['crit-2'] },
        ],
        evaluations: [
          {
            judgeId: 'judge-1',
            status: EvaluationStatus.SUBMITTED,
            scores: [
              {
                subCriterionId: 'sub-1',
                criterionId: 'crit-1',
                optionSubCriterionId: 'sub-1',
                points: 45,
              },
            ],
          },
        ],
        legacyExistingEvaluationCount: 1,
      });

      expect(plan.skip).toBe(false);
      expect(plan.nextStatus).toBe(ProductStatus.SCORING);
      expect(plan.finalScore).toBeNull();
      expect(plan.completedAt).toBeUndefined();
    });

    it('completes legacy product when split criterion assignments cover all criteria', () => {
      const plan = planProductResultRecompute({
        mode: 'legacy',
        now: NOW,
        product: {
          status: ProductStatus.SCORING,
          completedAt: null,
          finalScore: null,
          starRating: null,
          publicationState: ProductPublicationState.UNPUBLISHED,
        },
        criteria: BASE_CRITERIA,
        activeAssignments: [
          { judgeId: 'judge-1', criterionIds: ['crit-1'] },
          { judgeId: 'judge-2', criterionIds: ['crit-2'] },
        ],
        evaluations: [
          {
            judgeId: 'judge-1',
            status: EvaluationStatus.SUBMITTED,
            scores: [
              {
                subCriterionId: 'sub-1',
                criterionId: 'crit-1',
                optionSubCriterionId: 'sub-1',
                points: 60,
              },
            ],
          },
          {
            judgeId: 'judge-2',
            status: EvaluationStatus.SUBMITTED,
            scores: [
              {
                subCriterionId: 'sub-3',
                criterionId: 'crit-2',
                optionSubCriterionId: 'sub-3',
                points: 35,
              },
            ],
          },
        ],
        legacyExistingEvaluationCount: 2,
      });

      expect(plan.skip).toBe(false);
      expect(plan.nextStatus).toBe(ProductStatus.COMPLETED);
      expect(plan.finalScore).toBe(95);
      expect(plan.starRating).toBe(5);
      expect(plan.completedAt).toBe(NOW);
      expect(plan.statusChanged).toBe(true);
    });
  });
});
