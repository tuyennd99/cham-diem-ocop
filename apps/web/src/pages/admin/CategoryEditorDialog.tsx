import { useMemo, useState } from 'react';
import type {
  AdminCategoryRecord,
  CreateAdminCategoryInput,
  UpdateAdminCategoryInput,
} from '@ocop/shared';
import { useSelector } from '@tanstack/react-form';
import { useBlocker } from '@tanstack/react-router';
import { AppForm, useAppForm } from '@/components/form';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  buildCategoryPayload,
  categoryDefaultValues,
  validateNonNegativeInteger,
  validateRequiredText,
} from '../../lib/admin-crud-forms';
import { messageOf } from '../../lib/api-error';
import { useManagingAgencies } from '../../queries/admin-catalogs';

interface CategoryEditorDialogProps {
  open: boolean;
  category: AdminCategoryRecord | null;
  onOpenChange: (open: boolean) => void;
  onCreate: (input: CreateAdminCategoryInput) => Promise<unknown>;
  onUpdate: (id: string, input: UpdateAdminCategoryInput) => Promise<unknown>;
}

export function CategoryEditorDialog({
  open,
  category,
  onOpenChange,
  onCreate,
  onUpdate,
}: CategoryEditorDialogProps) {
  const isEdit = category !== null;
  const defaultValues = useMemo(() => categoryDefaultValues(category), [category]);
  const [error, setError] = useState('');

  const agenciesQuery = useManagingAgencies(open);
  const agencies = agenciesQuery.data ?? [];
  const agencyOptions = useMemo(
    () =>
      agencies.map((agency) => ({
        value: agency.id,
        label: `${agency.name} (${agency.code})`,
      })),
    [agencies],
  );

  const form = useAppForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      setError('');
      const built = buildCategoryPayload(value, category);
      if (!built.ok) {
        setError(built.message);
        return;
      }
      try {
        if (built.kind === 'update') {
          await onUpdate(built.id, built.payload);
        } else {
          await onCreate(built.payload);
        }
        onOpenChange(false);
      } catch (cause) {
        setError(messageOf(cause));
      }
    },
  });

  const values = useSelector(form.store, (state) => state.values);
  const busy = useSelector(form.store, (state) => state.isSubmitting);
  const dirty =
    open &&
    (values.name !== defaultValues.name ||
      values.groupName !== defaultValues.groupName ||
      values.subGroupName !== defaultValues.subGroupName ||
      values.description !== defaultValues.description ||
      values.order !== defaultValues.order ||
      values.isActive !== defaultValues.isActive ||
      [...values.managingAgencyIds].sort().join(',') !==
        defaultValues.managingAgencyIds.join(',') ||
      values.reason.trim().length > 0);

  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm('Biểu mẫu danh mục có thay đổi chưa lưu. Rời trang và bỏ thay đổi?'),
    enableBeforeUnload: () => dirty,
  });

  function requestOpenChange(nextOpen: boolean) {
    if (nextOpen) {
      onOpenChange(true);
      return;
    }
    if (busy) return;
    if (
      dirty &&
      !window.confirm('Biểu mẫu danh mục có thay đổi chưa lưu. Đóng hộp thoại và bỏ thay đổi?')
    ) {
      return;
    }
    setError('');
    form.reset(defaultValues);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={requestOpenChange}>
      <DialogContent layout='sticky' className='admin-dialog max-w-2xl' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Cập nhật danh mục: ${category.name}` : 'Thêm danh mục sản phẩm'}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Mã danh mục cố định: ${category.id}. Thay đổi liên kết Cơ quan chủ trì chỉ áp dụng tự động cho các hồ sơ được duyệt sau thời điểm thay đổi.`
              : 'Danh mục mới được tạo ở trạng thái ngừng mở đăng ký cho tới khi nạp bộ tiêu chí hợp lệ đủ 100 điểm.'}
          </DialogDescription>
        </DialogHeader>
        <AppForm
          form={form}
          className='flex min-h-0 flex-1 flex-col overflow-hidden'
          error={error}
          errorTitle='Không thể lưu danh mục'
          footer={
            <DialogFooter>
              <form.Actions
                submitLabel={isEdit ? 'Lưu danh mục' : 'Tạo danh mục'}
                busyLabel='Đang lưu…'
                cancelLabel='Đóng'
                onCancel={() => requestOpenChange(false)}
              />
            </DialogFooter>
          }
        >
          <DialogBody className='admin-form account-form'>
            <div className='grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_8rem]'>
              <form.AppField
                name='name'
                validators={{
                  onChange: ({ value }) =>
                    validateRequiredText(value, 'Vui lòng nhập tên danh mục sản phẩm.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='category-name'
                    label='Tên danh mục sản phẩm'
                    maxLength={255}
                    required
                  />
                )}
              </form.AppField>

              <form.AppField
                name='order'
                validators={{
                  onChange: ({ value }) => validateNonNegativeInteger(value),
                }}
              >
                {(field) => (
                  <field.Input
                    id='category-order'
                    type='number'
                    label='Thứ tự hiển thị'
                    min={0}
                    step={1}
                    required
                  />
                )}
              </form.AppField>
            </div>

            <div className='grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'>
              <form.AppField name='groupName'>
                {(field) => (
                  <field.Input
                    id='category-group-name'
                    label='Nhóm sản phẩm (cấp 1)'
                    placeholder='Ví dụ: SẢN PHẨM THỰC PHẨM'
                    maxLength={255}
                    optional='tùy chọn'
                  />
                )}
              </form.AppField>

              <form.AppField name='subGroupName'>
                {(field) => (
                  <field.Input
                    id='category-subgroup-name'
                    label='Phân nhóm sản phẩm (cấp 2)'
                    placeholder='Ví dụ: Thực phẩm tươi sống'
                    maxLength={255}
                    optional='tùy chọn'
                  />
                )}
              </form.AppField>
            </div>

            <form.AppField name='description'>
              {(field) => (
                <field.Textarea
                  id='category-description'
                  label='Mô tả'
                  optional='tùy chọn'
                  rows={2}
                />
              )}
            </form.AppField>

            <form.AppField name='managingAgencyIds'>
              {(field) => (
                <field.MultiCombobox
                  id='category-managing-agencies'
                  label='Cơ quan chủ trì (Phụ lục I Quyết định 26/2026/QĐ-TTg)'
                  hint='Một phân loại có thể thuộc một hoặc nhiều cơ quan quản lý. Khi duyệt hồ sơ, hệ thống tự động giao cho tất cả giám khảo thuộc các cơ quan này.'
                  options={agencyOptions}
                  placeholder='Chọn cơ quan chủ trì quản lý…'
                  searchPlaceholder='Tìm cơ quan chủ trì…'
                />
              )}
            </form.AppField>

            {isEdit && (
              <form.AppField name='isActive'>
                {(field) => (
                  <field.Checkbox
                    id='category-editor-1'
                    label='Mở cho đăng ký mới (yêu cầu bộ tiêu chí riêng đang hoạt động và tổng điểm tối đa = 100)'
                  />
                )}
              </form.AppField>
            )}

            <form.AppField
              name='reason'
              validators={{
                onChange: ({ value }) =>
                  validateRequiredText(value, 'Vui lòng nhập lý do thao tác.'),
              }}
            >
              {(field) => (
                <field.Input id='category-reason' label='Lý do thao tác' maxLength={255} required />
              )}
            </form.AppField>
          </DialogBody>
        </AppForm>
      </DialogContent>
    </Dialog>
  );
}
