import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  planStaffRolePermissions,
  STAFF_PERMISSION,
  type CreateStaffRoleInput,
  type StaffPermission,
  type StaffRoleQuery,
  type StaffRoleRecord,
  type UpdateStaffRoleInput,
} from '@ocop/shared';
import { useBlocker } from '@tanstack/react-router';
import { STAFF_PERMISSION_ITEMS, STAFF_PERMISSION_LABELS } from '@/constants/permissions';
import AlertError from '@/components/alert-error';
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
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ALL, DEFAULT_PAGE_SIZE } from '../../constants/consts';
import { usePaginatedList } from '../../hooks/use-paginated-list';
import { errorText, messageOf } from '../../lib/api-error';
import { useAdminRoles } from '../../queries/admin-users';

export interface StaffRolesPanelProps {
  query?: StaffRoleQuery;
  onQueryChange?: (next: StaffRoleQuery) => void;
  onCreate: (input: CreateStaffRoleInput) => Promise<unknown>;
  onUpdate: (id: string, input: UpdateStaffRoleInput) => Promise<unknown>;
  onDelete: (id: string, reason?: string) => Promise<unknown>;
}

interface RoleFormDialogProps {
  open: boolean;
  role: StaffRoleRecord | null;
  defaultOrder: number;
  onOpenChange: (open: boolean) => void;
  onCreate: StaffRolesPanelProps['onCreate'];
  onUpdate: StaffRolesPanelProps['onUpdate'];
  onSaved: (message: string) => void;
}

const ADMIN_LOCKED_PERMISSIONS: ReadonlySet<StaffPermission> = new Set([
  STAFF_PERMISSION.USER_MANAGE,
  STAFF_PERMISSION.ADMIN_VIEW,
]);

function samePermissions(a: readonly StaffPermission[], b: readonly StaffPermission[]): boolean {
  return [...a].sort().join(',') === [...b].sort().join(',');
}

function RoleFormDialog({
  open,
  role,
  defaultOrder,
  onOpenChange,
  onCreate,
  onUpdate,
  onSaved,
}: RoleFormDialogProps) {
  const isEdit = role !== null;
  const isAdminRole = role?.isSystem && role.code === 'ADMIN';
  const initialCode = role?.code ?? '';
  const initialName = role?.name ?? '';
  const initialDescription = role?.description ?? '';
  const initialOrder = String(role?.order ?? defaultOrder);
  const initialIsActive = role?.isActive ?? true;
  const initialPermissions = useMemo<StaffPermission[]>(
    () => (role?.permissions ? [...role.permissions] : []),
    [role],
  );

  const [code, setCode] = useState(initialCode);
  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [order, setOrder] = useState(initialOrder);
  const [isActive, setIsActive] = useState(initialIsActive);
  const [permissions, setPermissions] = useState<StaffPermission[]>(initialPermissions);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const dirty =
    open &&
    (code !== initialCode ||
      name !== initialName ||
      description !== initialDescription ||
      order !== initialOrder ||
      isActive !== initialIsActive ||
      !samePermissions(permissions, initialPermissions) ||
      reason.trim().length > 0);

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
    onOpenChange(false);
  }

  function togglePermission(permission: StaffPermission, checked: boolean) {
    if (isAdminRole && ADMIN_LOCKED_PERMISSIONS.has(permission) && !checked) {
      return;
    }
    setPermissions((current) => {
      const next = checked
        ? [...new Set([...current, permission])]
        : current.filter((item) => item !== permission);
      return STAFF_PERMISSION_ITEMS.map((item) => item.value).filter((value) =>
        next.includes(value),
      );
    });
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const plan = planStaffRolePermissions({
      roleCode: isEdit ? role.code : code,
      isSystem: role?.isSystem,
      permissions,
    });
    if (!plan.ok) {
      setError(plan.message);
      return;
    }
    setBusy(true);
    setError('');
    try {
      if (isEdit) {
        await onUpdate(role.id, {
          name: name.trim(),
          description: description.trim() || null,
          order: Number(order),
          ...(role.isSystem ? {} : { isActive }),
          permissions: plan.permissions,
          reason: reason.trim(),
        });
        onSaved(`Đã cập nhật vai trò ${name.trim()}.`);
      } else {
        await onCreate({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          description: description.trim() || null,
          order: Number(order),
          isActive,
          permissions: plan.permissions,
          reason: reason.trim(),
        });
        onSaved(`Đã tạo vai trò ${name.trim()}.`);
      }
      onOpenChange(false);
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={requestOpenChange}>
      <DialogContent
        className='admin-dialog max-h-[90vh] max-w-2xl overflow-y-auto'
        data-admin-ui='true'
      >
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
        <form className='admin-form account-form' onSubmit={(event) => void submit(event)}>
          {!isEdit && (
            <FormField label='Mã vai trò (ví dụ: CHAIR_DEPUTY)' htmlFor='role-code'>
              <Input
                id='role-code'
                value={code}
                disabled={busy}
                onChange={(event) => setCode(event.target.value)}
                maxLength={50}
                required
              />
            </FormField>
          )}
          <FormField label='Tên vai trò' htmlFor='role-name'>
            <Input
              id='role-name'
              value={name}
              disabled={busy}
              onChange={(event) => setName(event.target.value)}
              maxLength={120}
              required
            />
          </FormField>
          <FormField label='Mô tả (tùy chọn)' htmlFor='role-description'>
            <Input
              id='role-description'
              value={description}
              disabled={busy}
              onChange={(event) => setDescription(event.target.value)}
              maxLength={255}
            />
          </FormField>
          <FormField label='Thứ tự hiển thị' htmlFor='role-order'>
            <Input
              id='role-order'
              type='number'
              value={order}
              disabled={busy}
              onChange={(event) => setOrder(event.target.value)}
              min={0}
              step={1}
              required
            />
          </FormField>
          <div className='inline-flex items-center gap-2'>
            <Checkbox
              id='role-is-active'
              checked={isActive}
              disabled={busy || Boolean(role?.isSystem)}
              onCheckedChange={(checked) => setIsActive(checked === true)}
            />
            <Label htmlFor='role-is-active' className='cursor-pointer'>
              Đang hoạt động
              {role?.isSystem ? ' (vai trò hệ thống không thể tắt)' : ''}
            </Label>
          </div>
          <fieldset className='account-form rounded-md border p-3'>
            <legend className='px-1 text-sm font-semibold'>Bộ quyền chi tiết (8 quyền)</legend>
            <div className='grid gap-2.5'>
              {STAFF_PERMISSION_ITEMS.map((item) => {
                const lockedAdminPerm = isAdminRole && ADMIN_LOCKED_PERMISSIONS.has(item.value);
                return (
                  <div key={item.value} className='flex items-start gap-2.5'>
                    <Checkbox
                      id={`role-perm-${item.value}`}
                      checked={permissions.includes(item.value)}
                      disabled={busy || lockedAdminPerm}
                      onCheckedChange={(checked) => togglePermission(item.value, checked === true)}
                    />
                    <div className='leading-tight'>
                      <Label htmlFor={`role-perm-${item.value}`} className='cursor-pointer'>
                        {item.label}{' '}
                        <span className='text-muted font-mono text-xs'>({item.value})</span>
                        {lockedAdminPerm ? ' · Bắt buộc với Quản trị' : ''}
                      </Label>
                      <p className='text-muted mt-0.5 text-xs'>{item.description}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </fieldset>
          <FormField label={isEdit ? 'Lý do thay đổi' : 'Lý do tạo vai trò'} htmlFor='role-reason'>
            <Input
              id='role-reason'
              value={reason}
              disabled={busy}
              onChange={(event) => setReason(event.target.value)}
              maxLength={255}
              required
            />
          </FormField>
          {error && <AlertError title='Không thể lưu vai trò' errors={[error]} />}
          <div className='admin-actions'>
            <Button type='submit' loading={busy} disabled={busy}>
              {busy ? 'Đang lưu…' : isEdit ? 'Lưu vai trò' : 'Tạo vai trò'}
            </Button>
            <Button
              type='button'
              variant='secondary'
              disabled={busy}
              onClick={() => requestOpenChange(false)}
            >
              Đóng
            </Button>
          </div>
        </form>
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
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function confirmDelete(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!role || busy) return;
    setBusy(true);
    setError('');
    try {
      await onDelete(role.id, reason.trim());
      onDeleted(`Đã xóa vai trò ${role.name}.`);
      onClose();
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={role !== null} onOpenChange={(nextOpen) => !nextOpen && !busy && onClose()}>
      <DialogContent className='admin-dialog' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>Xóa vai trò: {role?.name}</DialogTitle>
          <DialogDescription>
            Thao tác này chỉ thực hiện được khi không còn tài khoản nào đang giữ vai trò{' '}
            {role?.code}.
          </DialogDescription>
        </DialogHeader>
        <form className='admin-form account-form' onSubmit={(event) => void confirmDelete(event)}>
          <FormField label='Lý do xóa vai trò' htmlFor='delete-role-reason'>
            <Input
              id='delete-role-reason'
              value={reason}
              disabled={busy}
              onChange={(event) => setReason(event.target.value)}
              maxLength={255}
              required
            />
          </FormField>
          {error && <AlertError title='Không thể xóa vai trò' errors={[error]} />}
          <div className='admin-actions'>
            <Button type='submit' variant='destructive' loading={busy} disabled={busy}>
              {busy ? 'Đang xóa…' : 'Xác nhận xóa'}
            </Button>
            <Button type='button' variant='secondary' disabled={busy} onClick={onClose}>
              Hủy
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function StaffRolesPanel({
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
    defaultSortBy: 'order',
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
  } = useAdminRoles({
    page: appliedQuery.page ?? 1,
    limit: appliedQuery.limit ?? DEFAULT_PAGE_SIZE,
    q: appliedQuery.q,
    isActive: appliedQuery.isActive,
    sortBy: appliedQuery.sortBy,
    sortDirection: appliedQuery.sortDirection,
  });

  const roles = data?.data ?? [];
  const currentPage = data?.meta?.page ?? requestedPage;
  const loadErrorText = errorText(loadError);

  useEffect(() => {
    if (isPending || !data?.meta) return;
    const maxPage = Math.max(1, data.meta.totalPages);
    if (requestedPage > maxPage) {
      setPage(maxPage);
    }
  }, [data?.meta, isPending, requestedPage, setPage]);

  const columns = useMemo<DataTableColumnDef<StaffRoleRecord>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã vai trò',
        meta: { cellClassName: 'font-mono text-xs' },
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
        accessorKey: 'order',
        header: 'Thứ tự',
        meta: {
          align: 'right',
          cellStyle: { fontVariantNumeric: 'tabular-nums' },
        },
      },
      {
        accessorKey: 'isActive',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <Badge variant={row.original.isActive ? 'default' : 'secondary'}>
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
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => {
                setCreateOpen(false);
                setEditingRole(row.original);
              }}
            >
              Sửa
            </Button>
            {!row.original.isSystem && (
              <Button
                type='button'
                variant='destructive-outline'
                size='sm'
                onClick={() => setDeletingRole(row.original)}
              >
                Xóa
              </Button>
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
          applyQuery({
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
          <Button type='submit'>Áp dụng</Button>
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

      {isFetching && !isPending && (
        <p className='form-note' role='status'>
          Đang cập nhật danh sách vai trò…
        </p>
      )}

      {loadErrorText && (
        <div className='space-y-2'>
          <AlertError title='Không thể tải danh sách vai trò' errors={[loadErrorText]} />
          <Button
            type='button'
            variant='secondary'
            disabled={isPending}
            onClick={() => void refetch()}
          >
            Thử lại
          </Button>
        </div>
      )}

      {isPending && <PageSpin />}

      {!isPending && !loadError && roles.length === 0 && (
        <Card className='admin-table-region empty-card'>
          <h3>Chưa có vai trò phù hợp</h3>
          <p className='text-muted text-sm'>Thử thay đổi bộ lọc hoặc tạo vai trò nội bộ mới.</p>
        </Card>
      )}

      {!isPending && !loadError && roles.length > 0 && (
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
        defaultOrder={roles.length + 1}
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
        role={deletingRole}
        onClose={() => setDeletingRole(null)}
        onDelete={onDelete}
        onDeleted={(msg) => setNotice(msg)}
      />
    </section>
  );
}
