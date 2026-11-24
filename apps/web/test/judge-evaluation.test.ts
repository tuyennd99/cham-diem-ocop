import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { EVALUATION_STATUS } from '@ocop/shared';
import {
  areStringRecordsEqual,
  buildEvaluationScoresPayload,
  buildServerEvaluationState,
  clearStoredJudgeDraft,
  filterDraftToAssigned,
  isEvaluationLocked,
  judgeDraftStorageKey,
  readStoredJudgeDraft,
  reconcileRemoteEvaluation,
  summarizeEvaluationProgress,
  writeStoredJudgeDraft,
} from '../src/lib/judge-evaluation';
import type { EvaluationData } from '../src/types/judge';

function createMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
    removeItem: (key: string) => {
      map.delete(key);
    },
    dump: () => map,
  };
}

function makeEvaluationData(overrides: Partial<EvaluationData> = {}): EvaluationData {
  return {
    product: {
      id: 'prod-1',
      code: 'OCOP-001',
      codeNumber: 1,
      name: 'Chè Shan Tuyết',
      description: null,
      formData: {},
      category: { id: 'cat-1', name: 'Đồ uống' },
      attachments: [],
    },
    criteria: [
      {
        id: 'crit-1',
        code: 'A1',
        name: 'Nguyên liệu',
        maxScore: 10,
        order: 1,
        sectionCode: 'A',
        sectionName: 'Phần A',
        subCriteria: [
          {
            id: 'sub-1',
            code: 'A1.1',
            content: 'Nguồn gốc rõ ràng',
            maxScore: 5,
            order: 1,
            options: [
              { id: 'opt-1a', label: 'Đạt thấp', points: 2, order: 1 },
              { id: 'opt-1b', label: 'Đạt cao', points: 5, order: 2 },
            ],
          },
          {
            id: 'sub-2',
            code: 'A1.2',
            content: 'Ổn định nguồn cung',
            maxScore: 5,
            order: 2,
            options: [{ id: 'opt-2a', label: 'Tốt', points: 5, order: 1 }],
          },
        ],
      },
      {
        id: 'crit-2',
        code: 'B1',
        name: 'Bao bì',
        maxScore: 6,
        order: 2,
        sectionCode: 'B',
        sectionName: 'Phần B',
        subCriteria: [
          {
            id: 'sub-3',
            code: 'B1.1',
            content: 'Nhãn mác',
            maxScore: 6,
            order: 1,
            options: [
              { id: 'opt-3a', label: 'Cơ bản', points: 3, order: 1 },
              { id: 'opt-3b', label: 'Chuẩn', points: 6, order: 2 },
            ],
          },
        ],
      },
    ],
    evaluation: {
      id: 'eval-1',
      status: EVALUATION_STATUS.DRAFT,
      total: null,
      versionToken: 'v1',
      scores: [{ subCriterionId: 'sub-1', optionId: 'opt-1a', note: 'Ghi chú máy chủ' }],
    },
    ...overrides,
  };
}

describe('judge-evaluation (#99)', () => {
  it('reads, writes, clears drafts safely in Storage and handles corrupted payloads', () => {
    const storage = createMemoryStorage();
    const key = judgeDraftStorageKey('judge-1', 'prod-1');
    assert.equal(key, 'ocop:judge-draft:judge-1:prod-1');
    assert.equal(readStoredJudgeDraft(key, storage), null);

    writeStoredJudgeDraft(
      key,
      {
        baseVersionToken: 'v1',
        selected: { 'sub-1': 'opt-1b' },
        notes: { 'sub-1': 'Sửa điểm' },
      },
      storage,
    );
    assert.deepEqual(readStoredJudgeDraft(key, storage), {
      baseVersionToken: 'v1',
      selected: { 'sub-1': 'opt-1b' },
      notes: { 'sub-1': 'Sửa điểm' },
    });

    clearStoredJudgeDraft(key, storage);
    assert.equal(readStoredJudgeDraft(key, storage), null);

    // Corrupted JSON & non-object payload & quota throw
    storage.setItem(key, '{bad json');
    assert.equal(readStoredJudgeDraft(key, storage), null);
    storage.setItem(key, JSON.stringify(['not', 'an', 'object']));
    assert.equal(readStoredJudgeDraft(key, storage), null);
    storage.setItem(
      key,
      JSON.stringify({
        baseVersionToken: 123,
        selected: { 'sub-1': 'opt-1a', bad: 42 },
        notes: ['bad'],
      }),
    );
    assert.deepEqual(readStoredJudgeDraft(key, storage), {
      baseVersionToken: undefined,
      selected: { 'sub-1': 'opt-1a' },
      notes: {},
    });

    assert.doesNotThrow(() =>
      writeStoredJudgeDraft(
        key,
        { selected: {}, notes: {} },
        {
          setItem: () => {
            throw new Error('QuotaExceededError');
          },
        },
      ),
    );
  });

  it('compares string records, checks locked status, builds server state, and filters drafts to assigned criteria', () => {
    assert.equal(areStringRecordsEqual({ a: '1', b: '2' }, { b: '2', a: '1' }), true);
    assert.equal(areStringRecordsEqual({ a: '1' }, { a: '2' }), false);
    assert.equal(areStringRecordsEqual({ a: '1' }, { a: '1', b: '2' }), false);

    assert.equal(isEvaluationLocked(EVALUATION_STATUS.SUBMITTED), true);
    assert.equal(isEvaluationLocked(EVALUATION_STATUS.EXCLUDED), true);
    assert.equal(isEvaluationLocked(EVALUATION_STATUS.DRAFT), false);
    assert.equal(isEvaluationLocked(undefined), false);

    const remoteData = makeEvaluationData({
      evaluation: {
        id: 'eval-1',
        status: EVALUATION_STATUS.DRAFT,
        total: null,
        versionToken: 'v1',
        scores: [
          { subCriterionId: 'sub-1', optionId: 'opt-1a', note: 'Hợp lệ' },
          { subCriterionId: 'sub-2', optionId: 'invalid-opt', note: '' },
          { subCriterionId: 'unassigned-sub', optionId: 'opt-x', note: 'Bỏ qua' },
        ],
      },
    });
    const serverState = buildServerEvaluationState(remoteData);
    assert.deepEqual(serverState.initialSelected, { 'sub-1': 'opt-1a' });
    assert.deepEqual(serverState.initialNotes, { 'sub-1': 'Hợp lệ' });

    const filtered = filterDraftToAssigned(
      {
        baseVersionToken: 'v1',
        selected: {
          'sub-1': 'opt-1b',
          'sub-2': 'invalid-option',
          'removed-sub': 'opt-x',
        },
        notes: {
          'sub-1': 'Ghi chú giữ lại',
          'sub-2': '',
          'removed-sub': 'Xóa ghi chú tiêu chí đã gỡ',
        },
      },
      serverState,
    );
    assert.deepEqual(filtered, {
      selected: { 'sub-1': 'opt-1b' },
      notes: { 'sub-1': 'Ghi chú giữ lại' },
    });
  });

  it('reconciles initial seed: restores matching draft, flags version conflict, and clears locked drafts', () => {
    const remoteData = makeEvaluationData();

    // Matching version draft restores cleanly without conflict
    const restored = reconcileRemoteEvaluation({
      remoteData,
      isInitialSeed: true,
      storedDraft: {
        baseVersionToken: 'v1',
        selected: { 'sub-1': 'opt-1b', 'removed-sub': 'opt-x' },
        notes: { 'sub-1': 'Bản nháp' },
      },
      localSnapshot: {
        selected: {},
        notes: {},
        savedSelected: {},
        savedNotes: {},
        hasConflict: false,
        activeCriterionId: '',
      },
    });
    assert.equal(restored.hasConflict, false);
    assert.equal(restored.clearDraft, false);
    assert.deepEqual(restored.selected, { 'sub-1': 'opt-1b' });
    assert.deepEqual(restored.savedSelected, { 'sub-1': 'opt-1a' });
    assert.equal(restored.versionToken, 'v1');
    assert.equal(restored.activeCriterionId, 'crit-1');
    assert.equal(restored.notice, 'Đã khôi phục bản nháp chưa lưu từ phiên làm việc trước.');

    // Mismatched baseVersionToken preserves local draft and raises conflict warning
    const conflicted = reconcileRemoteEvaluation({
      remoteData: makeEvaluationData({
        evaluation: {
          id: 'eval-1',
          status: EVALUATION_STATUS.DRAFT,
          total: null,
          versionToken: 'v2',
          scores: [{ subCriterionId: 'sub-1', optionId: 'opt-1a' }],
        },
      }),
      isInitialSeed: true,
      storedDraft: {
        baseVersionToken: 'v1',
        selected: { 'sub-1': 'opt-1b' },
        notes: {},
      },
      localSnapshot: {
        selected: {},
        notes: {},
        savedSelected: {},
        savedNotes: {},
        hasConflict: false,
        activeCriterionId: '',
      },
    });
    assert.equal(conflicted.hasConflict, true);
    assert.equal(conflicted.versionToken, 'v1');
    assert.ok(conflicted.error?.includes('máy chủ đã thay đổi'));
    assert.ok(conflicted.notice?.includes('xung đột'));

    // Locked evaluation (SUBMITTED / EXCLUDED) ignores local draft and requests draft removal
    for (const lockedStatus of [EVALUATION_STATUS.SUBMITTED, EVALUATION_STATUS.EXCLUDED]) {
      const lockedSeed = reconcileRemoteEvaluation({
        remoteData: makeEvaluationData({
          evaluation: {
            id: 'eval-1',
            status: lockedStatus,
            total: 5,
            versionToken: 'v2',
            scores: [{ subCriterionId: 'sub-1', optionId: 'opt-1b' }],
          },
        }),
        isInitialSeed: true,
        storedDraft: {
          baseVersionToken: 'v1',
          selected: { 'sub-1': 'opt-1a' },
          notes: {},
        },
        localSnapshot: {
          selected: {},
          notes: {},
          savedSelected: {},
          savedNotes: {},
          hasConflict: false,
          activeCriterionId: '',
        },
      });
      assert.equal(lockedSeed.clearDraft, true);
      assert.equal(lockedSeed.hasConflict, false);
      assert.deepEqual(lockedSeed.selected, { 'sub-1': 'opt-1b' });
    }
  });

  it('reconciles background refetches: syncs when clean or locked, preserves dirty local edits, and guards activeCriterionId', () => {
    const updatedServer = makeEvaluationData({
      evaluation: {
        id: 'eval-1',
        status: EVALUATION_STATUS.DRAFT,
        total: null,
        versionToken: 'v2',
        scores: [{ subCriterionId: 'sub-1', optionId: 'opt-1b', note: 'Từ tab khác' }],
      },
    });

    // Clean local state syncs to updated server
    const cleanSync = reconcileRemoteEvaluation({
      remoteData: updatedServer,
      isInitialSeed: false,
      storedDraft: null,
      localSnapshot: {
        selected: { 'sub-1': 'opt-1a' },
        notes: {},
        savedSelected: { 'sub-1': 'opt-1a' },
        savedNotes: {},
        hasConflict: false,
        activeCriterionId: 'crit-2',
      },
    });
    assert.deepEqual(cleanSync.selected, { 'sub-1': 'opt-1b' });
    assert.deepEqual(cleanSync.notes, { 'sub-1': 'Từ tab khác' });
    assert.equal(cleanSync.versionToken, 'v2');
    assert.equal(cleanSync.activeCriterionId, undefined);

    // Dirty local edits are preserved on background refetch, while missing activeCriterionId falls back
    const dirtyPreserved = reconcileRemoteEvaluation({
      remoteData: updatedServer,
      isInitialSeed: false,
      storedDraft: null,
      localSnapshot: {
        selected: { 'sub-1': 'opt-1a', 'sub-2': 'opt-2a' },
        notes: {},
        savedSelected: { 'sub-1': 'opt-1a' },
        savedNotes: {},
        hasConflict: false,
        activeCriterionId: 'removed-criterion',
      },
    });
    assert.equal(dirtyPreserved.selected, undefined);
    assert.equal(dirtyPreserved.clearDraft, false);
    assert.equal(dirtyPreserved.activeCriterionId, 'crit-1');

    // Remote locked overrides even dirty local edits and clears draft
    const lockedSync = reconcileRemoteEvaluation({
      remoteData: makeEvaluationData({
        evaluation: {
          id: 'eval-1',
          status: EVALUATION_STATUS.EXCLUDED,
          total: 2,
          versionToken: 'v3',
          scores: [{ subCriterionId: 'sub-1', optionId: 'opt-1a' }],
        },
      }),
      isInitialSeed: false,
      storedDraft: null,
      localSnapshot: {
        selected: { 'sub-1': 'opt-1b' },
        notes: {},
        savedSelected: { 'sub-1': 'opt-1a' },
        savedNotes: {},
        hasConflict: false,
        activeCriterionId: 'crit-1',
      },
    });
    assert.equal(lockedSync.clearDraft, true);
    assert.deepEqual(lockedSync.selected, { 'sub-1': 'opt-1a' });
    assert.equal(lockedSync.versionToken, 'v3');
  });

  it('summarizes score progress and builds payload filtering unassigned criteria and blank notes', () => {
    const data = makeEvaluationData();
    const selected = {
      'sub-1': 'opt-1b', // 5 pts
      'sub-2': 'opt-2a', // 5 pts -> crit-1 complete
      'unassigned-sub': 'opt-x',
    };
    const notes = {
      'sub-1': 'Minh chứng đầy đủ',
      'sub-2': '',
      'sub-3': 'Ghi chú chưa chọn điểm',
      'unassigned-sub': 'Ngoài phạm vi',
    };

    assert.deepEqual(summarizeEvaluationProgress(data.criteria, selected), {
      total: 10,
      maxPossibleScore: 16,
      completed: 2,
      completedCriteria: 1,
    });

    assert.deepEqual(buildEvaluationScoresPayload(data.criteria, selected, notes), [
      { subCriterionId: 'sub-1', optionId: 'opt-1b', note: 'Minh chứng đầy đủ' },
      { subCriterionId: 'sub-2', optionId: 'opt-2a' },
    ]);
  });
});
