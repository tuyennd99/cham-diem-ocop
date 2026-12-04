import { BadRequestException, ConflictException } from '@nestjs/common';
import {
  assertOpenProductsCoveredByAssignments,
  assignmentKey,
  computeChangedAssignmentKeys,
  parseAssignmentKey,
  validateAssignmentCriteriaScope,
  type CategoryWithCriteria,
} from './assignment-coverage';

const catFood: CategoryWithCriteria = {
  id: 'cat-food',
  name: 'Thực phẩm',
  criteriaSet: {
    criteria: [
      { id: 'crit-a', code: 'A' },
      { id: 'crit-b', code: 'B' },
    ],
  },
};

const catDrink: CategoryWithCriteria = {
  id: 'cat-drink',
  name: 'Đồ uống',
  criteriaSet: {
    criteria: [{ id: 'crit-c', code: 'C' }],
  },
};

const categoryById = new Map<string, CategoryWithCriteria>([
  [catFood.id, catFood],
  [catDrink.id, catDrink],
]);

describe('assignment-coverage pure core', () => {
  it('round-trips judgeId and categoryId via assignmentKey and parseAssignmentKey', () => {
    const key = assignmentKey('judge:1', 'cat:2');
    expect(parseAssignmentKey(key)).toEqual(['judge:1', 'cat:2']);
  });

  describe('validateAssignmentCriteriaScope', () => {
    it('accepts empty criterionIds or criteria belonging to the category and rejects foreign/unknown category criteria', () => {
      expect(() =>
        validateAssignmentCriteriaScope(
          [
            { judgeId: 'j1', categoryId: 'cat-food', criterionIds: [] },
            { judgeId: 'j2', categoryId: 'cat-food', criterionIds: ['crit-a'] },
          ],
          categoryById,
        ),
      ).not.toThrow();

      expect(() =>
        validateAssignmentCriteriaScope(
          [{ judgeId: 'j1', categoryId: 'cat-food', criterionIds: ['crit-c'] }],
          categoryById,
        ),
      ).toThrow(
        new BadRequestException(
          'Assignment criterion must belong to its category',
        ),
      );

      expect(() =>
        validateAssignmentCriteriaScope(
          [
            {
              judgeId: 'j1',
              categoryId: 'missing-cat',
              criterionIds: ['crit-a'],
            },
          ],
          categoryById,
        ),
      ).toThrow(BadRequestException);
    });
  });

  describe('assertOpenProductsCoveredByAssignments', () => {
    it('reports missing judge and missing criteria only for categories with open products', () => {
      expect(() =>
        assertOpenProductsCoveredByAssignments(
          [{ judgeId: 'j1', categoryId: 'cat-food', criterionIds: ['crit-a'] }],
          [
            { id: 'p1', categoryId: 'cat-food' },
            { id: 'p2', categoryId: 'cat-drink' },
          ],
          [catFood, catDrink],
        ),
      ).toThrow(
        new ConflictException(
          'Phân công chưa phủ đủ tiêu chí cho Thực phẩm: thiếu B; Đồ uống: chưa có giám khảo',
        ),
      );
    });

    it('passes when split assignments cover all criteria or when a judge has empty criterionIds', () => {
      expect(() =>
        assertOpenProductsCoveredByAssignments(
          [
            { judgeId: 'j1', categoryId: 'cat-food', criterionIds: ['crit-a'] },
            { judgeId: 'j2', categoryId: 'cat-food', criterionIds: ['crit-b'] },
          ],
          [{ id: 'p1', categoryId: 'cat-food' }],
          [catFood, catDrink],
        ),
      ).not.toThrow();

      expect(() =>
        assertOpenProductsCoveredByAssignments(
          [{ judgeId: 'j1', categoryId: 'cat-food', criterionIds: [] }],
          [{ id: 'p1', categoryId: 'cat-food' }],
          [catFood],
        ),
      ).not.toThrow();
    });
  });

  describe('computeChangedAssignmentKeys', () => {
    it('treats reordered criterionIds and [] vs full criterion list as unchanged', () => {
      const result = computeChangedAssignmentKeys(
        [
          {
            judgeId: 'j1',
            categoryId: 'cat-food',
            criterionIds: ['crit-b', 'crit-a'],
          },
        ],
        [{ judgeId: 'j1', categoryId: 'cat-food', criterionIds: [] }],
        categoryById,
      );

      expect(result.changedKeys.size).toBe(0);
      expect(result.hasChanges).toBe(false);
    });

    it('detects added, removed, and scope-changed assignment keys', () => {
      const result = computeChangedAssignmentKeys(
        [
          { judgeId: 'j1', categoryId: 'cat-food', criterionIds: ['crit-a'] },
          { judgeId: 'j2', categoryId: 'cat-food', criterionIds: ['crit-b'] },
        ],
        [
          {
            judgeId: 'j1',
            categoryId: 'cat-food',
            criterionIds: ['crit-a', 'crit-b'],
          },
          { judgeId: 'j3', categoryId: 'cat-drink', criterionIds: [] },
        ],
        categoryById,
      );

      expect(result.hasChanges).toBe(true);
      expect(result.changedKeys).toEqual(
        new Set([
          assignmentKey('j1', 'cat-food'),
          assignmentKey('j2', 'cat-food'),
          assignmentKey('j3', 'cat-drink'),
        ]),
      );
    });
  });
});
