import { ConflictException, ForbiddenException } from '@nestjs/common';
import { EvaluationStatus } from '@prisma/client';
import {
  assertDraftScoresInScope,
  assertEditableEvaluationVersion,
  computeEvaluationVersionToken,
  planEvaluationSubmission,
  resolveAllowedCriterionIds,
} from './evaluation-rules';

const CRITERIA = [
  {
    id: 'crit-1',
    subCriteria: [
      { id: 'sub-1', options: [{ id: 'opt-1' }, { id: 'opt-2' }] },
      { id: 'sub-2', options: [{ id: 'opt-3' }] },
    ],
  },
  {
    id: 'crit-2',
    subCriteria: [{ id: 'sub-3', options: [{ id: 'opt-4' }] }],
  },
];

describe('evaluation-rules', () => {
  describe('resolveAllowedCriterionIds', () => {
    it('returns all criteria ids when assignedCriterionIds is empty', () => {
      expect(resolveAllowedCriterionIds([], CRITERIA)).toEqual([
        'crit-1',
        'crit-2',
      ]);
    });

    it('filters criteria in order when specific criterionIds are assigned', () => {
      expect(
        resolveAllowedCriterionIds(['crit-2', 'missing'], CRITERIA),
      ).toEqual(['crit-2']);
    });
  });

  describe('computeEvaluationVersionToken', () => {
    it('normalizes score order, trimmed notes, and assigned criterion order', () => {
      const a = computeEvaluationVersionToken(
        EvaluationStatus.IN_PROGRESS,
        [
          { subCriterionId: 'sub-2', optionId: 'opt-3', note: ' ok ' },
          { subCriterionId: 'sub-1', optionId: 'opt-1', note: null },
        ],
        ['crit-2', 'crit-1'],
      );
      const b = computeEvaluationVersionToken(
        EvaluationStatus.IN_PROGRESS,
        [
          { subCriterionId: 'sub-1', optionId: 'opt-1' },
          { subCriterionId: 'sub-2', optionId: 'opt-3', note: 'ok' },
        ],
        ['crit-1', 'crit-2'],
      );

      expect(a).toMatch(/^[0-9a-f]{64}$/);
      expect(a).toBe(b);
    });
  });

  describe('assertEditableEvaluationVersion', () => {
    const messages = {
      submitted: 'Submitted evaluations are immutable',
      versionMismatch: 'Version mismatch',
    };

    it('rejects SUBMITTED and EXCLUDED evaluations', () => {
      expect(() =>
        assertEditableEvaluationVersion(
          { status: EvaluationStatus.SUBMITTED, scores: [] },
          undefined,
          ['crit-1'],
          messages,
        ),
      ).toThrow(new ConflictException(messages.submitted));

      expect(() =>
        assertEditableEvaluationVersion(
          { status: EvaluationStatus.EXCLUDED, scores: [] },
          undefined,
          ['crit-1'],
          messages,
        ),
      ).toThrow(new ConflictException('Excluded evaluations are read-only'));
    });

    it('rejects mismatched expectedVersionToken and accepts matching or undefined token', () => {
      const existing = {
        status: EvaluationStatus.IN_PROGRESS,
        scores: [{ subCriterionId: 'sub-1', optionId: 'opt-1', note: 'x' }],
      };
      const token = computeEvaluationVersionToken(
        existing.status,
        existing.scores,
        ['crit-1'],
      );

      expect(() =>
        assertEditableEvaluationVersion(existing, token, ['crit-1'], messages),
      ).not.toThrow();
      expect(() =>
        assertEditableEvaluationVersion(
          existing,
          undefined,
          ['crit-1'],
          messages,
        ),
      ).not.toThrow();
      expect(() =>
        assertEditableEvaluationVersion(
          existing,
          'wrong-token',
          ['crit-1'],
          messages,
        ),
      ).toThrow(new ConflictException(messages.versionMismatch));
    });
  });

  describe('assertDraftScoresInScope', () => {
    it('accepts valid scores within allowed criteria', () => {
      expect(() =>
        assertDraftScoresInScope(
          [{ subCriterionId: 'sub-1', optionId: 'opt-2' }],
          CRITERIA,
          ['crit-1'],
        ),
      ).not.toThrow();
    });

    it('rejects duplicate subCriterionId, invalid optionId, or unassigned criterion', () => {
      expect(() =>
        assertDraftScoresInScope(
          [
            { subCriterionId: 'sub-1', optionId: 'opt-1' },
            { subCriterionId: 'sub-1', optionId: 'opt-2' },
          ],
          CRITERIA,
          ['crit-1'],
        ),
      ).toThrow(ForbiddenException);

      expect(() =>
        assertDraftScoresInScope(
          [{ subCriterionId: 'sub-1', optionId: 'opt-4' }],
          CRITERIA,
          ['crit-1'],
        ),
      ).toThrow(ForbiddenException);

      expect(() =>
        assertDraftScoresInScope(
          [{ subCriterionId: 'sub-3', optionId: 'opt-4' }],
          CRITERIA,
          ['crit-1'],
        ),
      ).toThrow(ForbiddenException);
    });
  });

  describe('planEvaluationSubmission', () => {
    const baseInput = {
      submittedAt: new Date('2026-11-24T10:00:00.000Z'),
      assignedCriterionIds: ['crit-1'],
      expectedSubCriterionIds: ['sub-1', 'sub-2'],
      product: {
        id: 'prod-1',
        codeNumber: 12,
        name: 'Mật ong',
        description: 'Mô tả',
        formData: { entityName: 'HTX' },
        category: { id: 'cat-1', name: 'Mật ong' },
      },
      criteriaSet: {
        id: 'set-1',
        name: 'Bộ tiêu chí',
        source: 'QĐ 26',
        version: 'v1',
        sourceHash: 'hash',
      },
      judge: {
        id: 'judge-1',
        fullName: 'Nguyễn Văn A',
        organizationUnit: { id: 'u1', code: 'DV1', name: 'Đơn vị 1' },
      },
    };

    const scoreSub2 = {
      subCriterionId: 'sub-2',
      optionId: 'opt-3',
      note: 'note 2',
      subCriterion: {
        id: 'sub-2',
        code: 'A.2',
        content: 'Sub 2',
        criterion: { id: 'crit-1', code: 'A', name: 'Crit A' },
      },
      option: { id: 'opt-3', label: 'Good', points: 25 },
    };

    const scoreSub1 = {
      subCriterionId: 'sub-1',
      optionId: 'opt-1',
      note: null,
      subCriterion: {
        id: 'sub-1',
        code: 'A.1',
        content: 'Sub 1',
        criterion: { id: 'crit-1', code: 'A', name: 'Crit A' },
      },
      option: { id: 'opt-1', label: 'Great', points: 40 },
    };

    it('rejects empty scores, out-of-scope scores, or missing criteriaSet', () => {
      expect(() =>
        planEvaluationSubmission({ ...baseInput, scores: [] }),
      ).toThrow(ConflictException);

      expect(() =>
        planEvaluationSubmission({
          ...baseInput,
          scores: [
            {
              ...scoreSub1,
              subCriterionId: 'sub-outside',
            },
          ],
        }),
      ).toThrow(ConflictException);

      expect(() =>
        planEvaluationSubmission({
          ...baseInput,
          criteriaSet: null,
          scores: [scoreSub1],
        }),
      ).toThrow(ConflictException);
    });

    it('computes total, orders snapshot v2 scores by expectedSubCriterionIds, formats product code, and computes nextVersionToken', () => {
      const plan = planEvaluationSubmission({
        ...baseInput,
        scores: [scoreSub2, scoreSub1],
      });

      expect(plan.total).toBe(65);
      expect(plan.submissionSnapshot).toEqual({
        version: 2,
        submittedAt: '2026-11-24T10:00:00.000Z',
        product: {
          id: 'prod-1',
          codeNumber: 12,
          code: 'OCOP-000012',
          name: 'Mật ong',
          description: 'Mô tả',
          formData: { entityName: 'HTX' },
          category: { id: 'cat-1', name: 'Mật ong' },
        },
        criteriaSet: baseInput.criteriaSet,
        judge: baseInput.judge,
        assignedCriterionIds: ['crit-1'],
        scores: [
          {
            criterion: { id: 'crit-1', code: 'A', name: 'Crit A' },
            subCriterion: { id: 'sub-1', code: 'A.1', content: 'Sub 1' },
            option: { id: 'opt-1', label: 'Great', points: 40 },
            note: null,
          },
          {
            criterion: { id: 'crit-1', code: 'A', name: 'Crit A' },
            subCriterion: { id: 'sub-2', code: 'A.2', content: 'Sub 2' },
            option: { id: 'opt-3', label: 'Good', points: 25 },
            note: 'note 2',
          },
        ],
        total: 65,
      });
      expect(plan.nextVersionToken).toBe(
        computeEvaluationVersionToken(
          EvaluationStatus.SUBMITTED,
          [scoreSub2, scoreSub1],
          ['crit-1'],
        ),
      );
    });
  });
});
