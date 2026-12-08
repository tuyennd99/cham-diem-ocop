import type { AddProductJudgeAssignmentResponse } from '@/api/admin-products';
import { ADMIN_MODAL_ACTION, EVALUATION_STATUS } from '@/constants/consts';
import { displayProductCode } from '@/lib/print-format';
import AlertError from '@/components/alert-error';
import { FormField } from '@/components/form-field';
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

export type AdminDetailModalAction =
  | typeof ADMIN_MODAL_ACTION.SUBMIT
  | typeof ADMIN_MODAL_ACTION.DELETE
  | typeof ADMIN_MODAL_ACTION.PUBLISH
  | typeof ADMIN_MODAL_ACTION.REOPEN;

export interface AdminDetailModalConfig {
  title: string;
  description: string;
  reasonLabel: string;
  requireReason: boolean;
  variant?: 'primary' | 'destructive';
  confirmLabel: string;
  pendingLabel: string;
  successText?: string;
  returnToList?: boolean;
}

export const ADMIN_DETAIL_MODAL_CONFIG: Record<AdminDetailModalAction, AdminDetailModalConfig> = {
  [ADMIN_MODAL_ACTION.SUBMIT]: {
    title: 'Nộp hồ sơ thay người đăng ký',
    description: 'Sau khi nộp, hồ sơ được chốt thông tin đăng ký để chuyển sang bước xét duyệt.',
    reasonLabel: 'Lý do thao tác',
    requireReason: true,
    confirmLabel: 'Nộp hồ sơ thay người đăng ký',
    pendingLabel: 'Đang nộp…',
    successText: 'Đã nộp hồ sơ thay người đăng ký.',
  },
  [ADMIN_MODAL_ACTION.DELETE]: {
    title: 'Xóa bản nháp hồ sơ',
    description: 'Bản nháp sẽ bị xóa khỏi danh sách hồ sơ. Thao tác này yêu cầu ghi nhận lý do.',
    reasonLabel: 'Lý do thao tác',
    requireReason: true,
    variant: 'destructive',
    confirmLabel: 'Xác nhận xóa bản nháp',
    pendingLabel: 'Đang xóa…',
    returnToList: true,
  },
  [ADMIN_MODAL_ACTION.PUBLISH]: {
    title: 'Công bố kết quả chấm điểm',
    description:
      'Sau khi công bố, người đăng ký và trang tra cứu công khai sẽ xem được điểm tổng hợp và mức sao của hồ sơ.',
    reasonLabel: 'Ghi chú (tùy chọn)',
    requireReason: false,
    variant: 'primary',
    confirmLabel: 'Xác nhận công bố kết quả',
    pendingLabel: 'Đang công bố…',
    successText: 'Đã công bố kết quả chấm điểm cho người đăng ký.',
  },
  [ADMIN_MODAL_ACTION.REOPEN]: {
    title: 'Mở lại hồ sơ đã hoàn tất',
    description:
      'Hồ sơ sẽ chuyển từ Hoàn tất về Đang chấm để Chủ trì / Quản trị có thể bổ sung giám khảo hoặc chờ phiếu chấm mới.',
    reasonLabel: 'Lý do mở lại hồ sơ',
    requireReason: true,
    confirmLabel: 'Xác nhận mở lại hồ sơ',
    pendingLabel: 'Đang mở lại…',
  },
};

export function AdminProductActionDialog({
  open,
  action,
  product,
  registrantName,
  reason,
  error,
  busy,
  submitBlocked,
  savedSubmitIssues,
  onReasonChange,
  onClose,
  onConfirm,
}: {
  open: boolean;
  action: AdminDetailModalAction;
  product: { id: string; name: string; code?: string | null; codeNumber?: number | null };
  registrantName?: string | null;
  reason: string;
  error: string;
  busy: boolean;
  submitBlocked: boolean;
  savedSubmitIssues: string[];
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const modalConfig = ADMIN_DETAIL_MODAL_CONFIG[action];
  const confirmDisabled = busy || (modalConfig.requireReason && !reason.trim()) || submitBlocked;

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className='admin-dialog max-w-lg' data-admin-ui='true'>
        <DialogHeader className='pr-6'>
          <DialogTitle>{modalConfig.title}</DialogTitle>
          <DialogDescription>{modalConfig.description}</DialogDescription>
        </DialogHeader>
        <div className='border-border bg-secondary/70 rounded-md border px-3.5 py-2.5 text-sm'>
          <div className='text-fg font-semibold'>{product.name}</div>
          <div className='text-muted mt-0.5 text-xs'>
            Mã hồ sơ: {displayProductCode(product)}
            {registrantName ? ` · ${registrantName}` : ''}
          </div>
        </div>
        <form
          className='flex min-w-0 flex-col gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            if (!confirmDisabled) onConfirm();
          }}
        >
          <FormField
            label={modalConfig.reasonLabel}
            htmlFor='admin-product-action-reason'
            required={modalConfig.requireReason}
          >
            <Input
              id='admin-product-action-reason'
              value={reason}
              maxLength={255}
              disabled={busy}
              required={modalConfig.requireReason}
              aria-required={modalConfig.requireReason || undefined}
              aria-invalid={Boolean(error) || undefined}
              placeholder='Nhập lý do hoặc ghi chú…'
              onChange={(event) => onReasonChange(event.target.value)}
            />
          </FormField>
          {submitBlocked || error ? (
            <AlertError
              title='Không thể thực hiện thao tác'
              errors={submitBlocked ? savedSubmitIssues : [error]}
            />
          ) : null}
          <DialogFooter className='pt-2'>
            <Button type='button' variant='outline' disabled={busy} onClick={onClose}>
              Hủy
            </Button>
            <Button
              type='submit'
              variant={modalConfig.variant}
              loading={busy}
              disabled={confirmDisabled}
            >
              {busy ? modalConfig.pendingLabel : modalConfig.confirmLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function RestoreJudgeEvaluationDialog({
  prompt,
  busy,
  onClose,
  onConfirm,
}: {
  prompt: {
    judgeId: string;
    reason?: string;
    previousEvaluation: AddProductJudgeAssignmentResponse['previousEvaluation'];
  } | null;
  busy: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <Dialog
      open={prompt !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) onClose();
      }}
    >
      <DialogContent className='admin-dialog' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>Xác nhận khôi phục phiếu chấm cũ của giám khảo</DialogTitle>
          <DialogDescription>
            Giám khảo này từng chấm hồ sơ trước khi bị gỡ. Nếu giao lại cho cùng giám khảo, hệ thống
            sẽ khôi phục toàn bộ điểm, ghi chú và trạng thái nộp cũ của phiếu chấm đó.
          </DialogDescription>
        </DialogHeader>
        {prompt && (
          <div className='admin-form min-w-0 space-y-3 text-sm'>
            <dl className='detail-facts'>
              <div>
                <dt>Trạng thái phiếu trước khi gỡ</dt>
                <dd>
                  {prompt.previousEvaluation.previousStatus === EVALUATION_STATUS.SUBMITTED
                    ? 'Đã nộp phiếu chấm'
                    : 'Đang chấm nháp'}
                </dd>
              </div>
              <div>
                <dt>Tổng điểm đã chấm</dt>
                <dd>
                  {prompt.previousEvaluation.total !== null
                    ? `${prompt.previousEvaluation.total} điểm`
                    : `${prompt.previousEvaluation.scoreCount} tiêu chí thành phần đã lưu`}
                </dd>
              </div>
            </dl>
            <div className='admin-actions'>
              <Button
                type='button'
                variant='primary'
                loading={busy}
                disabled={busy}
                onClick={onConfirm}
              >
                Xác nhận giao lại &amp; khôi phục phiếu cũ
              </Button>
              <Button type='button' variant='secondary' disabled={busy} onClick={onClose}>
                Hủy
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

export function RemoveAttachmentDialog({
  attachment,
  productName,
  reason,
  error,
  busy,
  onReasonChange,
  onClose,
  onConfirm,
}: {
  attachment: { id: string; fileName: string } | null;
  productName: string;
  reason: string;
  error: string;
  busy: boolean;
  onReasonChange: (value: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const confirmDisabled = busy || !reason.trim() || !attachment;

  return (
    <Dialog
      open={attachment !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onClose();
      }}
    >
      <DialogContent className='admin-dialog' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>
            Xóa tệp đính kèm: {attachment?.fileName ?? ''} ({productName})
          </DialogTitle>
          <DialogDescription>Nhập lý do xóa tệp khỏi bản nháp hồ sơ sản phẩm.</DialogDescription>
        </DialogHeader>
        <form
          className='admin-form flex min-w-0 flex-col gap-4'
          onSubmit={(event) => {
            event.preventDefault();
            if (!confirmDisabled) onConfirm();
          }}
        >
          <FormField label='Lý do xóa tệp' htmlFor='admin-attachment-remove-reason' required>
            <Input
              id='admin-attachment-remove-reason'
              value={reason}
              maxLength={255}
              disabled={busy}
              aria-required={true}
              aria-invalid={Boolean(error) || undefined}
              onChange={(event) => onReasonChange(event.target.value)}
              required
            />
          </FormField>
          {error && <AlertError title='Không thể xóa tệp' errors={[error]} />}
          <div className='admin-actions'>
            <Button type='submit' variant='destructive' loading={busy} disabled={confirmDisabled}>
              {busy ? 'Đang xóa tệp…' : 'Xác nhận xóa tệp'}
            </Button>
            <Button type='button' variant='secondary' disabled={busy} onClick={onClose}>
              Đóng
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
