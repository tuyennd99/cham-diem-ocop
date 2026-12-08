import { useEffect, useMemo, useRef, useState } from 'react';
import { PageContainer, PageHeader } from '@/layouts/PageLayout';
import { ATTACHMENT_TYPE, EVALUATION_STATUS, type ScoreOption } from '@ocop/shared';
import { Link, useBlocker } from '@tanstack/react-router';
import { ArrowLeft, Check } from 'lucide-react';
import { toast } from 'sonner';
import { useRetry } from '@/hooks/use-retry';
import AlertError from '@/components/alert-error';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ImagePreviewDialog } from '@/components/image-preview-dialog';
import PageSpin from '@/components/page-spin';
import { ColumnResizeHandle, useResizableColumns } from '@/components/resizable-columns';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { HTTP_STATUS } from '../../constants/http-status';
import { ApiError, errorText, messageOf } from '../../lib/api-error';
import { useSession } from '../../lib/auth';
import { groupJudgeCriteria } from '../../lib/judge-criteria-groups';
import {
  areStringRecordsEqual,
  buildEvaluationScoresPayload,
  clearStoredJudgeDraft,
  isEvaluationLocked,
  judgeDraftStorageKey,
  readStoredJudgeDraft,
  reconcileRemoteEvaluation,
  scoreSubCriteria,
  summarizeEvaluationProgress,
  writeStoredJudgeDraft,
} from '../../lib/judge-evaluation';
import { displayProductCode } from '../../lib/print-format';
import { partitionFormEntries } from '../../lib/utils';
import { useEvaluation, useSaveEvaluation, useSubmitEvaluation } from '../../queries/judge';
import type { EvaluationData } from '../../types/judge';
import { AttachmentLink, PrivateAttachmentThumbnail } from '../registrant/AttachmentLink';

const JUDGE_WORKSPACE_STORAGE_KEY = 'ocop:judge-workspace-widths:v1';
const JUDGE_WORKSPACE_COLUMNS = {
  left: { defaultWidth: 240, minWidth: 200, maxWidth: 380 },
  right: { defaultWidth: 280, minWidth: 240, maxWidth: 480 },
};
const JUDGE_WORKSPACE_CENTER_MIN_WIDTH = 420;

export function JudgeEvaluationPage({ productId }: { productId: string }) {
  const session = useSession();
  const draftStorageKey = judgeDraftStorageKey(session?.user.id ?? 'anon', productId);
  const {
    data: remoteData = null,
    error: loadError,
    isPending: loading,
    isFetching,
    refetch,
  } = useEvaluation(productId);
  const initialRetry = useRetry(errorText(loadError), refetch);
  const saveMutation = useSaveEvaluation(productId);
  const submitMutation = useSubmitEvaluation(productId);
  const [data, setData] = useState<EvaluationData | null>(null);
  const [selected, setSelected] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [savedSelected, setSavedSelected] = useState<Record<string, string>>({});
  const [savedNotes, setSavedNotes] = useState<Record<string, string>>({});
  const [versionToken, setVersionToken] = useState<string | undefined>(undefined);
  const [hasConflict, setHasConflict] = useState(false);
  const [activeCriterionId, setActiveCriterionId] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [activeAction, setActiveAction] = useState<'save' | 'submit' | null>(null);
  const [isReloading, setIsReloading] = useState(false);
  const busy = activeAction !== null || isReloading;
  const [submitConfirmOpen, setSubmitConfirmOpen] = useState(false);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const seededProductIdRef = useRef('');
  const reloadInProgress = useRef(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const localStateRef = useRef({
    selected,
    notes,
    savedSelected,
    savedNotes,
    hasConflict,
    activeCriterionId,
  });
  localStateRef.current = {
    selected,
    notes,
    savedSelected,
    savedNotes,
    hasConflict,
    activeCriterionId,
  };
  const workspaceRef = useRef<HTMLDivElement | null>(null);
  const { containerStyle, ghostRef, getHandleProps } = useResizableColumns({
    storageKey: JUDGE_WORKSPACE_STORAGE_KEY,
    containerRef: workspaceRef,
    columns: JUDGE_WORKSPACE_COLUMNS,
    centerMinWidth: JUDGE_WORKSPACE_CENTER_MIN_WIDTH,
  });

  useEffect(() => {
    if (!remoteData || reloadInProgress.current) return;
    setData(remoteData);
    const seedKey = `${session?.user.id ?? 'anon'}:${remoteData.product.id}`;
    const isInitialSeed = seededProductIdRef.current !== seedKey;
    if (isInitialSeed) {
      seededProductIdRef.current = seedKey;
    }
    const storedDraft =
      isInitialSeed && !isEvaluationLocked(remoteData.evaluation.status)
        ? readStoredJudgeDraft(draftStorageKey)
        : null;
    const outcome = reconcileRemoteEvaluation({
      remoteData,
      isInitialSeed,
      storedDraft,
      localSnapshot: localStateRef.current,
    });
    if (outcome.savedSelected !== undefined) setSavedSelected(outcome.savedSelected);
    if (outcome.savedNotes !== undefined) setSavedNotes(outcome.savedNotes);
    if (outcome.selected !== undefined) setSelected(outcome.selected);
    if (outcome.notes !== undefined) setNotes(outcome.notes);
    if ('versionToken' in outcome && outcome.versionToken !== undefined)
      setVersionToken(outcome.versionToken);
    else if (outcome.savedSelected !== undefined)
      setVersionToken(remoteData.evaluation.versionToken);
    if (outcome.hasConflict !== undefined) setHasConflict(outcome.hasConflict);
    if (outcome.error !== undefined) setError(outcome.error);
    if (outcome.notice !== undefined) setNotice(outcome.notice);
    if (outcome.clearDraft) clearStoredJudgeDraft(draftStorageKey);
    if (outcome.activeCriterionId !== undefined) setActiveCriterionId(outcome.activeCriterionId);
  }, [remoteData, draftStorageKey, session?.user.id, reloadVersion]);

  const sectionGroups = useMemo(() => (data ? groupJudgeCriteria(data.criteria) : []), [data]);

  const isLocked = isEvaluationLocked(data?.evaluation.status);
  const isDirty =
    Boolean(data) &&
    !isLocked &&
    (!areStringRecordsEqual(selected, savedSelected) || !areStringRecordsEqual(notes, savedNotes));

  useEffect(() => {
    if (!data || isLocked) return;
    if (
      areStringRecordsEqual(selected, savedSelected) &&
      areStringRecordsEqual(notes, savedNotes)
    ) {
      if (!hasConflict) {
        clearStoredJudgeDraft(draftStorageKey);
      }
      return;
    }
    writeStoredJudgeDraft(draftStorageKey, {
      baseVersionToken: versionToken,
      selected,
      notes,
    });
  }, [
    data,
    isLocked,
    selected,
    notes,
    savedSelected,
    savedNotes,
    versionToken,
    hasConflict,
    draftStorageKey,
  ]);

  const reloadFromServer = async () => {
    if (busy || isFetching || reloadInProgress.current) return;
    const reloadErrorMessage =
      'Không thể tải lại dữ liệu mới nhất. Bản nháp vẫn được giữ lại. Vui lòng thử lại.';
    reloadInProgress.current = true;
    setIsReloading(true);
    try {
      const refreshed = await refetch();
      if (refreshed.isSuccess && refreshed.data) {
        clearStoredJudgeDraft(draftStorageKey);
        seededProductIdRef.current = '';
        setError('');
        setHasConflict(false);
        setReloadVersion((value) => value + 1);
        toast.info('Đã tải lại dữ liệu phiếu chấm mới nhất từ máy chủ.');
      } else {
        setError(reloadErrorMessage);
      }
    } catch {
      setError(reloadErrorMessage);
    } finally {
      reloadInProgress.current = false;
      setIsReloading(false);
    }
  };

  useBlocker({
    shouldBlockFn: () =>
      isDirty &&
      !window.confirm('Bạn có điểm hoặc ghi chú chưa lưu. Rời trang và bỏ thay đổi vừa nhập?'),
    enableBeforeUnload: () => isDirty,
  });

  const subcriteria = useMemo(
    () => data?.criteria.flatMap((criterion) => criterion.subCriteria) ?? [],
    [data],
  );
  const { total, maxPossibleScore, completed, completedCriteria } = useMemo(
    () => summarizeEvaluationProgress(data?.criteria ?? [], selected),
    [data?.criteria, selected],
  );
  const activeIndex =
    data?.criteria.findIndex((criterion) => criterion.id === activeCriterionId) ?? -1;
  const activeCriterion = activeIndex >= 0 ? data?.criteria[activeIndex] : undefined;

  async function save() {
    if (!data || busy) return;
    setActiveAction('save');
    setError('');
    setNotice('');
    try {
      const saved = await saveMutation.mutateAsync({
        scores: buildEvaluationScoresPayload(data.criteria, selected, notes),
        versionToken,
      });
      setSavedSelected(selected);
      setSavedNotes(notes);
      setVersionToken(saved.versionToken);
      setHasConflict(false);
      clearStoredJudgeDraft(draftStorageKey);
      setNotice('Đã lưu nháp lên máy chủ.');
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === HTTP_STATUS.CONFLICT) {
        setHasConflict(true);
      }
      setError(messageOf(cause));
    } finally {
      setActiveAction(null);
    }
  }

  function requestSubmit() {
    if (busy) return;
    setError('');
    setSubmitConfirmOpen(true);
  }

  async function submit() {
    if (!data || busy) return;
    setActiveAction('submit');
    setError('');
    try {
      const { saved, result } = await submitMutation.mutateAsync({
        scores: buildEvaluationScoresPayload(data.criteria, selected, notes),
        versionToken,
      });
      setSavedSelected(selected);
      setSavedNotes(notes);
      setVersionToken(result.versionToken ?? saved.versionToken);
      setHasConflict(false);
      clearStoredJudgeDraft(draftStorageKey);
      setData((current) =>
        current
          ? {
              ...current,
              evaluation: {
                ...current.evaluation,
                status: result.status,
                total: result.total,
                versionToken: result.versionToken ?? saved.versionToken,
              },
            }
          : current,
      );
      setSubmitConfirmOpen(false);
      setNotice('Đã nộp phiếu chấm chính thức.');
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === HTTP_STATUS.CONFLICT) {
        setHasConflict(true);
      }
      setError(messageOf(cause));
    } finally {
      setActiveAction(null);
    }
  }

  const initialLoadError = initialRetry.error;

  if (initialLoadError && !data)
    return (
      <PageContainer>
        <PageHeader title='Phiếu chấm' />
        <AlertError title='Chưa tải được phiếu chấm' errors={[initialLoadError]} />
        <div className='admin-actions'>
          <Button
            type='button'
            variant='secondary'
            loading={initialRetry.retrying}
            disabled={isFetching}
            onClick={() => void initialRetry.retry()}
          >
            {initialRetry.retrying ? 'Đang tải…' : 'Thử lại'}
          </Button>
          <Button asChild variant='secondary'>
            <Link to='/judge'>Quay lại hàng chờ</Link>
          </Button>
        </div>
      </PageContainer>
    );
  if (loading && !data)
    return (
      <PageContainer aria-busy='true' aria-label='Đang tải phiếu chấm'>
        <PageSpin />
      </PageContainer>
    );
  if (!data) return null;

  const isExcluded = data.evaluation.status === EVALUATION_STATUS.EXCLUDED;
  const locked = data.evaluation.status === EVALUATION_STATUS.SUBMITTED || isExcluded;
  const [entityEntries, productEntries] = partitionFormEntries(data.product.formData);
  const imageAttachments = data.product.attachments.filter(
    (item) => item.type === ATTACHMENT_TYPE.IMAGE,
  );
  const documentAttachments = data.product.attachments.filter(
    (item) => item.type !== ATTACHMENT_TYPE.IMAGE,
  );
  const renderFormSection = (title: string, rows: typeof entityEntries) => (
    <details className='judge-details'>
      <summary>{title}</summary>
      <dl className='detail-facts'>
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd>{row.value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );

  return (
    <PageContainer className='judge-page'>
      <PageHeader
        className='judge-page-header'
        backLink={
          <Link className='text-link inline-flex items-center gap-1 text-sm' to='/judge'>
            <ArrowLeft className='size-4' aria-hidden='true' />
            <span>Danh sách hồ sơ được phân công</span>
          </Link>
        }
        title={data.product.name}
        badge={
          <Badge
            variant='outline'
            className={
              isExcluded
                ? 'status-badge status-draft'
                : locked
                  ? 'status-badge status-completed'
                  : 'status-badge status-scoring'
            }
          >
            {isExcluded ? 'Đã gỡ khỏi hồ sơ · chỉ đọc' : locked ? 'Đã nộp · chỉ đọc' : 'Đang chấm'}
          </Badge>
        }
        description={
          <>
            {data.product.category.name} · Mã hồ sơ{' '}
            <span title={data.product.id}>{displayProductCode(data.product)}</span>
            {locked ? (
              <>
                {' · '}
                <strong>
                  {total}/{maxPossibleScore} điểm
                </strong>
              </>
            ) : null}
          </>
        }
        actions={
          <Button asChild variant='secondary'>
            <Link to='/print/judge/products/$id' params={{ id: productId }}>
              In phiếu chấm A4
            </Link>
          </Button>
        }
      />
      {locked && (
        <p className='form-note'>
          {isExcluded
            ? 'Bạn đã được gỡ khỏi phân công của hồ sơ này. Phiếu chấm được lưu lịch sử ở chế độ chỉ đọc.'
            : 'Phiếu đã nộp và không thể chỉnh sửa.'}
        </p>
      )}
      <div className='judge-workspace' ref={workspaceRef} style={containerStyle}>
        <aside className='judge-criteria-nav' aria-label='Điều hướng tiêu chí'>
          <div className='criteria-progress'>
            <strong>
              {completedCriteria}/{data.criteria.length} tiêu chí đã chọn đủ
            </strong>
            <div
              className='progress-track'
              role='progressbar'
              aria-label='Tiến độ tiêu chí'
              aria-valuemin={0}
              aria-valuemax={data.criteria.length}
              aria-valuenow={completedCriteria}
            >
              <span
                style={{
                  width: `${data.criteria.length ? (completedCriteria / data.criteria.length) * 100 : 0}%`,
                }}
              />
            </div>
          </div>
          {sectionGroups.map((section) => (
            <div className='criteria-nav-group' key={section.key}>
              <h2>{section.label}</h2>
              {section.items.map((criterion) => {
                const selectedCount = criterion.subCriteria.filter((sub) =>
                  Boolean(selected[sub.id]),
                ).length;
                const done =
                  criterion.subCriteria.length > 0 &&
                  selectedCount === criterion.subCriteria.length;
                const score = scoreSubCriteria(criterion.subCriteria, selected);
                return (
                  <button
                    type='button'
                    className={`criterion-nav-item ${criterion.id === activeCriterionId ? 'is-current' : ''}`}
                    key={criterion.id}
                    aria-current={criterion.id === activeCriterionId ? 'true' : undefined}
                    onClick={() => setActiveCriterionId(criterion.id)}
                  >
                    <span className='criterion-nav-name'>
                      {criterion.code}. {criterion.name}
                    </span>
                    <span className='criterion-nav-meta'>
                      <span>
                        {score}/{criterion.maxScore} điểm
                      </span>
                      <span className='inline-flex items-center gap-1'>
                        {done && <Check className='text-accent size-3.5' aria-hidden='true' />}
                        <span>
                          {selectedCount}/{criterion.subCriteria.length} mục
                        </span>
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </aside>
        <ColumnResizeHandle {...getHandleProps('left')} className='judge-resize-handle is-left' />
        <main className='judge-scoring-main'>
          <div className='criteria-summary'>
            <div>
              <h2>
                {activeCriterion
                  ? `${activeCriterion.code} — ${activeCriterion.name}`
                  : 'Chưa có tiêu chí được phân công'}
              </h2>
              {activeCriterion && (
                <p className='text-muted mt-1 text-xs'>
                  Tiêu chí {activeIndex + 1} / {data.criteria.length}
                </p>
              )}
            </div>
            {activeCriterion && (
              <Badge variant='secondary'>Tối đa {activeCriterion.maxScore} điểm</Badge>
            )}
          </div>
          {activeCriterion ? (
            <div className='subcriteria-list'>
              {activeCriterion.subCriteria.map((sub, subIndex) => {
                const subCode = sub.code?.trim() || `${activeCriterion.code}.${subIndex + 1}`;
                return (
                  <fieldset className='score-card' key={sub.id} disabled={locked || busy}>
                    <legend
                      className={activeCriterion.subCriteria.length === 1 ? 'sr-only' : undefined}
                    >
                      {subCode}. {sub.content}
                    </legend>
                    <RadioGroup
                      className='score-options'
                      value={selected[sub.id] ?? ''}
                      disabled={locked || busy}
                      onValueChange={(optionId) => {
                        setSelected((current) => ({ ...current, [sub.id]: optionId }));
                        setNotice('');
                        setError('');
                      }}
                    >
                      {sub.options.map((option: ScoreOption) => {
                        const optionInputId = `score-${sub.id}-${option.id}`;
                        return (
                          <div
                            className={`score-option relative ${selected[sub.id] === option.id ? 'is-selected' : ''}`}
                            key={option.id}
                          >
                            <RadioGroupItem
                              value={option.id}
                              id={optionInputId}
                              onClick={(event) => {
                                if (locked || busy || selected[sub.id] !== option.id) return;
                                event.preventDefault();
                                setSelected((current) => {
                                  const next = { ...current };
                                  delete next[sub.id];
                                  return next;
                                });
                                setNotice('');
                                setError('');
                              }}
                            />
                            <Label
                              htmlFor={optionInputId}
                              className='cursor-pointer leading-normal font-normal text-black after:absolute after:inset-0'
                            >
                              {option.label}
                            </Label>
                            <strong>{option.points} điểm</strong>
                          </div>
                        );
                      })}
                    </RadioGroup>
                    {(!locked || Boolean(notes[sub.id]?.trim())) && (
                      <details className='judge-note' open={Boolean(notes[sub.id]?.trim())}>
                        <summary>
                          Ghi chú của giám khảo
                          {notes[sub.id]?.trim() ? ' (Đã có ghi chú)' : ''}
                        </summary>
                        <Label htmlFor={`note-${sub.id}`}>Ghi chú (không bắt buộc)</Label>
                        <Textarea
                          id={`note-${sub.id}`}
                          rows={3}
                          maxLength={2000}
                          disabled={locked || busy}
                          value={notes[sub.id] ?? ''}
                          onChange={(event) => {
                            const nextValue = event.target.value;
                            setNotes((current) => {
                              const next = { ...current };
                              if (nextValue) next[sub.id] = nextValue;
                              else delete next[sub.id];
                              return next;
                            });
                            setNotice('');
                          }}
                        />
                      </details>
                    )}
                  </fieldset>
                );
              })}
            </div>
          ) : (
            <div className='empty-state'>
              <p>Chưa có tiêu chí nào được phân công cho phiếu này.</p>
            </div>
          )}
          <div className='judge-criterion-nav'>
            <Button
              variant='secondary'
              disabled={busy || activeIndex <= 0}
              onClick={() => setActiveCriterionId(data.criteria[activeIndex - 1]?.id ?? '')}
            >
              ← Tiêu chí trước
            </Button>
            <span>
              {completed}/{subcriteria.length} tiểu tiêu chí đã chọn
            </span>
            <Button
              variant='secondary'
              disabled={busy || activeIndex < 0 || activeIndex >= data.criteria.length - 1}
              onClick={() => setActiveCriterionId(data.criteria[activeIndex + 1]?.id ?? '')}
            >
              Tiêu chí tiếp theo →
            </Button>
          </div>
          {!locked && (
            <footer className='judge-submit-bar'>
              <div className='judge-score-total'>
                <strong aria-live='polite'>{total}</strong>
                <span>/ {maxPossibleScore} điểm tạm tính</span>
              </div>
              <span className='autosave-state' role='status'>
                {notice || (isDirty ? 'Bản nháp có thay đổi chưa lưu' : 'Đã lưu nháp')}
              </span>
              {error && !submitConfirmOpen && (
                <div className='space-y-2'>
                  <AlertError title='Không thể lưu hoặc nộp phiếu chấm' errors={[error]} />
                  {hasConflict && (
                    <Button
                      type='button'
                      size='sm'
                      variant='secondary'
                      loading={isReloading}
                      disabled={busy || isFetching}
                      onClick={() => void reloadFromServer()}
                    >
                      Tải lại dữ liệu mới nhất
                    </Button>
                  )}
                </div>
              )}
              <div className='judge-submit-actions'>
                <Button
                  variant='secondary'
                  loading={activeAction === 'save'}
                  disabled={busy}
                  onClick={() => void save()}
                >
                  {activeAction === 'save' ? 'Đang lưu…' : 'Lưu nháp'}
                </Button>
                <Button
                  loading={activeAction === 'submit'}
                  disabled={busy || !data.criteria.length}
                  onClick={requestSubmit}
                >
                  {activeAction === 'submit' ? 'Đang nộp…' : 'Nộp phiếu chấm'}
                </Button>
              </div>
            </footer>
          )}
        </main>
        <ColumnResizeHandle {...getHandleProps('right')} className='judge-resize-handle is-right' />
        <aside className='judge-evidence-panel' aria-label='Thông tin sản phẩm và minh chứng'>
          <h2>Minh chứng hồ sơ</h2>
          {imageAttachments.length ? (
            <div className='evidence-gallery'>
              {imageAttachments.map((file, idx) => (
                <button
                  type='button'
                  className='evidence-thumb cursor-zoom-in'
                  key={file.id}
                  onClick={() => setPreviewImageIndex(idx)}
                  aria-label={`Xem phóng to ảnh ${file.fileName}`}
                >
                  <span className='evidence-thumb-frame'>
                    <PrivateAttachmentThumbnail
                      mode='judge'
                      productId={productId}
                      attachmentId={file.id}
                      name={file.fileName}
                    />
                  </span>
                  <span className='evidence-thumb-caption'>{file.fileName}</span>
                </button>
              ))}
            </div>
          ) : (
            <p className='text-muted mb-3 text-sm'>Chưa có hình ảnh sản phẩm đính kèm.</p>
          )}
          <section className='evidence-files'>
            <h3>Tệp minh chứng</h3>
            {documentAttachments.length ? (
              <ul>
                {documentAttachments.map((file) => (
                  <li key={file.id}>
                    <AttachmentLink
                      mode='judge'
                      productId={productId}
                      attachmentId={file.id}
                      name={file.fileName}
                      download={false}
                      className='font-normal break-normal'
                    >
                      {/\.pdf$/i.test(file.fileName) ? 'PDF · ' : 'Tệp · '}
                      {file.fileName}
                    </AttachmentLink>
                  </li>
                ))}
              </ul>
            ) : (
              <p className='text-muted text-sm'>Không có tệp minh chứng bổ sung.</p>
            )}
          </section>
          <div className='mt-3'>
            {renderFormSection('Thông tin đơn vị sản xuất', entityEntries)}
            {renderFormSection('Thông tin sản phẩm', productEntries)}
          </div>
        </aside>
        <div ref={ghostRef} className='column-resize-ghost' aria-hidden='true' />
      </div>
      <ImagePreviewDialog
        items={imageAttachments.map((file) => ({
          kind: 'private',
          id: file.id,
          name: file.fileName,
          mode: 'judge',
          productId,
        }))}
        activeIndex={previewImageIndex}
        onIndexChange={setPreviewImageIndex}
        contextLabel={`Hồ sơ: ${data.product.name}`}
      />
      <ConfirmDialog
        open={submitConfirmOpen}
        onOpenChange={(open) => {
          if (!open && !busy) setSubmitConfirmOpen(false);
        }}
        title='Nộp phiếu chấm?'
        description='Sau khi nộp, phiếu chấm sẽ được chốt điểm và chuyển sang chế độ chỉ đọc.'
        confirmLabel='Xác nhận nộp phiếu'
        pending={activeAction === 'submit'}
        error={error}
        onConfirm={() => void submit()}
      />
    </PageContainer>
  );
}
