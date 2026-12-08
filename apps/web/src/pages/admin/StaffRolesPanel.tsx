import { useEffect, useMemo, useState } from 'react';
import {
  STAFF_PERMISSION,
  type CreateStaffRoleInput,
  type StaffPermission,
  type StaffRoleQuery,
  type StaffRoleRecord,
  type UpdateStaffRoleInput,
} from '@ocop/shared';
import { useSelector } from '@tanstack/react-form';
import { useBlocker } from '@tanstack/react-router';
import { STAFF_PERMISSION_ITEMS, STAFF_PERMISSION_LABELS } from '@/constants/permissions';
import { useRetry } from '@/hooks/use-retry';
import { useSearchAction } from '@/hooks/use-search-action';
import { SearchSubmitButton } from '@/components/search-submit-button';
import { DeleteIconButton, EditIconButton } from '@/components/action-icon-button';
import AlertError from '@/components/alert-error';
import { AppForm, useAppForm } from '@/components/form';
import { FormField } from '@/components/form-field';
import PageSpin from '@/components/page-spin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Combobox,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
} from '@/components/ui/combobox';
import { DataTable, type DataTableColumnDef } from '@/components/ui/data-table';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ALL, DEFAULT_PAGE_SIZE } from '../../constants/consts';
import {
  useClampPage,
  usePaginatedList,
  type SearchUpdateOptions,
} from '../../hooks/use-paginated-list';
import {
  buildStaffRolePayload,
  staffRoleDefaultValues,
  validateRequiredText,
} from '../../lib/admin-crud-forms';
import { errorText, messageOf } from '../../lib/api-error';
import { getPageAfterItemRemoval } from '../../lib/data-table-utils';
import { useAdminRoles } from '../../queries/admin-users';

export interface StaffRolesPanelProps {
  enabled?: boolean;
  query?: StaffRoleQuery;
  onQueryChange?: (next: StaffRoleQuery, options?: SearchUpdateOptions) => void | Promise<void>;
  onCreate: (input: CreateStaffRoleInput) => Promise<unknown>;
  onUpdate: (id: string, input: UpdateStaffRoleInput) => Promise<unknown>;
  onDelete: (
    id: string,
    reason?: string,
    options?: { skipActiveRefetch?: boolean },
  ) => Promise<unknown>;
}

interface RoleFormDialogProps {
  open: boolean;
  role: StaffRoleRecord | null;
  onOpenChange: (open: boolean) => void;
  onCreate: StaffRolesPanelProps['onCreate'];
  onUpdate: StaffRolesPanelProps['onUpdate'];
  onSaved: (message: string) => void;
}

const ADMIN_LOCKED_PERMISSIONS: ReadonlySet<StaffPermission> = new Set([
  STAFF_PERMISSION.USER_MANAGE,
  STAFF_PERMISSION.ADMIN_VIEW,
]);

function RoleFormDialog({
  open,
  role,
  onOpenChange,
  onCreate,
  onUpdate,
  onSaved,
}: RoleFormDialogProps) {
  const isEdit = role !== null;
  const isAdminRole = Boolean(role?.isSystem && role.code === 'ADMIN');
  const defaultValues = useMemo(() => staffRoleDefaultValues(role), [role]);
  const [error, setError] = useState('');

  const form = useAppForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      setError('');
      const built = buildStaffRolePayload(value, role);
      if (!built.ok) {
        setError(built.message);
        return;
      }
      try {
        if (built.kind === 'update') {
          await onUpdate(built.id, built.payload);
          onSaved(`Đã cập nhật vai trò ${built.payload.name}.`);
        } else {
          await onCreate(built.payload);
          onSaved(`Đã tạo vai trò ${built.payload.name}.`);
        }
        onOpenChange(false);
      } catch (cause) {
        setError(messageOf(cause));
      }
    },
  });

  const isDefaultValue = useSelector(form.store, (state) => state.isDefaultValue);
  const busy = useSelector(form.store, (state) => state.isSubmitting);
  const dirty = open && !isDefaultValue;

  useBlocker({
    shouldBlockFn: () =>
      dirty && !window.confirm('Biểu mẫu vai trò có thay đổi chưa lưu. Rời trang và bỏ thay đổi?'),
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
      !window.confirm('Biểu mẫu vai trò có thay đổi chưa lưu. Đóng hộp thoại và bỏ thay đổi?')
    ) {
      return;
    }
    setError('');
    form.reset(defaultValues);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={requestOpenChange}>
      <DialogContent layout='sticky' className='admin-dialog max-w-3xl' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>
            {isEdit ? `Cập nhật vai trò: ${role.name}` : 'Tạo vai trò nội bộ'}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Mã vai trò: ${role.code}${role.isSystem ? ' (vai trò hệ thống mặc định)' : ''}. Thay đổi quyền sẽ tự động làm mới phiên của các tài khoản đang giữ vai trò này.`
              : 'Khai báo mã vai trò, tên hiển thị và các quyền nghiệp vụ được phép cho nhân sự nội bộ.'}
          </DialogDescription>
        </DialogHeader>
        <AppForm
          form={form}
          className='flex min-h-0 flex-1 flex-col overflow-hidden'
          error={error}
          errorTitle='Không thể lưu vai trò'
          footer={
            <DialogFooter>
              <form.Actions
                submitLabel={isEdit ? 'Lưu vai trò' : 'Tạo vai trò'}
                busyLabel='Đang lưu…'
                cancelLabel='Đóng'
                onCancel={() => requestOpenChange(false)}
              />
            </DialogFooter>
          }
        >
          <DialogBody className='admin-form account-form'>
            {!isEdit && (
              <form.AppField
                name='code'
                validators={{
                  onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập mã vai trò.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='role-code'
                    label='Mã vai trò (ví dụ: CHAIR_DEPUTY)'
                    maxLength={50}
                    required
                  />
                )}
              </form.AppField>
            )}

            <form.AppField
              name='name'
              validators={{
                onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập tên vai trò.'),
              }}
            >
              {(field) => (
                <field.Input id='role-name' label='Tên vai trò' maxLength={120} required />
              )}
            </form.AppField>

            <form.AppField name='description'>
              {(field) => (
                <field.Textarea
                  id='role-description'
                  label='Mô tả'
                  optional='tùy chọn'
                  rows={2}
                  maxLength={255}
                />
              )}
            </form.AppField>

            <form.AppField name='isActive'>
              {(field) => (
                <field.Checkbox
                  id='role-is-active'
                  label={
                    role?.isSystem
                      ? 'Đang hoạt động (vai trò hệ thống không thể tắt)'
                      : 'Đang hoạt động'
                  }
                  disabled={Boolean(role?.isSystem)}
                />
              )}
            </form.AppField>

            <form.Field
              name='permissions'
              validators={{
                onChange: ({ value }) =>
                  value.length === 0 ? 'Chọn ít nhất một quyền cho vai trò.' : undefined,
              }}
            >
              {(field) => (
                <fieldset className='account-form rounded-md border p-3'>
                  <legend className='px-1 text-sm font-semibold'>
                    Bộ quyền chi tiết (8 quyền)
                  </legend>
                  <div className='grid grid-cols-1 gap-3 sm:grid-cols-2'>
                    {STAFF_PERMISSION_ITEMS.map((item) => {
                      const lockedAdminPerm =
                        isAdminRole && ADMIN_LOCKED_PERMISSIONS.has(item.value);
                      return (
                        <div key={item.value} className='flex items-start gap-2.5'>
                          <Checkbox
                            id={`role-perm-${item.value}`}
                            checked={field.state.value.includes(item.value)}
                            disabled={busy || lockedAdminPerm}
                            onCheckedChange={(checked) => {
                              if (lockedAdminPerm && checked !== true) return;
                              const nextSet =
                                checked === true
                                  ? [...new Set([...field.state.value, item.value])]
                                  : field.state.value.filter((entry) => entry !== item.value);
                              const ordered = STAFF_PERMISSION_ITEMS.map(
                                (entry) => entry.value,
                              ).filter((value) => nextSet.includes(value));
                              field.handleChange(ordered);
                            }}
                          />
                          <div className='min-w-0 leading-tight'>
                            <Label htmlFor={`role-perm-${item.value}`} className='cursor-pointer'>
                              {item.label}{' '}
                              <span className='text-muted text-xs'>({item.value})</span>
                              {lockedAdminPerm ? ' · Bắt buộc với Quản trị' : ''}
                            </Label>
                            <p className='text-muted mt-0.5 text-xs'>{item.description}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  {field.state.meta.errors[0] && (
                    <p role='alert' className='field-error mt-2 text-xs font-medium'>
                      {String(field.state.meta.errors[0])}
                    </p>
                  )}
                </fieldset>
              )}
            </form.Field>

            <form.AppField
              name='reason'
              validators={{
                onChange: ({ value }) =>
                  validateRequiredText(
                    value,
                    isEdit ? 'Vui lòng nhập lý do thay đổi.' : 'Vui lòng nhập lý do tạo vai trò.',
                  ),
              }}
            >
              {(field) => (
                <field.Input
                  id='role-reason'
                  label={isEdit ? 'Lý do thay đổi' : 'Lý do tạo vai trò'}
                  maxLength={255}
                  required
                />
              )}
            </form.AppField>
          </DialogBody>
        </AppForm>
      </DialogContent>
    </Dialog>
  );
}

interface DeleteRoleDialogProps {
  role: StaffRoleRecord | null;
  onClose: () => void;
  onDelete: StaffRolesPanelProps['onDelete'];
  onDeleted: (message: string) => void;
}

function DeleteRoleDialog({ role, onClose, onDelete, onDeleted }: DeleteRoleDialogProps) {
  const [error, setError] = useState('');

  const form = useAppForm({
    defaultValues: { reason: '' },
    onSubmit: async ({ value }) => {
      if (!role) return;
      const reason = value.reason.trim();
      if (!reason) {
        setError('Vui lòng nhập lý do xóa vai trò.');
        return;
      }
      setError('');
      try {
        await onDelete(role.id, reason);
        onDeleted(`Đã xóa vai trò ${role.name}.`);
        onClose();
      } catch (cause) {
        setError(messageOf(cause));
      }
    },
  });

  const busy = useSelector(form.store, (state) => state.isSubmitting);

  return (
    <Dialog
      open={role !== null}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !busy) {
          setError('');
          form.reset({ reason: '' });
          onClose();
        }
      }}
    >
      <DialogContent className='admin-dialog' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>Xóa vai trò: {role?.name}</DialogTitle>
          <DialogDescription>
            Thao tác này chỉ thực hiện được khi không còn tài khoản nào đang giữ vai trò{' '}
            {role?.code}.
          </DialogDescription>
        </DialogHeader>
        <AppForm
          form={form}
          className='admin-form account-form'
          error={error}
          errorTitle='Không thể xóa vai trò'
        >
          <form.AppField
            name='reason'
            validators={{
              onChange: ({ value }) =>
                validateRequiredText(value, 'Vui lòng nhập lý do xóa vai trò.'),
            }}
          >
            {(field) => (
              <field.Input
                id='delete-role-reason'
                label='Lý do xóa vai trò'
                maxLength={255}
                required
              />
            )}
          </form.AppField>
          <div className='admin-actions justify-end'>
            <Button
              type='button'
              variant='secondary'
              disabled={busy}
              onClick={() => {
                setError('');
                form.reset({ reason: '' });
                onClose();
              }}
            >
              Hủy
            </Button>
            <form.SubmitButton variant='destructive' busyLabel='Đang xóa…'>
              Xác nhận xóa
            </form.SubmitButton>
          </div>
        </AppForm>
      </DialogContent>
    </Dialog>
  );
}

export function StaffRolesPanel({
  enabled = true,
  query: controlledQuery,
  onQueryChange,
  onCreate,
  onUpdate,
  onDelete,
}: StaffRolesPanelProps) {
  const {
    appliedSearch: appliedQuery,
    applySearch: applyQuery,
    page: requestedPage,
    paginationScope,
    pageSize: currentLimit,
    setPage,
    setPageSize,
    sorting,
    setSorting,
  } = usePaginatedList<StaffRoleQuery>({
    search: controlledQuery,
    onSearchChange: onQueryChange,
    defaultSearch: {
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
    },
    defaultSortBy: 'name',
    defaultSortDirection: 'asc',
  });

  const [draftQ, setDraftQ] = useState(appliedQuery.q ?? '');
  const [draftIsActive, setDraftIsActive] = useState<boolean | undefined>(appliedQuery.isActive);
  const [createOpen, setCreateOpen] = useState(false);
  const [editingRole, setEditingRole] = useState<StaffRoleRecord | null>(null);
  const [deletingRole, setDeletingRole] = useState<StaffRoleRecord | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setDraftQ(appliedQuery.q ?? '');
    setDraftIsActive(appliedQuery.isActive);
  }, [appliedQuery.q, appliedQuery.isActive]);

  const {
    data,
    error: loadError,
    isPending,
    isFetching,
    refetch,
  } = useAdminRoles(
    {
      page: appliedQuery.page ?? 1,
      limit: appliedQuery.limit ?? DEFAULT_PAGE_SIZE,
      q: appliedQuery.q,
      isActive: appliedQuery.isActive,
      sortBy: appliedQuery.sortBy,
      sortDirection: appliedQuery.sortDirection,
    },
    enabled,
  );

  const roles = data?.data ?? [];
  const currentPage = data?.meta?.page ?? requestedPage;
  const loadErrorText = errorText(loadError);
  const retry = useRetry(loadErrorText, refetch);
  const searchAction = useSearchAction(appliedQuery, isFetching, applyQuery);

  const isClampingPage = useClampPage(requestedPage, data?.meta?.totalPages, isPending, setPage);

  const columns = useMemo<DataTableColumnDef<StaffRoleRecord>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã vai trò',
        meta: { cellClassName: 'text-xs' },
        cell: ({ row }) => (
          <div className='flex flex-wrap items-center gap-1.5'>
            <span>{row.original.code}</span>
            {row.original.isSystem && <Badge variant='outline'>Hệ thống</Badge>}
          </div>
        ),
      },
      {
        accessorKey: 'name',
        header: 'Tên vai trò',
        meta: { isRowHeader: true },
        cell: ({ row }) => (
          <div>
            <div className='text-fg font-semibold'>{row.original.name}</div>
            {row.original.description && (
              <div className='text-muted text-xs'>{row.original.description}</div>
            )}
          </div>
        ),
      },
      {
        id: 'permissions',
        header: 'Quyền đi kèm',
        enableSorting: false,
        cell: ({ row }) => (
          <div className='flex flex-wrap gap-1'>
            {row.original.permissions.map((perm) => (
              <Badge key={perm} variant='secondary'>
                {STAFF_PERMISSION_LABELS[perm] ?? perm}
              </Badge>
            ))}
          </div>
        ),
      },
      {
        accessorKey: 'userCount',
        header: 'Nhân sự',
        meta: {
          align: 'right',
          cellStyle: { fontVariantNumeric: 'tabular-nums' },
        },
      },
      {
        accessorKey: 'isActive',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <Badge className='text-center' variant={row.original.isActive ? 'default' : 'secondary'}>
            {row.original.isActive ? 'Đang hoạt động' : 'Tạm khóa'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => (
          <div className='admin-actions justify-center'>
            <EditIconButton
              label={`Sửa vai trò: ${row.original.name}`}
              tooltip='Sửa vai trò'
              onClick={() => {
                setCreateOpen(false);
                setEditingRole(row.original);
              }}
            />
            {!row.original.isSystem && (
              <DeleteIconButton
                label={`Xóa vai trò: ${row.original.name}`}
                tooltip='Xóa vai trò'
                variant='destructive-outline'
                onClick={() => setDeletingRole(row.original)}
              />
            )}
          </div>
        ),
      },
    ],
    [],
  );

  return (
    <section className='admin-page' aria-label='Quản lý vai trò nội bộ'>
      <div className='admin-page-heading'>
        <div>
          <h2>Vai trò nội bộ</h2>
          <p className='route-intro'>
            {data?.meta?.total ?? roles.length} vai trò định nghĩa quyền làm việc cho tài khoản nội
            bộ.
          </p>
        </div>
        <div className='admin-actions'>
          <Button
            type='button'
            variant='secondary'
            loading={isFetching}
            disabled={isPending}
            onClick={() => void refetch()}
          >
            Tải lại
          </Button>
          <Button
            type='button'
            onClick={() => {
              setEditingRole(null);
              setCreateOpen(true);
            }}
          >
            Tạo vai trò
          </Button>
        </div>
      </div>

      {notice && (
        <p className='form-message' role='status'>
          {notice}
        </p>
      )}

      <form
        className='admin-filters'
        onSubmit={(event) => {
          event.preventDefault();
          searchAction.submit({
            ...appliedQuery,
            page: 1,
            q: draftQ.trim() || undefined,
            isActive: draftIsActive,
          });
        }}
      >
        <FormField
          label='Tìm theo mã hoặc tên vai trò'
          htmlFor='roles-filter-q'
          className='admin-filter-field'
          data-filter-width='search'
        >
          <Input
            id='roles-filter-q'
            value={draftQ}
            placeholder='Nhập mã hoặc tên vai trò…'
            onChange={(event) => setDraftQ(event.target.value)}
          />
        </FormField>
        <FormField
          label='Trạng thái'
          htmlFor='roles-filter-active'
          className='admin-filter-field'
          data-filter-width='status'
        >
          <Combobox
            value={draftIsActive === undefined ? ALL : String(draftIsActive)}
            onValueChange={(value) =>
              setDraftIsActive(value === ALL ? undefined : value === 'true')
            }
          >
            <ComboboxAnchor>
              <ComboboxInput id='roles-filter-active' placeholder='Tất cả' />
              <ComboboxTrigger aria-label='Mở danh sách trạng thái vai trò' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy trạng thái.</ComboboxEmpty>
              <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
              <ComboboxItem value='true'>Đang hoạt động</ComboboxItem>
              <ComboboxItem value='false'>Tạm khóa</ComboboxItem>
            </ComboboxContent>
          </Combobox>
        </FormField>
        <div className='admin-actions admin-filter-actions items-end'>
            <SearchSubmitButton pending={searchAction.pending} loading={searchAction.loading} />
          {(appliedQuery.q !== undefined || appliedQuery.isActive !== undefined) && (
            <Button
              type='button'
              variant='secondary'
              onClick={() =>
                applyQuery({ page: 1, limit: appliedQuery.limit ?? DEFAULT_PAGE_SIZE })
              }
            >
              Xóa bộ lọc
            </Button>
          )}
        </div>
      </form>

      {retry.error && (
        <div className='space-y-2'>
          <AlertError title='Không thể tải danh sách vai trò' errors={[retry.error]} />
          <Button
            type='button'
            variant='secondary'
            loading={retry.retrying}
            onClick={() => void retry.retry()}
          >
            Thử lại
          </Button>
        </div>
      )}

      {(isPending || isClampingPage) && <PageSpin />}

      {!isPending && !isClampingPage && !loadError && roles.length === 0 && (
        <Card className='admin-table-region empty-card'>
          <h3>Chưa có vai trò phù hợp</h3>
          <p className='text-muted text-sm'>Thử thay đổi bộ lọc hoặc tạo vai trò nội bộ mới.</p>
        </Card>
      )}

      {!isPending && !isClampingPage && !loadError && roles.length > 0 && (
        <div
          className='admin-table-region'
          role='region'
          aria-label='Bảng danh sách vai trò'
          tabIndex={0}
        >
          <DataTable
            columns={columns}
            data={roles}
            total={data?.meta?.total ?? roles.length}
            page={currentPage}
            pageSize={currentLimit}
            fetching={isFetching}
            requestedPage={requestedPage}
            paginationScope={paginationScope}
            enableSorting
            sorting={sorting}
            onSortingChange={setSorting}
            getRowId={(row) => row.id}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </div>
      )}

      <RoleFormDialog
        key={editingRole?.id ?? (createOpen ? 'create-role' : 'closed-role')}
        open={createOpen || editingRole !== null}
        role={editingRole}
        onOpenChange={(open) => {
          if (open) return;
          setCreateOpen(false);
          setEditingRole(null);
        }}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onSaved={(msg) => setNotice(msg)}
      />

      <DeleteRoleDialog
        key={deletingRole?.id ?? 'closed-delete-role'}
        role={deletingRole}
        onClose={() => setDeletingRole(null)}
        onDelete={async (id, reason) => {
          const nextPageAfterDelete = getPageAfterItemRemoval(
            currentPage,
            roles.length,
            data?.meta?.totalPages,
          );
          await onDelete(id, reason, {
            skipActiveRefetch: nextPageAfterDelete !== null,
          });
          if (nextPageAfterDelete !== null) {
            setPage(nextPageAfterDelete, { replace: true });
          }
        }}
        onDeleted={(msg) => setNotice(msg)}
      />
    </section>
  );
}
