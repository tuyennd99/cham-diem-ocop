import { EVALUATION_STATUS } from '@ocop/shared';
import type { EvaluationData, SaveEvaluationInput } from '../types/judge';

export interface StoredJudgeDraft {
  readonly baseVersionToken?: string;
  readonly selected: Record<string, string>;
  readonly notes: Record<string, string>;
}

export interface ServerEvaluationState {
  readonly validSubCriterionIds: Set<string>;
  readonly validOptionsBySubCriterion: Map<string, Set<string>>;
  readonly initialSelected: Record<string, string>;
  readonly initialNotes: Record<string, string>;
}

export interface ReconcileRemoteEvaluationInput {
  readonly remoteData: EvaluationData;
  readonly isInitialSeed: boolean;
  readonly storedDraft: StoredJudgeDraft | null;
  readonly localSnapshot: {
    readonly selected: Record<string, string>;
    readonly notes: Record<string, string>;
    readonly savedSelected: Record<string, string>;
    readonly savedNotes: Record<string, string>;
    readonly hasConflict: boolean;
    readonly activeCriterionId: string;
  };
}

export interface ReconcileRemoteEvaluationResult {
  readonly selected?: Record<string, string>;
  readonly notes?: Record<string, string>;
  readonly savedSelected?: Record<string, string>;
  readonly savedNotes?: Record<string, string>;
  readonly versionToken?: string;
  readonly hasConflict?: boolean;
  readonly clearDraft: boolean;
  readonly error?: string;
  readonly notice?: string;
  readonly activeCriterionId?: string;
}

function defaultStorage(
  kind: 'getItem' | 'setItem' | 'removeItem',
): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null {
  if (typeof window === 'undefined') return null;
  try {
    const storage = window.sessionStorage;
    return storage && typeof storage[kind] === 'function' ? storage : null;
  } catch {
    return null;
  }
}

export function judgeDraftStorageKey(userId: string, productId: string): string {
  return `ocop:judge-draft:${userId}:${productId}`;
}

export function readStoredJudgeDraft(
  storageKey: string,
  storage?: Pick<Storage, 'getItem'> | null,
): StoredJudgeDraft | null {
  const target = storage === undefined ? defaultStorage('getItem') : storage;
  if (!target) return null;
  try {
    const raw = target.getItem(storageKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const record = parsed as Record<string, unknown>;
    const selected: Record<string, string> = {};
    if (record.selected && typeof record.selected === 'object' && !Array.isArray(record.selected)) {
      for (const [k, v] of Object.entries(record.selected)) {
        if (typeof v === 'string') selected[k] = v;
      }
    }
    const notes: Record<string, string> = {};
    if (record.notes && typeof record.notes === 'object' && !Array.isArray(record.notes)) {
      for (const [k, v] of Object.entries(record.notes)) {
        if (typeof v === 'string') notes[k] = v;
      }
    }
    const baseVersionToken =
      typeof record.baseVersionToken === 'string' ? record.baseVersionToken : undefined;
    return { baseVersionToken, selected, notes };
  } catch {
    return null;
  }
}

export function writeStoredJudgeDraft(
  storageKey: string,
  draft: StoredJudgeDraft,
  storage?: Pick<Storage, 'setItem'> | null,
): void {
  const target = storage === undefined ? defaultStorage('setItem') : storage;
  if (!target) return;
  try {
    target.setItem(storageKey, JSON.stringify(draft));
  } catch {
    // ignore storage quota failures
  }
}

export function clearStoredJudgeDraft(
  storageKey: string,
  storage?: Pick<Storage, 'removeItem'> | null,
): void {
  const target = storage === undefined ? defaultStorage('removeItem') : storage;
  if (!target) return;
  try {
    target.removeItem(storageKey);
  } catch {
    // ignore
  }
}

export function areStringRecordsEqual(
  a: Record<string, string>,
  b: Record<string, string>,
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  return keysA.every((key) => a[key] === b[key]);
}

export function isEvaluationLocked(status?: string): boolean {
  return status === EVALUATION_STATUS.SUBMITTED || status === EVALUATION_STATUS.EXCLUDED;
}

export function buildServerEvaluationState(remoteData: EvaluationData): ServerEvaluationState {
  const validSubCriterionIds = new Set<string>();
  const validOptionsBySubCriterion = new Map<string, Set<string>>();
  for (const criterion of remoteData.criteria) {
    for (const sub of criterion.subCriteria) {
      validSubCriterionIds.add(sub.id);
      validOptionsBySubCriterion.set(sub.id, new Set(sub.options.map((opt) => opt.id)));
    }
  }
  const initialSelected: Record<string, string> = {};
  const initialNotes: Record<string, string> = {};
  for (const score of remoteData.evaluation.scores) {
    if (validOptionsBySubCriterion.get(score.subCriterionId)?.has(score.optionId)) {
      initialSelected[score.subCriterionId] = score.optionId;
    }
    if (validSubCriterionIds.has(score.subCriterionId) && score.note) {
      initialNotes[score.subCriterionId] = score.note;
    }
  }
  return { validSubCriterionIds, validOptionsBySubCriterion, initialSelected, initialNotes };
}

export function filterDraftToAssigned(
  draft: StoredJudgeDraft,
  state: Pick<ServerEvaluationState, 'validSubCriterionIds' | 'validOptionsBySubCriterion'>,
): { selected: Record<string, string>; notes: Record<string, string> } {
  const selected: Record<string, string> = {};
  for (const [subId, optionId] of Object.entries(draft.selected)) {
    if (state.validOptionsBySubCriterion.get(subId)?.has(optionId)) {
      selected[subId] = optionId;
    }
  }
  const notes: Record<string, string> = {};
  for (const [subId, note] of Object.entries(draft.notes)) {
    if (state.validSubCriterionIds.has(subId) && note) {
      notes[subId] = note;
    }
  }
  return { selected, notes };
}

export function reconcileRemoteEvaluation(
  input: ReconcileRemoteEvaluationInput,
): ReconcileRemoteEvaluationResult {
  const { remoteData, isInitialSeed, storedDraft, localSnapshot } = input;
  const serverState = buildServerEvaluationState(remoteData);
  const { initialSelected, initialNotes } = serverState;
  const remoteLocked = isEvaluationLocked(remoteData.evaluation.status);
  const firstCriterionId = remoteData.criteria[0]?.id ?? '';

  if (isInitialSeed) {
    const filteredDraft =
      !remoteLocked && storedDraft ? filterDraftToAssigned(storedDraft, serverState) : null;
    const draftDiffers =
      filteredDraft !== null &&
      (!areStringRecordsEqual(filteredDraft.selected, initialSelected) ||
        !areStringRecordsEqual(filteredDraft.notes, initialNotes));

    if (draftDiffers && filteredDraft && storedDraft) {
      const conflict = Boolean(
        storedDraft.baseVersionToken &&
        remoteData.evaluation.versionToken &&
        storedDraft.baseVersionToken !== remoteData.evaluation.versionToken,
      );
      return {
        savedSelected: initialSelected,
        savedNotes: initialNotes,
        selected: filteredDraft.selected,
        notes: filteredDraft.notes,
        versionToken: storedDraft.baseVersionToken ?? remoteData.evaluation.versionToken,
        hasConflict: conflict,
        clearDraft: false,
        activeCriterionId: firstCriterionId,
        ...(conflict
          ? {
              error:
                'Phiếu chấm trên máy chủ đã thay đổi từ một phiên khác. Bản nháp cục bộ của bạn vẫn được giữ lại.',
              notice: 'Đang giữ bản nháp cục bộ (có xung đột phiên bản với máy chủ)',
            }
          : {
              notice: 'Đã khôi phục bản nháp chưa lưu từ phiên làm việc trước.',
            }),
      };
    }

    return {
      savedSelected: initialSelected,
      savedNotes: initialNotes,
      selected: initialSelected,
      notes: initialNotes,
      versionToken: remoteData.evaluation.versionToken,
      hasConflict: false,
      clearDraft: remoteLocked,
      activeCriterionId: firstCriterionId,
    };
  }

  const currentlyClean =
    areStringRecordsEqual(localSnapshot.selected, localSnapshot.savedSelected) &&
    areStringRecordsEqual(localSnapshot.notes, localSnapshot.savedNotes) &&
    !localSnapshot.hasConflict;

  const activeCriterionExists = remoteData.criteria.some(
    (criterion) => criterion.id === localSnapshot.activeCriterionId,
  );
  const nextActiveCriterionId = activeCriterionExists ? undefined : firstCriterionId;

  if (remoteLocked || currentlyClean) {
    return {
      savedSelected: initialSelected,
      savedNotes: initialNotes,
      selected: initialSelected,
      notes: initialNotes,
      versionToken: remoteData.evaluation.versionToken,
      hasConflict: false,
      clearDraft: remoteLocked,
      ...(nextActiveCriterionId !== undefined ? { activeCriterionId: nextActiveCriterionId } : {}),
    };
  }

  return {
    clearDraft: false,
    ...(nextActiveCriterionId !== undefined ? { activeCriterionId: nextActiveCriterionId } : {}),
  };
}

export function scoreSubCriteria(
  items: EvaluationData['criteria'][number]['subCriteria'],
  selected: Record<string, string>,
): number {
  return items.reduce(
    (sum, sub) => sum + (sub.options.find((option) => option.id === selected[sub.id])?.points ?? 0),
    0,
  );
}

export function summarizeEvaluationProgress(
  criteria: EvaluationData['criteria'],
  selected: Record<string, string>,
): {
  readonly total: number;
  readonly maxPossibleScore: number;
  readonly completed: number;
  readonly completedCriteria: number;
} {
  let total = 0;
  let maxPossibleScore = 0;
  let completed = 0;
  let completedCriteria = 0;
  for (const criterion of criteria) {
    total += scoreSubCriteria(criterion.subCriteria, selected);
    let criterionDone = criterion.subCriteria.length > 0;
    for (const sub of criterion.subCriteria) {
      const selectedId = selected[sub.id];
      if (selectedId) completed += 1;
      else criterionDone = false;
      let maxPts = 0;
      for (const opt of sub.options) {
        if (opt.points > maxPts) maxPts = opt.points;
      }
      maxPossibleScore += maxPts;
    }
    if (criterionDone) completedCriteria += 1;
  }
  return { total, maxPossibleScore, completed, completedCriteria };
}

export function buildEvaluationScoresPayload(
  criteria: EvaluationData['criteria'],
  selected: Record<string, string>,
  notes: Record<string, string>,
): SaveEvaluationInput['scores'] {
  const validSubIds = new Set(criteria.flatMap((c) => c.subCriteria.map((s) => s.id)));
  return Object.entries(selected)
    .filter(([subCriterionId]) => validSubIds.has(subCriterionId))
    .map(([subCriterionId, optionId]) => ({
      subCriterionId,
      optionId,
      ...(notes[subCriterionId] ? { note: notes[subCriterionId] } : {}),
    }));
}
