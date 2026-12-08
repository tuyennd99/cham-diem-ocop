import { useEffect, useMemo, useState } from 'react';
import { PageContainer, PageHeader, PageSection } from '@/layouts/PageLayout';
import { toast } from 'sonner';
import { useRetry } from '@/hooks/use-retry';
import { DeleteIconButton, EditIconButton } from '@/components/action-icon-button';
import AlertError from '@/components/alert-error';
import { ConfirmDialog } from '@/components/confirm-dialog';
import PageSpin from '@/components/page-spin';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { DataTable, type DataTableColumnDef } from '@/components/ui/data-table';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { AppForm, useAppForm } from '../../components/form';
import { DEFAULT_PAGE_SIZE } from '../../constants/consts';
import {
  useClampPage,
  usePaginatedList,
  type SearchUpdateOptions,
} from '../../hooks/use-paginated-list';
import {
  parseMyRegistrationUnitsSearch,
  type MyRegistrationUnitsSearch,
} from '../../lib/admin-search';
import {
  ADMINISTRATIVE_PROVINCES,
  normalizeProvinceName,
  normalizeWardName,
  useAdministrativeWards,
} from '../../lib/administrative-divisions';
import { messageOf } from '../../lib/api-error';
import { getPageAfterItemRemoval } from '../../lib/data-table-utils';
import {
  EMPTY_REGISTRATION_UNIT_FORM,
  registrationUnitToFormValues,
  resolveWardLocalityCode,
  toRegistrationUnitWriteInput,
  validateRegistrationUnitInput,
  type RegistrationUnitFormValues,
} from '../../lib/registration-units';
import {
  useMyRegistrationUnitMutations,
  useMyRegistrationUnitsPage,
} from '../../queries/registrant';
import type { RegistrationUnitRecord } from '../../types/registrant';

const PROVINCE_OPTIONS = ADMINISTRATIVE_PROVINCES.map((province) => ({
  value: province.name_with_type,
  label: province.name_with_type,
}));

interface MySettingsPageProps {
  search?: MyRegistrationUnitsSearch;
  onSearchChange?: (
    next: MyRegistrationUnitsSearch,
    options?: SearchUpdateOptions,
  ) => void | Promise<void>;
}

const DEFAULT_SETTINGS_SEARCH: MyRegistrationUnitsSearch = {
  page: 1,
  limit: DEFAULT_PAGE_SIZE,
};

export function MySettingsPage({
  search: controlledSearch,
  onSearchChange,
}: MySettingsPageProps = {}) {
  const {
    page: requestedPage,
    paginationScope,
    pageSize,
    setPage,
    setPageSize,
  } = usePaginatedList<MyRegistrationUnitsSearch>({
    search: controlledSearch,
    onSearchChange,
    parseSearch: parseMyRegistrationUnitsSearch,
    defaultSearch: DEFAULT_SETTINGS_SEARCH,
    defaultPageSize: DEFAULT_PAGE_SIZE,
  });

  const unitsQuery = useMyRegistrationUnitsPage({ page: requestedPage, limit: pageSize });
  const {
    error: unitsError,
    retrying,
    retry,
  } = useRetry(unitsQuery.error ? messageOf(unitsQuery.error) : '', unitsQuery.refetch);
  const unitMutations = useMyRegistrationUnitMutations();
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<RegistrationUnitRecord | null>(null);
  const [modalSession, setModalSession] = useState(0);
  const [actionError, setActionError] = useState('');
  const [deletingUnit, setDeletingUnit] = useState<RegistrationUnitRecord | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  function openCreate() {
    setEditing(null);
    setActionError('');
    setModalSession((prev) => prev + 1);
    setModalOpen(true);
  }

  function openEdit(unit: RegistrationUnitRecord) {
    setEditing(unit);
    setActionError('');
    setModalSession((prev) => prev + 1);
    setModalOpen(true);
  }

  async function confirmDelete() {
    if (!deletingUnit || deletingId) return;
    setActionError('');
    setDeletingId(deletingUnit.id);
    const nextPageAfterDelete = getPageAfterItemRemoval(
      currentPage,
      units.length,
      unitsMeta?.totalPages,
    );
    try {
      await unitMutations.remove(deletingUnit.id, {
        skipActiveRefetch: nextPageAfterDelete !== null,
      });
      setDeletingUnit(null);
      if (nextPageAfterDelete !== null) {
        setPage(nextPageAfterDelete, { replace: true });
      }
    } catch (err) {
      setActionError(messageOf(err));
    } finally {
      setDeletingId(null);
    }
  }

  const columns = useMemo<DataTableColumnDef<RegistrationUnitRecord>[]>(
    () => [
      {
        id: 'entityName',
        accessorKey: 'entityName',
        header: 'Chủ thể đăng ký',
        cell: ({ row }) => {
          const unit = row.original;
          return (
            <div>
              <strong className='text-foreground'>{unit.entityName}</strong>
              {unit.phone && (
                <p className='text-muted-foreground mt-0.5 text-xs'>ĐT: {unit.phone}</p>
              )}
            </div>
          );
        },
      },
      {
        id: 'representative',
        accessorKey: 'representativeName',
        header: 'Người đại diện',
        cell: ({ row }) => {
          const unit = row.original;
          return (
            <div>
              <div>{unit.representativeName}</div>
              <p className='text-muted-foreground text-xs'>{unit.representativeTitle}</p>
            </div>
          );
        },
      },
      {
        id: 'locality',
        accessorKey: 'localityName',
        header: 'Địa phương',
        cell: ({ row }) => {
          const unit = row.original;
          return (
            <div>
              <div>{unit.localityName}</div>
              <p className='text-muted-foreground text-xs'>{unit.provinceName}</p>
            </div>
          );
        },
      },
      {
        id: 'contactAddress',
        accessorKey: 'contactAddress',
        header: 'Địa chỉ liên hệ',
        cell: ({ row }) => (
          <span className='line-clamp-2 max-w-xs text-sm'>{row.original.contactAddress}</span>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => {
          const unit = row.original;
          const isDeleting = deletingId === unit.id;
          return (
            <div className='admin-table-actions admin-table-actions--icons'>
              <EditIconButton
                tooltip='Sửa'
                label={`Sửa đơn vị ${unit.entityName}`}
                disabled={Boolean(deletingId)}
                onClick={() => openEdit(unit)}
              />
              <DeleteIconButton
                tooltip='Xóa'
                label={`Xóa đơn vị ${unit.entityName}`}
                disabled={Boolean(deletingId)}
                loading={isDeleting}
                onClick={() => {
                  setActionError('');
                  setDeletingUnit(unit);
                }}
              />
            </div>
          );
        },
      },
    ],
    [deletingId],
  );

  const units = unitsQuery.data?.data ?? [];
  const unitsMeta = unitsQuery.data?.meta;
  const totalCount = unitsMeta?.total ?? units.length;
  const currentPage = unitsMeta?.page ?? requestedPage;

  useClampPage(requestedPage, unitsMeta?.totalPages, unitsQuery.isPending, setPage);

  return (
    <PageContainer>
      <PageHeader
        eyebrow='Người đăng ký'
        title='Cấu hình chung'
        description='Quản lý danh sách đơn vị đăng ký thường dùng để chọn nhanh khi lập hồ sơ sản phẩm OCOP.'
        actions={
          <Button type='button' onClick={openCreate}>
            Thêm đơn vị đăng ký
          </Button>
        }
      />

      {actionError && deletingUnit === null && (
        <AlertError title='Không thể thực hiện thao tác' errors={[actionError]} />
      )}

      {unitsError && (
        <div className='space-y-3'>
          <AlertError title='Không thể tải danh sách đơn vị đăng ký' errors={[unitsError]} />
          <div>
            <Button
              type='button'
              variant='outline'
              size='sm'
              loading={retrying}
              onClick={() => void retry()}
            >
              Thử tải lại
            </Button>
          </div>
        </div>
      )}

      {unitsQuery.isLoading && !retrying && <PageSpin />}

      {!unitsQuery.isLoading && !unitsError && (
        <PageSection aria-label='Danh sách đơn vị đăng ký' className='space-y-4'>
          <div>
            <h2 className='text-base font-semibold'>Danh sách đơn vị đăng ký</h2>
            <p className='text-muted-foreground text-sm'>
              Mỗi tài khoản quản lý riêng danh sách đơn vị của mình. Việc sửa hoặc xóa đơn vị đã lưu
              không làm thay đổi các hồ sơ sản phẩm đã tạo.
            </p>
          </div>
          {units.length === 0 && totalCount === 0 ? (
            <Card>
              <CardHeader>
                <CardTitle>Chưa có đơn vị đăng ký nào</CardTitle>
                <CardDescription>
                  Thêm trước thông tin đơn vị đăng ký thường dùng để chọn nhanh khi tạo hồ sơ sản
                  phẩm mới.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button type='button' onClick={openCreate}>
                  Thêm đơn vị đăng ký đầu tiên
                </Button>
              </CardContent>
            </Card>
          ) : (
            <DataTable
              columns={columns}
              data={units}
              total={totalCount}
              page={currentPage}
              pageSize={pageSize}
              fetching={unitsQuery.isFetching}
              requestedPage={requestedPage}
              paginationScope={paginationScope}
              getRowId={(unit) => unit.id}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
            />
          )}
        </PageSection>
      )}

      <RegistrationUnitFormDialog
        key={modalSession}
        open={modalOpen}
        editing={editing}
        onOpenChange={setModalOpen}
        onCreateUnit={unitMutations.create}
        onUpdateUnit={unitMutations.update}
        onSaved={() => {
          setModalOpen(false);
          setEditing(null);
        }}
      />

      <ConfirmDialog
        open={deletingUnit !== null}
        onOpenChange={(open) => {
          if (!open && !deletingId) {
            setDeletingUnit(null);
            setActionError('');
          }
        }}
        title={`Xóa đơn vị đăng ký: ${deletingUnit?.entityName ?? ''}`}
        description='Các hồ sơ sản phẩm đã tạo sẽ không bị ảnh hưởng.'
        confirmLabel='Xóa đơn vị'
        destructive
        pending={Boolean(deletingId)}
        error={actionError}
        onConfirm={() => void confirmDelete()}
      />
    </PageContainer>
  );
}

/**
 * Tách state form theo từng phiên mở dialog bằng `key` để tránh `useAppForm`
 * ghi đè lại `defaultValues` rỗng sau `form.reset(unit)` (#34).
 */
function RegistrationUnitFormDialog({
  open,
  editing,
  onOpenChange,
  onCreateUnit,
  onUpdateUnit,
  onSaved,
}: {
  open: boolean;
  editing: RegistrationUnitRecord | null;
  onOpenChange: (open: boolean) => void;
  onCreateUnit: ReturnType<typeof useMyRegistrationUnitMutations>['create'];
  onUpdateUnit: ReturnType<typeof useMyRegistrationUnitMutations>['update'];
  onSaved: () => void;
}) {
  const initialValues = useMemo(() => {
    if (!editing) return EMPTY_REGISTRATION_UNIT_FORM;
    const rawValues = registrationUnitToFormValues(editing);
    return {
      ...rawValues,
      provinceName: normalizeProvinceName(rawValues.provinceName),
    };
  }, [editing]);
  const [selectedProvince, setSelectedProvince] = useState(() => initialValues.provinceName);
  const [modalError, setModalError] = useState('');
  const [saving, setSaving] = useState(false);

  const { wards, isLoading: wardsLoading } = useAdministrativeWards(selectedProvince);
  const wardOptions = useMemo(
    () =>
      wards.map((ward) => ({
        value: ward.name_with_type,
        label: ward.name_with_type,
      })),
    [wards],
  );

  const form = useAppForm({
    defaultValues: initialValues,
    onSubmit: async ({ value }) => {
      setSaving(true);
      setModalError('');
      try {
        const normalizedProvince = normalizeProvinceName(value.provinceName);
        const normalizedWard =
          wards.length > 0
            ? normalizeWardName(value.localityName, wards)
            : value.localityName.trim();
        const isSameEditingUnit =
          editing !== null &&
          normalizeProvinceName(editing.provinceName) === normalizedProvince &&
          (editing.localityName.trim() === value.localityName.trim() ||
            normalizeWardName(editing.localityName, wards) === normalizedWard);
        const computedCode = resolveWardLocalityCode(
          normalizedWard,
          wards,
          isSameEditingUnit ? (editing.localityCode ?? '') : value.localityCode,
        );
        const payload = toRegistrationUnitWriteInput({
          ...value,
          provinceName: normalizedProvince,
          localityName: normalizedWard,
          localityCode: computedCode,
        });
        if (editing) {
          await onUpdateUnit({ id: editing.id, payload });
          toast.success('Đã cập nhật đơn vị đăng ký.');
        } else {
          await onCreateUnit(payload);
          toast.success('Đã thêm đơn vị đăng ký.');
        }
        onSaved();
      } catch (err) {
        setModalError(messageOf(err));
      } finally {
        setSaving(false);
      }
    },
  });

  useEffect(() => {
    if (!editing || wards.length === 0) return;
    const currentWard = form.state.values.localityName;
    if (!currentWard) return;
    const normalizedWard = normalizeWardName(currentWard, wards);
    if (normalizedWard && normalizedWard !== currentWard) {
      form.setFieldValue('localityName', normalizedWard);
      const nextCode = resolveWardLocalityCode(
        normalizedWard,
        wards,
        form.state.values.localityCode,
      );
      if (nextCode && nextCode !== form.state.values.localityCode) {
        form.setFieldValue('localityCode', nextCode);
      }
    }
  }, [editing, form, wards]);

  function validateField<K extends keyof RegistrationUnitFormValues>(
    field: K,
    value: RegistrationUnitFormValues[K],
  ) {
    const errors = validateRegistrationUnitInput({
      ...form.state.values,
      [field]: value,
    });
    return errors[field];
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && saving) return;
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent className='admin-dialog max-w-2xl' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>{editing ? 'Cập nhật đơn vị đăng ký' : 'Thêm đơn vị đăng ký'}</DialogTitle>
          <DialogDescription>
            Nhập thông tin chủ thể, người đại diện và địa phương của đơn vị đăng ký.
          </DialogDescription>
        </DialogHeader>

        {modalError && <AlertError title='Không thể lưu đơn vị đăng ký' errors={[modalError]} />}

        <AppForm form={form} className='form-stack grid gap-4'>
          <form.AppField
            name='entityName'
            validators={{
              onChange: ({ value }) => validateField('entityName', value),
            }}
          >
            {(field) => (
              <field.Input
                label='Chủ thể đăng ký'
                required
                maxLength={255}
                placeholder='HTX Nông nghiệp...'
              />
            )}
          </form.AppField>

          <div className='grid gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-0'>
            <form.AppField
              name='representativeName'
              validators={{
                onChange: ({ value }) => validateField('representativeName', value),
              }}
            >
              {(field) => (
                <field.Input
                  label='Người đại diện'
                  required
                  maxLength={255}
                  placeholder='Họ và tên người đại diện'
                />
              )}
            </form.AppField>

            <form.AppField
              name='representativeTitle'
              validators={{
                onChange: ({ value }) => validateField('representativeTitle', value),
              }}
            >
              {(field) => (
                <field.Input
                  label='Chức vụ người đại diện'
                  required
                  maxLength={255}
                  placeholder='Giám đốc, Chủ hộ...'
                />
              )}
            </form.AppField>
          </div>

          <form.AppField
            name='phone'
            validators={{
              onChange: ({ value }) => validateField('phone', value),
            }}
          >
            {(field) => (
              <field.Input label='Điện thoại' maxLength={30} placeholder='Số điện thoại' />
            )}
          </form.AppField>

          <div className='grid gap-x-4 gap-y-4 sm:grid-cols-2 sm:gap-y-0'>
            <form.AppField
              name='provinceName'
              validators={{
                onChange: ({ value }) => validateField('provinceName', value),
              }}
            >
              {(field) => (
                <field.Combobox
                  label='Tỉnh/Thành phố'
                  required
                  preserveUnknownValue
                  options={PROVINCE_OPTIONS}
                  placeholder='Chọn tỉnh/thành phố'
                  emptyText='Không tìm thấy tỉnh/thành phố.'
                  onValueChange={(nextProvince) => {
                    setSelectedProvince(nextProvince);
                    form.setFieldValue('localityName', '');
                    form.setFieldValue('localityCode', '');
                  }}
                />
              )}
            </form.AppField>

            <form.AppField
              name='localityName'
              validators={{
                onChange: ({ value }) => validateField('localityName', value),
              }}
            >
              {(field) => (
                <field.Combobox
                  label='Xã/Phường'
                  required
                  preserveUnknownValue
                  disabled={!selectedProvince}
                  options={wardOptions}
                  placeholder={
                    wardsLoading
                      ? 'Đang tải danh sách Xã/Phường...'
                      : selectedProvince
                        ? 'Chọn Xã/Phường'
                        : 'Chọn tỉnh/thành phố trước'
                  }
                  emptyText={
                    wardsLoading ? 'Đang tải danh sách Xã/Phường...' : 'Không tìm thấy Xã/Phường.'
                  }
                  onValueChange={(nextWardName) => {
                    const nextCode = resolveWardLocalityCode(nextWardName, wards);
                    form.setFieldValue('localityCode', nextCode);
                  }}
                />
              )}
            </form.AppField>
          </div>

          <form.AppField
            name='contactAddress'
            validators={{
              onChange: ({ value }) => validateField('contactAddress', value),
            }}
          >
            {(field) => (
              <field.Input
                label='Địa chỉ liên hệ'
                required
                maxLength={1000}
                placeholder='Số nhà, thôn/xóm, xã/phường, tỉnh/thành phố'
              />
            )}
          </form.AppField>

          <DialogFooter>
            <Button
              type='button'
              variant='outline'
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Hủy
            </Button>
            <form.SubmitButton loading={saving}>
              {editing ? 'Lưu thay đổi' : 'Thêm đơn vị'}
            </form.SubmitButton>
          </DialogFooter>
        </AppForm>
      </DialogContent>
    </Dialog>
  );
}
