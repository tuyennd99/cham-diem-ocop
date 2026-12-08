import { useMemo, useState } from 'react';
import { useProductApprovalJudges } from '@/queries/admin-products';
import { ADMIN_MODAL_ACTION } from '@/constants/consts';
import { errorText } from '@/lib/api-error';
import { displayProductCode } from '@/lib/print-format';
import AlertError from '@/components/alert-error';
import { FormField } from '@/components/form-field';
import { MultiCombobox } from '@/components/multi-combobox';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';

export type ProductReviewAction =
  typeof ADMIN_MODAL_ACTION.APPROVE | typeof ADMIN_MODAL_ACTION.RETURN;

export interface ProductReviewDialogProps {
  open: boolean;
  mode: ProductReviewAction;
  productName: string;
  product: { id: string; code?: string | null; codeNumber?: number | null };
  registrantName?: string | null;
  reason: string;
  reasonFieldId: string;
  busy: boolean;
  error: string;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: (judgeIds?: string[]) => void;
}

const EMPTY_CANDIDATES: NonNullable<ReturnType<typeof useProductApprovalJudges>['data']> = [];

export function ProductReviewDialog({
  open,
  mode,
  productName,
  product,
  registrantName,
  reason,
  reasonFieldId,
  busy,
  error,
  onReasonChange,
  onClose,
  onConfirm,
}: ProductReviewDialogProps) {
  const isReturn = mode === ADMIN_MODAL_ACTION.RETURN;
  const isApprove = !isReturn;

  const approvalJudgesQuery = useProductApprovalJudges(
    product.id,
    open && isApprove && Boolean(product.id),
  );
  const candidates = approvalJudgesQuery.data ?? EMPTY_CANDIDATES;
  const sessionKey = open && isApprove ? `${product.id}:${mode}` : '';
  const [prevSessionKey, setPrevSessionKey] = useState('');
  const [editedJudgeIds, setEditedJudgeIds] = useState<string[] | null>(null);
  if (sessionKey !== prevSessionKey) {
    setPrevSessionKey(sessionKey);
    setEditedJudgeIds(null);
  }

  const recommendedIds = useMemo(
    () => candidates.filter((judge) => judge.isRecommended).map((judge) => judge.id),
    [candidates],
  );
  const selectedJudgeIds = editedJudgeIds ?? recommendedIds;

  const judgeOptions = useMemo(
    () =>
      candidates.map((judge) => {
        const unitName = judge.organizationUnit?.name;
        const recommendedTag = judge.isRecommended ? ' (Đề xuất)' : '';
        return {
          value: judge.id,
          label: `${judge.fullName}${unitName ? ` — ${unitName}` : ''}${recommendedTag}`,
        };
      }),
    [candidates],
  );

  const recommendedCount = recommendedIds.length;
  const candidatesError = errorText(approvalJudgesQuery.error);
  const judgesFieldId = `${reasonFieldId}-judges`;
  const judgesError =
    approvalJudgesQuery.isSuccess && selectedJudgeIds.length === 0
      ? 'Vui lòng chọn ít nhất một giám khảo để duyệt hồ sơ.'
      : undefined;
  const judgesDescribedBy = [
    `${judgesFieldId}-hint`,
    judgesError ? `${judgesFieldId}-error` : undefined,
  ]
    .filter(Boolean)
    .join(' ');
  const approveDisabled =
    busy ||
    approvalJudgesQuery.isPending ||
    Boolean(candidatesError) ||
    selectedJudgeIds.length === 0;
  const returnDisabled = busy || !reason.trim();

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) {
          onClose();
        }
      }}
    >
      <DialogContent className='admin-dialog max-w-lg' data-admin-ui='true'>
        <DialogHeader className='pr-6'>
          <DialogTitle>{isReturn ? 'Trả lại hồ sơ sản phẩm' : 'Duyệt hồ sơ sản phẩm'}</DialogTitle>
          <DialogDescription>
            {isReturn
              ? 'Hồ sơ sẽ chuyển về trạng thái Bị trả lại kèm lý do để người đăng ký chỉnh sửa và nộp lại.'
              : 'Chọn giám khảo chấm điểm cho hồ sơ. Hệ thống mặc định điền sẵn các giám khảo thuộc cơ quan chủ trì quản lý của loại sản phẩm này.'}
          </DialogDescription>
        </DialogHeader>
        <div className='border-border bg-secondary/70 rounded-md border px-3.5 py-2.5 text-sm'>
          <div className='text-fg font-semibold'>{productName}</div>
          <div className='text-muted mt-0.5 text-xs'>
            Mã hồ sơ: {displayProductCode(product)}
            {registrantName ? ` · ${registrantName}` : ''}
          </div>
        </div>
        <form
          className='flex min-w-0 flex-col gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            if (isReturn) {
              if (!returnDisabled) onConfirm();
              return;
            }
            if (!approveDisabled) onConfirm(selectedJudgeIds);
          }}
        >
          {isApprove && (
            <FormField
              label='Giám khảo chấm điểm'
              htmlFor={judgesFieldId}
              required
              hint={
                approvalJudgesQuery.isPending
                  ? 'Đang tải danh sách giám khảo…'
                  : recommendedCount > 0
                    ? `Đã điền sẵn ${recommendedCount} giám khảo theo cơ quan chủ trì. Bạn có thể thêm hoặc bỏ bớt trước khi xác nhận.`
                    : 'Chưa có giám khảo mặc định theo cơ quan chủ trì. Vui lòng chọn ít nhất một giám khảo để duyệt hồ sơ.'
              }
              error={judgesError}
            >
              <MultiCombobox
                id={judgesFieldId}
                aria-required={true}
                aria-invalid={Boolean(judgesError) || undefined}
                aria-describedby={judgesDescribedBy}
                disabled={busy || approvalJudgesQuery.isPending || Boolean(candidatesError)}
                options={judgeOptions}
                value={selectedJudgeIds}
                onChange={setEditedJudgeIds}
                placeholder='Chọn giám khảo chấm điểm…'
                searchPlaceholder='Tìm tên hoặc đơn vị giám khảo…'
              />
              {candidatesError ? (
                <AlertError title='Không thể tải danh sách giám khảo' errors={[candidatesError]} />
              ) : null}
            </FormField>
          )}
          <FormField
            label={isReturn ? 'Lý do trả lại hồ sơ' : 'Ghi chú (tùy chọn)'}
            htmlFor={reasonFieldId}
            required={isReturn}
          >
            {isReturn ? (
              <Textarea
                id={reasonFieldId}
                rows={4}
                className='min-h-24 resize-y'
                value={reason}
                maxLength={255}
                disabled={busy}
                aria-required={true}
                aria-invalid={Boolean(error) || undefined}
                placeholder='Nhập rõ nội dung cần người đăng ký bổ sung hoặc chỉnh sửa…'
                onChange={(event) => onReasonChange(event.target.value)}
                required
              />
            ) : (
              <Input
                id={reasonFieldId}
                value={reason}
                maxLength={255}
                disabled={busy}
                aria-invalid={Boolean(error) || undefined}
                placeholder='Nhập lý do hoặc ghi chú…'
                onChange={(event) => onReasonChange(event.target.value)}
              />
            )}
          </FormField>
          {error ? <AlertError title='Không thể thực hiện thao tác' errors={[error]} /> : null}
          <DialogFooter className='pt-2'>
            <Button type='button' variant='outline' disabled={busy} onClick={onClose}>
              Hủy
            </Button>
            {isReturn ? (
              <Button type='submit' variant='destructive' loading={busy} disabled={returnDisabled}>
                {busy ? 'Đang trả lại…' : 'Xác nhận trả lại hồ sơ'}
              </Button>
            ) : (
              <Button type='submit' variant='primary' loading={busy} disabled={approveDisabled}>
                {busy ? 'Đang duyệt…' : 'Xác nhận duyệt hồ sơ'}
              </Button>
            )}
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
