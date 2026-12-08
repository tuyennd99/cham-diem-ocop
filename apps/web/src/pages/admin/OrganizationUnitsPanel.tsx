import { useEffect, useMemo, useState } from 'react';
import type {
  CreateOrganizationUnitInput,
  OrganizationUnitQuery,
  OrganizationUnitRecord,
  UpdateOrganizationUnitInput,
} from '@ocop/shared';
import { useSelector } from '@tanstack/react-form';
import { useBlocker } from '@tanstack/react-router';
import { useRetry } from '@/hooks/use-retry';
import { useSearchAction } from '@/hooks/use-search-action';
import { SearchSubmitButton } from '@/components/search-submit-button';
import { EditIconButton } from '@/components/action-icon-button';
import AlertError from '@/components/alert-error';
import { AppForm, useAppForm } from '@/components/form';
import { FormField } from '@/components/form-field';
import PageSpin from '@/components/page-spin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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
import { ALL, DEFAULT_PAGE_SIZE } from '../../constants/consts';
import {
  useClampPage,
  usePaginatedList,
  type SearchUpdateOptions,
} from '../../hooks/use-paginated-list';
import {
  buildOrganizationUnitPayload,
  organizationUnitDefaultValues,
  validateRequiredText,
} from '../../lib/admin-crud-forms';
import { errorText, messageOf } from '../../lib/api-error';
import { useManagingAgencies } from '../../queries/admin-catalogs';
import { useOrganizationUnits } from '../../queries/admin-users';

export interface OrganizationUnitsPanelProps {
  enabled?: boolean;
  query?: OrganizationUnitQuery;
  onQueryChange?: (
    next: OrganizationUnitQuery,
    options?: SearchUpdateOptions,
  ) => void | Promise<void>;
  onCreate: (input: CreateOrganizationUnitInput) => Promise<unknown>;
  onUpdate: (id: string, input: UpdateOrganizationUnitInput) => Promise<unknown>;
}

interface UnitFormDialogProps {
  open: boolean;
  unit: OrganizationUnitRecord | null;
  onOpenChange: (open: boolean) => void;
  onCreate: OrganizationUnitsPanelProps['onCreate'];
  onUpdate: OrganizationUnitsPanelProps['onUpdate'];
  onSaved: (message: string) => void;
}

function UnitFormDialog({
  open,
  unit,
  onOpenChange,
  onCreate,
  onUpdate,
  onSaved,
}: UnitFormDialogProps) {
  const isEdit = unit !== null;
  const defaultValues = useMemo(() => organizationUnitDefaultValues(unit), [unit]);
  const [error, setError] = useState('');

  const agenciesQuery = useManagingAgencies(open);
  const agencyOptions = useMemo(
    () =>
      (agenciesQuery.data ?? []).map((agency) => ({
        value: agency.id,
        label: `${agency.name} (${agency.code})`,
      })),
    [agenciesQuery.data],
  );

  const form = useAppForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      setError('');
      const built = buildOrganizationUnitPayload(value, unit);
      if (!built.ok) {
        setError(built.message);
        return;
      }
      try {
        if (built.kind === 'update') {
          await onUpdate(built.id, built.payload);
          onSaved(`Đã cập nhật đơn vị ${built.payload.name}.`);
        } else {
          await onCreate(built.payload);
          onSaved(`Đã tạo đơn vị ${built.payload.name}.`);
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
      dirty && !window.confirm('Biểu mẫu đơn vị có thay đổi chưa lưu. Rời trang và bỏ thay đổi?'),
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
      !window.confirm('Biểu mẫu đơn vị có thay đổi chưa lưu. Đóng hộp thoại và bỏ thay đổi?')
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
            {isEdit ? `Cập nhật đơn vị: ${unit.name}` : 'Tạo đơn vị quản lý'}
          </DialogTitle>
          <DialogDescription>
            {isEdit
              ? `Mã đơn vị cố định: ${unit.code}. Thay đổi liên kết cơ quan quản lý của đơn vị chỉ áp dụng tự động cho các hồ sơ được duyệt sau thời điểm thay đổi.`
              : 'Nhập mã, tên đơn vị công tác của cán bộ/giám khảo và liên kết cơ quan chủ trì quản lý (nếu là đơn vị giám khảo).'}
          </DialogDescription>
        </DialogHeader>
        <AppForm
          form={form}
          className='flex min-h-0 flex-1 flex-col overflow-hidden'
          error={error}
          errorTitle='Không thể lưu đơn vị'
          footer={
            <DialogFooter>
              <form.Actions
                submitLabel={isEdit ? 'Lưu đơn vị' : 'Tạo đơn vị'}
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
                  onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập mã đơn vị.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='unit-code'
                    label='Mã đơn vị (bất biến)'
                    maxLength={50}
                    required
                  />
                )}
              </form.AppField>
            )}
            <form.AppField
              name='name'
              validators={{
                onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập tên đơn vị.'),
              }}
            >
              {(field) => (
                <field.Input id='unit-name' label='Tên đơn vị' maxLength={255} required />
              )}
            </form.AppField>

            <form.AppField name='managingAgencyId'>
              {(field) => (
                <field.Combobox
                  id='unit-managing-agency'
                  label='Cơ quan chủ trì (dành cho đơn vị giám khảo)'
                  options={agencyOptions}
                  allowClear
                  clearLabel='Không gắn cơ quan quản lý chuyên ngành'
                  placeholder='Không gắn cơ quan quản lý chuyên ngành'
                  emptyText='Không tìm thấy cơ quan quản lý.'
                />
              )}
            </form.AppField>

            <form.AppField name='description'>
              {(field) => (
                <field.Textarea id='unit-description' label='Mô tả' optional='tùy chọn' rows={2} />
              )}
            </form.AppField>

            <form.AppField name='isActive'>
              {(field) => <field.Checkbox id='organization-units-1' label='Nhận tài khoản mới' />}
            </form.AppField>

            <form.AppField
              name='reason'
              validators={{
                onChange: ({ value }) =>
                  validateRequiredText(
                    value,
                    isEdit ? 'Vui lòng nhập lý do thay đổi.' : 'Vui lòng nhập lý do tạo đơn vị.',
                  ),
              }}
            >
              {(field) => (
                <field.Input
                  id='unit-reason'
                  label={isEdit ? 'Lý do thay đổi' : 'Lý do tạo đơn vị'}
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

export function OrganizationUnitsPanel({
  enabled = true,
  query: controlledQuery,
  onQueryChange,
  onCreate,
  onUpdate,
}: OrganizationUnitsPanelProps) {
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
  } = usePaginatedList<OrganizationUnitQuery>({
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
  const [draftManagingAgencyId, setDraftManagingAgencyId] = useState<string | undefined>(
    appliedQuery.managingAgencyId,
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<OrganizationUnitRecord | null>(null);
  const [notice, setNotice] = useState('');

  useEffect(() => {
    setDraftQ(appliedQuery.q ?? '');
    setDraftIsActive(appliedQuery.isActive);
    setDraftManagingAgencyId(appliedQuery.managingAgencyId);
  }, [appliedQuery.q, appliedQuery.isActive, appliedQuery.managingAgencyId]);

  const agenciesQuery = useManagingAgencies(enabled);
  const agencies = agenciesQuery.data ?? [];

  const {
    data,
    error: loadError,
    isPending,
    isFetching,
    refetch,
  } = useOrganizationUnits(
    {
      page: appliedQuery.page ?? 1,
      limit: appliedQuery.limit ?? DEFAULT_PAGE_SIZE,
      q: appliedQuery.q,
      isActive: appliedQuery.isActive,
      managingAgencyId: appliedQuery.managingAgencyId,
      sortBy: appliedQuery.sortBy,
      sortDirection: appliedQuery.sortDirection,
    },
    enabled,
  );

  const units = data?.data ?? [];
  const currentPage = data?.meta?.page ?? requestedPage;
  const loadErrorText = errorText(loadError);
  const retry = useRetry(loadErrorText, refetch);
  const searchAction = useSearchAction(appliedQuery, isFetching, applyQuery);

  const isClampingPage = useClampPage(requestedPage, data?.meta?.totalPages, isPending, setPage);

  const columns = useMemo<DataTableColumnDef<OrganizationUnitRecord>[]>(
    () => [
      {
        accessorKey: 'code',
        header: 'Mã đơn vị',
        meta: { cellClassName: 'text-xs' },
      },
      {
        accessorKey: 'name',
        header: 'Tên đơn vị',
        meta: { isRowHeader: true },
      },
      {
        id: 'managingAgency',
        accessorFn: (row) => row.managingAgency?.name ?? '',
        header: 'Cơ quan chủ trì',
        cell: ({ row }) => {
          const agency = row.original.managingAgency;
          if (!agency) return <span className='text-muted text-xs'>Đơn vị chung</span>;
          return (
            <Badge variant='outline'>
              {agency.name} ({agency.code})
            </Badge>
          );
        },
      },
      {
        accessorKey: 'description',
        header: 'Mô tả',
        meta: { cellClassName: 'text-sm text-muted' },
        cell: ({ row }) => row.original.description ?? 'Không có mô tả.',
      },
      {
        accessorKey: 'isActive',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <Badge className='text-center' variant={row.original.isActive ? 'default' : 'secondary'}>
            {row.original.isActive ? 'Đang hoạt động' : 'Ngừng nhận tài khoản mới'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => (
          <EditIconButton
            label={`Sửa đơn vị: ${row.original.name}`}
            tooltip='Sửa đơn vị'
            onClick={() => {
              setCreateOpen(false);
              setEditingUnit(row.original);
            }}
          />
        ),
      },
    ],
    [],
  );

  return (
    <section className='admin-page' aria-label='Quản lý đơn vị'>
      <div className='admin-page-heading'>
        <div>
          <h2>Đơn vị công tác</h2>
          <p className='route-intro'>
            {data?.meta?.total ?? units.length} đơn vị công tác dành cho tài khoản nội bộ.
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
              setEditingUnit(null);
              setCreateOpen(true);
            }}
          >
            Tạo đơn vị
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
            managingAgencyId: draftManagingAgencyId,
          });
        }}
      >
        <FormField
          label='Tìm theo mã hoặc tên đơn vị'
          htmlFor='units-filter-q'
          className='admin-filter-field'
          data-filter-width='search'
        >
          <Input
            id='units-filter-q'
            value={draftQ}
            placeholder='Nhập mã hoặc tên đơn vị…'
            onChange={(event) => setDraftQ(event.target.value)}
          />
        </FormField>
        <FormField
          label='Trạng thái'
          htmlFor='units-filter-active'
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
              <ComboboxInput id='units-filter-active' placeholder='Tất cả' />
              <ComboboxTrigger aria-label='Mở danh sách trạng thái đơn vị' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy trạng thái.</ComboboxEmpty>
              <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
              <ComboboxItem value='true'>Đang hoạt động</ComboboxItem>
              <ComboboxItem value='false'>Ngừng nhận tài khoản mới</ComboboxItem>
            </ComboboxContent>
          </Combobox>
        </FormField>
        <FormField
          label='Cơ quan chủ trì'
          htmlFor='units-filter-agency'
          className='admin-filter-field'
          data-filter-width='group'
        >
          <Combobox
            value={draftManagingAgencyId ?? ALL}
            onValueChange={(value) => setDraftManagingAgencyId(value === ALL ? undefined : value)}
          >
            <ComboboxAnchor>
              <ComboboxInput id='units-filter-agency' placeholder='Tất cả' />
              <ComboboxTrigger aria-label='Mở danh sách cơ quan chủ trì' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy cơ quan chủ trì.</ComboboxEmpty>
              <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
              {agencies.map((agency) => (
                <ComboboxItem key={agency.id} value={agency.id}>
                  {agency.name}
                </ComboboxItem>
              ))}
            </ComboboxContent>
          </Combobox>
        </FormField>
        <div className='admin-actions admin-filter-actions items-end'>
            <SearchSubmitButton pending={searchAction.pending} loading={searchAction.loading} />
          {(appliedQuery.q !== undefined ||
            appliedQuery.isActive !== undefined ||
            appliedQuery.managingAgencyId !== undefined) && (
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
          <AlertError title='Không thể tải danh sách đơn vị' errors={[retry.error]} />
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

      {!isPending && !isClampingPage && !loadError && units.length === 0 && (
        <Card className='admin-table-region empty-card'>
          <h3>Chưa có đơn vị phù hợp</h3>
          <p className='text-muted text-sm'>
            Tạo đơn vị hoạt động để gán cho tài khoản cán bộ và giám khảo nội bộ.
          </p>
        </Card>
      )}

      {!isPending && !isClampingPage && !loadError && units.length > 0 && (
        <div
          className='admin-table-region'
          role='region'
          aria-label='Bảng đơn vị công tác'
          tabIndex={0}
        >
          <DataTable
            columns={columns}
            data={units}
            total={data?.meta?.total ?? units.length}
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

      <UnitFormDialog
        key={editingUnit?.id ?? (createOpen ? 'create-unit' : 'closed-unit')}
        open={createOpen || editingUnit !== null}
        unit={editingUnit}
        onOpenChange={(open) => {
          if (open) return;
          setCreateOpen(false);
          setEditingUnit(null);
        }}
        onCreate={onCreate}
        onUpdate={onUpdate}
        onSaved={(msg) => setNotice(msg)}
      />
    </section>
  );
}
