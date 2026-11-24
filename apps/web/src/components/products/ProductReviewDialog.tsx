import { ADMIN_MODAL_ACTION } from '@/constants/consts';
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
  onConfirm: () => void;
}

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
              : 'Sau khi duyệt, hệ thống tự động phân công tất cả giám khảo đang hoạt động thuộc các cơ quan quản lý của phân loại sản phẩm này.'}
          </DialogDescription>
        </DialogHeader>
        <div className='border-border bg-secondary/70 rounded-md border px-3.5 py-2.5 text-sm'>
          <div className='text-fg font-semibold'>{productName}</div>
          <div className='text-muted mt-0.5 text-xs'>
            Mã hồ sơ: {displayProductCode(product)}
            {registrantName ? ` · ${registrantName}` : ''}
          </div>
        </div>
        <div className='flex flex-col gap-4'>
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
              <Button
                type='button'
                variant='destructive'
                loading={busy}
                disabled={busy || !reason.trim()}
                onClick={onConfirm}
              >
                {busy ? 'Đang trả lại…' : 'Xác nhận trả lại hồ sơ'}
              </Button>
            ) : (
              <Button
                type='button'
                variant='primary'
                loading={busy}
                disabled={busy}
                onClick={onConfirm}
              >
                {busy ? 'Đang duyệt…' : 'Xác nhận duyệt hồ sơ'}
              </Button>
            )}
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
