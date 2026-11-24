import { EvaluationStatus, ProductStatus } from '@prisma/client';
import type { ManagingAgencySummary } from '@ocop/shared';
import { ACTIVE_JUDGE_WHERE } from '../prisma/selects';
import {
  evaluateJudgeProductAccess,
  judgeQueueFilter,
  judgeVisibleCategoryWhere,
  resolveRequiredAgencies,
  summarizeProductScoring,
} from './judge-assignment';

function agency(
  overrides: Partial<ManagingAgencySummary> & { id: string },
): ManagingAgencySummary {
  return {
    code: overrides.id.toUpperCase(),
    name: `Agency ${overrides.id}`,
    order: 0,
    isActive: true,
    ...overrides,
  };
}

describe('judge-assignment in-process core', () => {
  describe('resolveRequiredAgencies', () => {
    const activeA = agency({ id: 'a1', code: 'BNNMT', order: 2 });
    const activeB = agency({ id: 'a2', code: 'BCT', order: 1 });
    const inactiveC = agency({
      id: 'a3',
      code: 'BYT',
      order: 3,
      isActive: false,
    });

    it('filters inactive category agencies and sorts fallback by order ASC, code ASC in both modes', () => {
      const source = {
        requiredAgencySnapshot: null,
        categoryAgencies: [activeA, inactiveC, activeB],
      };

      expect(resolveRequiredAgencies(source, 'display')).toEqual([
        activeB,
        activeA,
      ]);
      expect(resolveRequiredAgencies(source, 'assignment')).toEqual([
        activeB,
        activeA,
      ]);
    });

    it('drops malformed or inactive snapshot entries and falls back when none remain', () => {
      const malformedSnapshot = [
        null,
        'bad',
        ['nested'],
        { id: 'only-id' },
        { id: 'x', code: 'X', name: 'Inactive X', isActive: false },
      ];
      expect(
        resolveRequiredAgencies(
          {
            requiredAgencySnapshot: malformedSnapshot,
            categoryAgencies: [activeA, inactiveC],
          },
          'display',
        ),
      ).toEqual([activeA]);
    });

    it('preserves valid snapshot in display mode even when an agency was later deactivated, but excludes it in assignment mode', () => {
      const snapshot = [
        {
          id: 'a1',
          code: 'BNNMT',
          name: 'Agency a1',
          order: 2,
          isActive: true,
        },
        { id: 'a3', code: 'BYT', name: 'Agency a3', order: 3, isActive: true },
      ];
      const source = {
        requiredAgencySnapshot: snapshot,
        categoryAgencies: [activeA, inactiveC],
        activeAgencyIds: new Set(['a1']),
      };

      expect(
        resolveRequiredAgencies(source, 'display').map((item) => item.id),
      ).toEqual(['a1', 'a3']);
      expect(
        resolveRequiredAgencies(source, 'assignment').map((item) => item.id),
      ).toEqual(['a1']);
    });

    it('uses categoryAgencies isActive=false signal in assignment mode when activeAgencyIds is omitted', () => {
      const snapshot = [
        {
          id: 'a1',
          code: 'BNNMT',
          name: 'Agency a1',
          order: 2,
          isActive: true,
        },
        { id: 'a3', code: 'BYT', name: 'Agency a3', order: 3, isActive: true },
      ];
      expect(
        resolveRequiredAgencies(
          {
            requiredAgencySnapshot: snapshot,
            categoryAgencies: [activeA, inactiveC],
          },
          'assignment',
        ).map((item) => item.id),
      ).toEqual(['a1']);
    });
  });

  describe('evaluateJudgeProductAccess', () => {
    const allStatuses = Object.values(ProductStatus);

    it.each([
      [ProductStatus.DRAFT, false, 'product-not-open'],
      [ProductStatus.SUBMITTED, false, 'product-not-open'],
      [ProductStatus.RETURNED, false, 'product-not-open'],
      [ProductStatus.APPROVED, true, 'active-assignment'],
      [ProductStatus.SCORING, true, 'active-assignment'],
      [ProductStatus.COMPLETED, true, 'active-assignment'],
    ] as const)(
      'per-product score on %s returns allowed=%s',
      (productStatus, allowed, reason) => {
        const decision = evaluateJudgeProductAccess({
          mode: 'per-product',
          access: 'score',
          productStatus,
          isActiveJudge: true,
          hasActivePerProductAssignment: true,
          hasLegacyCategoryAssignment: true,
          evaluationStatus: EvaluationStatus.IN_PROGRESS,
        });
        expect(decision.allowed).toBe(allowed);
        if (decision.allowed) {
          expect(decision.reason).toBe(reason);
        } else {
          expect(decision.reason).toBe(reason);
        }
      },
    );

    it('rejects inactive judge on per-product even when assignment row is active', () => {
      expect(
        evaluateJudgeProductAccess({
          mode: 'per-product',
          access: 'score',
          productStatus: ProductStatus.SCORING,
          isActiveJudge: false,
          hasActivePerProductAssignment: true,
          hasLegacyCategoryAssignment: true,
        }),
      ).toEqual({ allowed: false, reason: 'not-assigned' });
    });

    it('ignores legacy category assignment when mode is per-product', () => {
      for (const access of ['score', 'read', 'attachment'] as const) {
        expect(
          evaluateJudgeProductAccess({
            mode: 'per-product',
            access,
            productStatus: ProductStatus.APPROVED,
            isActiveJudge: true,
            hasActivePerProductAssignment: false,
            hasLegacyCategoryAssignment: true,
          }),
        ).toEqual({ allowed: false, reason: 'not-assigned' });
      }
    });

    it('allows read and attachment for EXCLUDED evaluation on APPROVED/SCORING/COMPLETED in per-product mode, but blocks score', () => {
      for (const productStatus of [
        ProductStatus.APPROVED,
        ProductStatus.SCORING,
        ProductStatus.COMPLETED,
      ]) {
        expect(
          evaluateJudgeProductAccess({
            mode: 'per-product',
            access: 'score',
            productStatus,
            isActiveJudge: true,
            hasActivePerProductAssignment: false,
            hasLegacyCategoryAssignment: false,
            evaluationStatus: EvaluationStatus.EXCLUDED,
          }),
        ).toEqual({ allowed: false, reason: 'not-assigned' });

        for (const access of ['read', 'attachment'] as const) {
          expect(
            evaluateJudgeProductAccess({
              mode: 'per-product',
              access,
              productStatus,
              isActiveJudge: false,
              hasActivePerProductAssignment: false,
              hasLegacyCategoryAssignment: false,
              evaluationStatus: EvaluationStatus.EXCLUDED,
            }),
          ).toEqual({
            allowed: true,
            mode: 'per-product',
            reason: 'excluded-evaluation',
          });
        }
      }
    });

    it('enforces legacy status matrix across score, read, and attachment', () => {
      for (const productStatus of allStatuses) {
        const scoreDecision = evaluateJudgeProductAccess({
          mode: 'legacy',
          access: 'score',
          productStatus,
          isActiveJudge: true,
          hasActivePerProductAssignment: false,
          hasLegacyCategoryAssignment: true,
        });
        const expectedOpen =
          productStatus === ProductStatus.SUBMITTED ||
          productStatus === ProductStatus.APPROVED ||
          productStatus === ProductStatus.SCORING;
        expect(scoreDecision.allowed).toBe(expectedOpen);

        const readInProgressOnCompleted = evaluateJudgeProductAccess({
          mode: 'legacy',
          access: 'read',
          productStatus: ProductStatus.COMPLETED,
          isActiveJudge: true,
          hasActivePerProductAssignment: false,
          hasLegacyCategoryAssignment: true,
          evaluationStatus: EvaluationStatus.IN_PROGRESS,
        });
        expect(readInProgressOnCompleted).toEqual({
          allowed: false,
          reason: 'evaluation-not-found',
        });

        const attachmentInProgressOnCompleted = evaluateJudgeProductAccess({
          mode: 'legacy',
          access: 'attachment',
          productStatus: ProductStatus.COMPLETED,
          isActiveJudge: true,
          hasActivePerProductAssignment: false,
          hasLegacyCategoryAssignment: true,
          evaluationStatus: EvaluationStatus.IN_PROGRESS,
        });
        expect(attachmentInProgressOnCompleted).toEqual({
          allowed: false,
          reason: 'product-not-open',
        });
      }

      for (const evalStatus of [
        EvaluationStatus.SUBMITTED,
        EvaluationStatus.EXCLUDED,
      ]) {
        for (const access of ['read', 'attachment'] as const) {
          expect(
            evaluateJudgeProductAccess({
              mode: 'legacy',
              access,
              productStatus: ProductStatus.COMPLETED,
              isActiveJudge: true,
              hasActivePerProductAssignment: false,
              hasLegacyCategoryAssignment: true,
              evaluationStatus: evalStatus,
            }).allowed,
          ).toBe(true);
        }
      }
    });
  });

  describe('summarizeProductScoring', () => {
    it('latches to per-product mode when totalPerProductAssignments > 0 even when activePerProductJudgeIds is empty', () => {
      expect(
        summarizeProductScoring({
          totalPerProductAssignments: 2,
          activePerProductJudgeIds: [],
          legacyJudgeIds: ['legacy-j1', 'legacy-j2'],
          submittedJudgeIds: ['legacy-j1'],
        }),
      ).toEqual({
        mode: 'per-product',
        assignedJudgeIds: [],
        assignedJudgeCount: 0,
        submittedEvaluationCount: 0,
        pendingEvaluationCount: 0,
      });
    });

    it('uses legacy judges when totalPerProductAssignments === 0 and counts unique submitted assigned judges', () => {
      expect(
        summarizeProductScoring({
          totalPerProductAssignments: 0,
          activePerProductJudgeIds: [],
          legacyJudgeIds: ['j1', 'j2', 'j1'],
          submittedJudgeIds: ['j1', 'stray-judge'],
        }),
      ).toEqual({
        mode: 'legacy',
        assignedJudgeIds: ['j1', 'j2'],
        assignedJudgeCount: 2,
        submittedEvaluationCount: 1,
        pendingEvaluationCount: 1,
      });
    });
  });

  describe('judgeQueueFilter', () => {
    it('builds consistent 3-branch Prisma and SQL filters', () => {
      const previousUrl = process.env.DATABASE_URL;
      process.env.DATABASE_URL =
        'postgresql://127.0.0.1:5432/ocop_test?schema=public';
      try {
        const filter = judgeQueueFilter('judge-1');
        expect(filter.prisma.OR).toHaveLength(3);
        expect(filter.prisma.OR?.[0]).toMatchObject({
          judgeAssignments: {
            some: {
              judgeId: 'judge-1',
              isActive: true,
              judge: { is: ACTIVE_JUDGE_WHERE },
            },
          },
          status: {
            in: [
              ProductStatus.APPROVED,
              ProductStatus.SCORING,
              ProductStatus.COMPLETED,
            ],
          },
        });
        expect(filter.prisma.OR?.[2]).toMatchObject({
          judgeAssignments: { none: {} },
          category: {
            assignments: {
              some: {
                judgeId: 'judge-1',
                judge: { is: ACTIVE_JUDGE_WHERE },
              },
            },
          },
          status: {
            in: [
              ProductStatus.SUBMITTED,
              ProductStatus.APPROVED,
              ProductStatus.SCORING,
            ],
          },
        });

        const sql = filter.sql('p');
        expect(sql.text).toContain('product_judge_assignments');
        expect(sql.text).toContain('NOT EXISTS');
        expect(sql.text).toContain('judge_assignments');
        expect(sql.values).toContain('judge-1');
      } finally {
        if (previousUrl === undefined) delete process.env.DATABASE_URL;
        else process.env.DATABASE_URL = previousUrl;
      }
    });
  });

  describe('judgeVisibleCategoryWhere', () => {
    it('enforces ACTIVE_JUDGE_WHERE, active organizationUnit, and active managingAgency across all 3 branches', () => {
      const where = judgeVisibleCategoryWhere('judge-99');
      expect(where.OR).toHaveLength(3);
      expect(where.OR?.[0]).toEqual({
        assignments: {
          some: {
            judgeId: 'judge-99',
            judge: { is: ACTIVE_JUDGE_WHERE },
          },
        },
      });
      expect(where.OR?.[1]).toEqual({
        products: {
          some: {
            judgeAssignments: {
              some: {
                judgeId: 'judge-99',
                isActive: true,
                judge: { is: ACTIVE_JUDGE_WHERE },
              },
            },
          },
        },
      });
      expect(where.OR?.[2]).toEqual({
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
                        id: 'judge-99',
                        ...ACTIVE_JUDGE_WHERE,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      });
    });
  });
});
