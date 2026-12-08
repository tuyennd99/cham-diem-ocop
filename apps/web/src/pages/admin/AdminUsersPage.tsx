import { useEffect, useMemo, useState } from 'react';
import {
  accessOf,
  enumValues,
  STAFF_PERMISSION,
  type AdminUserRecord,
  type OrganizationUnitQuery,
  type StaffPermission,
  type StaffRoleQuery,
} from '@ocop/shared';
import { useNavigate } from '@tanstack/react-router';
import { Filter, KeyRound, RotateCcw } from 'lucide-react';
import { STAFF_PERMISSION_LABELS } from '@/constants/permissions';
import { useRetry } from '@/hooks/use-retry';
import { useSearchAction } from '@/hooks/use-search-action';
import { SearchSubmitButton } from '@/components/search-submit-button';
import { ActionIconButton, EditIconButton } from '@/components/action-icon-button';
import AlertError from '@/components/alert-error';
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
import { Input } from '@/components/ui/input';
import { ADMIN_USERS_TAB, ALL, DEFAULT_PAGE_SIZE, USER_KIND } from '../../constants/consts';
import {
  useClampPage,
  usePaginatedList,
  type SearchUpdateOptions,
} from '../../hooks/use-paginated-list';
import {
  parseAdminUsersSearch,
  toAdminRolesApiQuery,
  toAdminUnitsApiQuery,
  toAdminUsersApiQuery,
  type AdminUsersSearch,
  type AdminUsersTab,
} from '../../lib/admin-search';
import { errorText } from '../../lib/api-error';
import {
  useAdminRoles,
  useAdminUserMutations,
  useAdminUsers,
  useOrganizationUnits,
} from '../../queries/admin-users';
import { OrganizationUnitsPanel } from './OrganizationUnitsPanel';
import { StaffRolesPanel } from './StaffRolesPanel';
import { UserEditorDialog, UserPasswordResetDialog } from './UserEditorDialog';

const permissions: readonly StaffPermission[] = enumValues(STAFF_PERMISSION);

interface AdminUsersPageProps {
  search?: AdminUsersSearch;
  onSearchChange?: (next: AdminUsersSearch, options?: SearchUpdateOptions) => void | Promise<void>;
  page?: AdminUsersTab;
}

export function AdminUsersPage({
  search: controlledSearch,
  onSearchChange,
  page = ADMIN_USERS_TAB.USERS,
}: AdminUsersPageProps) {
  const navigate = useNavigate();
  const {
    appliedSearch,
    applySearch,
    page: requestedPage,
    paginationScope,
    pageSize,
    setPage,
    setPageSize,
    sorting,
    setSorting,
  } = usePaginatedList<AdminUsersSearch>({
    search: controlledSearch,
    onSearchChange,
    parseSearch: parseAdminUsersSearch,
    defaultSearch: {
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
    },
  });
  const selectedTab = page;

  const [draftFilters, setDraftFilters] = useState<AdminUsersSearch>(appliedSearch);
  const [showAdvanced, setShowAdvanced] = useState(
    Boolean(
      appliedSearch.permission ||
      appliedSearch.roleId ||
      appliedSearch.organizationUnitId ||
      appliedSearch.verified !== undefined,
    ),
  );
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUserRecord | null>(null);
  const [passwordResetUser, setPasswordResetUser] = useState<AdminUserRecord | null>(null);

  useEffect(() => {
    setDraftFilters(appliedSearch);
  }, [appliedSearch]);

  const usersApiQuery = toAdminUsersApiQuery(appliedSearch);
  const unitsApiQuery = toAdminUnitsApiQuery(appliedSearch);
  const rolesApiQuery = toAdminRolesApiQuery(appliedSearch);

  const isUsersTab = selectedTab === ADMIN_USERS_TAB.USERS;
  const mutations = useAdminUserMutations();
  const usersQuery = useAdminUsers(usersApiQuery, isUsersTab);
  const unitsQuery = useOrganizationUnits({ page: 1, limit: 100 }, isUsersTab);
  const rolesQuery = useAdminRoles({ page: 1, limit: 100 }, isUsersTab);

  const users = usersQuery.data?.data ?? [];
  const usersMeta = usersQuery.data?.meta;
  const units = unitsQuery.data?.data ?? [];
  const roles = rolesQuery.data?.data ?? [];
  const userError = errorText(usersQuery.error);
  const userRetry = useRetry(userError, usersQuery.refetch);
  const searchAction = useSearchAction(appliedSearch, usersQuery.isFetching, applySearch, parseAdminUsersSearch);
  const unitError = errorText(unitsQuery.error);

  const isClampingUsersPage = useClampPage(
    requestedPage,
    isUsersTab ? usersMeta?.totalPages : undefined,
    usersQuery.isPending,
    setPage,
  );

  const userColumns = useMemo<DataTableColumnDef<AdminUserRecord>[]>(
    () => [
      {
        accessorKey: 'fullName',
        header: 'Người dùng',
        meta: { isRowHeader: true, cellClassName: 'font-normal' },
        cell: ({ row }) => {
          const user = row.original;
          return (
            <>
              <div className='text-fg font-semibold'>{user.fullName}</div>
              <div className='text-muted text-xs'>
                {user.email}
                {user.phone ? ` · ${user.phone}` : ''}
              </div>
            </>
          );
        },
      },
      {
        id: 'access',
        header: 'Vai trò / Quyền',
        enableSorting: false,
        cell: ({ row }) => {
          const user = row.original;
          if (user.kind === USER_KIND.REGISTRANT) {
            return (
              <div className='flex flex-wrap gap-1'>
                <Badge variant='secondary'>Người đăng ký</Badge>
              </div>
            );
          }
          const effectivePerms = accessOf(user).permissions;
          const badges: Array<{ key: string; label: string; variant: 'secondary' | 'outline' }> = [
            ...user.roles.map((role) => ({
              key: `role:${role.id}`,
              label: role.isActive ? role.name : `${role.name} (tạm khóa)`,
              variant: 'secondary' as const,
            })),
            ...effectivePerms.map((permission) => ({
              key: `perm:${permission}`,
              label: STAFF_PERMISSION_LABELS[permission] ?? permission,
              variant: 'outline' as const,
            })),
          ];
          if (badges.length > 0) {
            return (
              <div className='flex flex-wrap gap-1'>
                {badges.map((b) => (
                  <Badge key={b.key} variant={b.variant}>
                    {b.label}
                  </Badge>
                ))}
              </div>
            );
          }
          return <span className='text-muted text-xs'>Chưa cấp vai trò</span>;
        },
      },
      {
        id: 'unit',
        accessorFn: (row) => row.organizationUnit?.name ?? '',
        header: 'Đơn vị',
        cell: ({ row }) => {
          const user = row.original;
          return user.organizationUnitId === null
            ? 'Chưa gán đơn vị'
            : (user.organizationUnit?.name ?? 'Đơn vị hiện tại');
        },
      },
      {
        accessorKey: 'verified',
        header: 'Xác thực',
        cell: ({ row }) => (row.original.verified ? 'Đã xác thực' : 'Chưa xác thực'),
      },
      {
        accessorKey: 'isActive',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <Badge className='text-center' variant={row.original.isActive ? 'default' : 'secondary'}>
            {row.original.isActive ? 'Đang hoạt động' : 'Đã khóa'}
          </Badge>
        ),
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => (
          <div className='admin-table-actions justify-center'>
            <EditIconButton
              label={`Sửa người dùng: ${row.original.fullName}`}
              tooltip='Sửa người dùng'
              onClick={() => {
                setCreateOpen(false);
                setSelectedUser(row.original);
              }}
            />
            <ActionIconButton
              icon={<KeyRound className='size-4' aria-hidden='true' />}
              label={`Đặt lại mật khẩu: ${row.original.fullName}`}
              tooltip='Đặt lại mật khẩu'
              onClick={() => setPasswordResetUser(row.original)}
            />
          </div>
        ),
      },
    ],
    [],
  );

  function handleUnitsQueryChange(
    nextUnitsQuery: OrganizationUnitQuery,
    options?: SearchUpdateOptions,
  ) {
    return applySearch(
      {
        page: nextUnitsQuery.page ?? 1,
        limit: nextUnitsQuery.limit ?? DEFAULT_PAGE_SIZE,
        q: nextUnitsQuery.q,
        isActive: nextUnitsQuery.isActive,
        managingAgencyId: nextUnitsQuery.managingAgencyId,
        sortBy: nextUnitsQuery.sortBy,
        sortDirection: nextUnitsQuery.sortDirection,
      },
      options,
    );
  }

  function handleRolesQueryChange(nextRolesQuery: StaffRoleQuery, options?: SearchUpdateOptions) {
    return applySearch(
      {
        page: nextRolesQuery.page ?? 1,
        limit: nextRolesQuery.limit ?? DEFAULT_PAGE_SIZE,
        q: nextRolesQuery.q,
        isActive: nextRolesQuery.isActive,
        sortBy: nextRolesQuery.sortBy,
        sortDirection: nextRolesQuery.sortDirection,
      },
      options,
    );
  }

  const activeFiltersCount = [
    appliedSearch.q,
    appliedSearch.kind,
    appliedSearch.isActive,
    appliedSearch.permission,
    appliedSearch.roleId,
    appliedSearch.organizationUnitId,
    appliedSearch.verified,
  ].filter((val) => val !== undefined).length;

  const missingSelectedUnit =
    Boolean(draftFilters.organizationUnitId) &&
    !units.some((unit) => unit.id === draftFilters.organizationUnitId);

  return (
    <section className='admin-page'>
      {!isUsersTab && (
        <h1 className='sr-only'>{selectedTab === ADMIN_USERS_TAB.ROLES ? 'Vai trò' : 'Đơn vị'}</h1>
      )}
      {isUsersTab && (
        <div className='admin-page-heading'>
          <div>
            <h1>Người dùng</h1>
            <p className='route-intro'>Quản lý tài khoản nội bộ và tài khoản người đăng ký.</p>
          </div>
          <div className='admin-actions'>
            <Button
              type='button'
              onClick={() => {
                setSelectedUser(null);
                setCreateOpen(true);
              }}
            >
              Tạo tài khoản nội bộ
            </Button>
          </div>
        </div>
      )}

      {isUsersTab && (
        <div className='admin-page'>
          <form
            className='admin-form filter-card admin-filter-panel'
            onSubmit={(event) => {
              event.preventDefault();
              searchAction.submit({
                ...draftFilters,
                page: 1,
              });
            }}
          >
            <div className='admin-filters'>
              <FormField
                label='Tìm họ tên, email hoặc số điện thoại'
                htmlFor='admin-users-q'
                className='admin-filter-field'
                data-filter-width='search'
              >
                <Input
                  id='admin-users-q'
                  value={draftFilters.q ?? ''}
                  placeholder='Nhập tên, email hoặc điện thoại…'
                  onChange={(event) =>
                    setDraftFilters((old) => ({
                      ...old,
                      q: event.target.value || undefined,
                    }))
                  }
                />
              </FormField>

              <FormField
                label='Loại tài khoản'
                htmlFor='admin-users-kind'
                className='admin-filter-field'
                data-filter-width='status'
              >
                <Combobox
                  value={draftFilters.kind ?? ALL}
                  onValueChange={(value) =>
                    setDraftFilters((old) => ({
                      ...old,
                      kind:
                        value === ALL
                          ? undefined
                          : (value as typeof USER_KIND.STAFF | typeof USER_KIND.REGISTRANT),
                    }))
                  }
                >
                  <ComboboxAnchor>
                    <ComboboxInput id='admin-users-kind' placeholder='Tất cả loại tài khoản' />
                    <ComboboxTrigger aria-label='Mở danh sách loại tài khoản' />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy loại tài khoản.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Tất cả loại tài khoản</ComboboxItem>
                    <ComboboxItem value={USER_KIND.STAFF}>Nội bộ (cán bộ / giám khảo)</ComboboxItem>
                    <ComboboxItem value={USER_KIND.REGISTRANT}>Người đăng ký</ComboboxItem>
                  </ComboboxContent>
                </Combobox>
              </FormField>

              <FormField
                label='Trạng thái hoạt động'
                htmlFor='admin-users-status'
                className='admin-filter-field'
                data-filter-width='status'
              >
                <Combobox
                  value={draftFilters.isActive === undefined ? ALL : String(draftFilters.isActive)}
                  onValueChange={(value) =>
                    setDraftFilters((old) => ({
                      ...old,
                      isActive: value === ALL ? undefined : value === 'true',
                    }))
                  }
                >
                  <ComboboxAnchor>
                    <ComboboxInput id='admin-users-status' placeholder='Tất cả trạng thái' />
                    <ComboboxTrigger aria-label='Mở danh sách trạng thái hoạt động' />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy trạng thái.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Tất cả trạng thái</ComboboxItem>
                    <ComboboxItem value='true'>Đang hoạt động</ComboboxItem>
                    <ComboboxItem value='false'>Đã khóa</ComboboxItem>
                  </ComboboxContent>
                </Combobox>
              </FormField>

              <div className='admin-actions admin-filter-actions'>
            <SearchSubmitButton pending={searchAction.pending} loading={searchAction.loading} />
                <Button
                  type='button'
                  variant='secondary'
                  aria-expanded={showAdvanced}
                  aria-controls='admin-users-advanced'
                  onClick={() => setShowAdvanced((open) => !open)}
                >
                  <Filter className='size-4' aria-hidden='true' />
                  <span>Bộ lọc khác</span>
                  {activeFiltersCount > 0 && (
                    <span className='admin-filter-count'>{activeFiltersCount}</span>
                  )}
                </Button>
                {activeFiltersCount > 0 && (
                  <Button
                    type='button'
                    variant='secondary'
                    onClick={() =>
                      applySearch({
                        page: 1,
                        limit: appliedSearch.limit ?? DEFAULT_PAGE_SIZE,
                      })
                    }
                  >
                    <RotateCcw className='size-4' aria-hidden='true' />
                    <span>Xóa bộ lọc</span>
                  </Button>
                )}
                <Button
                  type='button'
                  variant='secondary'
                  loading={usersQuery.isFetching}
                  disabled={usersQuery.isFetching}
                  onClick={() => void usersQuery.refetch()}
                >
                  Tải lại
                </Button>
              </div>
            </div>

            <div id='admin-users-advanced' hidden={!showAdvanced} className='advanced-filter-grid'>
              <FormField label='Vai trò nội bộ' htmlFor='admin-users-role'>
                <Combobox
                  value={draftFilters.roleId ?? ALL}
                  onValueChange={(value) =>
                    setDraftFilters((old) => ({
                      ...old,
                      roleId: value === ALL ? undefined : value,
                    }))
                  }
                >
                  <ComboboxAnchor>
                    <ComboboxInput id='admin-users-role' placeholder='Tất cả vai trò' />
                    <ComboboxTrigger aria-label='Mở danh sách vai trò nội bộ' />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy vai trò phù hợp.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Tất cả vai trò</ComboboxItem>
                    {roles.map((role) => (
                      <ComboboxItem key={role.id} value={role.id}>
                        {role.name} ({role.code})
                      </ComboboxItem>
                    ))}
                  </ComboboxContent>
                </Combobox>
              </FormField>

              <FormField label='Quyền nội bộ' htmlFor='admin-users-permission'>
                <Combobox
                  value={draftFilters.permission ?? ALL}
                  onValueChange={(value) =>
                    setDraftFilters((old) => ({
                      ...old,
                      permission: value === ALL ? undefined : (value as StaffPermission),
                    }))
                  }
                >
                  <ComboboxAnchor>
                    <ComboboxInput id='admin-users-permission' placeholder='Tất cả quyền' />
                    <ComboboxTrigger aria-label='Mở danh sách quyền nội bộ' />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy quyền phù hợp.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Tất cả quyền</ComboboxItem>
                    {permissions.map((permission) => (
                      <ComboboxItem key={permission} value={permission}>
                        {STAFF_PERMISSION_LABELS[permission]} ({permission})
                      </ComboboxItem>
                    ))}
                  </ComboboxContent>
                </Combobox>
              </FormField>

              <FormField label='Đơn vị công tác' htmlFor='admin-users-unit'>
                <Combobox
                  value={draftFilters.organizationUnitId ?? ALL}
                  onValueChange={(value) =>
                    setDraftFilters((old) => ({
                      ...old,
                      organizationUnitId: value === ALL ? undefined : value,
                    }))
                  }
                >
                  <ComboboxAnchor>
                    <ComboboxInput id='admin-users-unit' placeholder='Tất cả đơn vị' />
                    <ComboboxTrigger aria-label='Mở danh sách đơn vị công tác' />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy đơn vị phù hợp.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Tất cả đơn vị</ComboboxItem>
                    {missingSelectedUnit && draftFilters.organizationUnitId && (
                      <ComboboxItem value={draftFilters.organizationUnitId}>
                        Mã đơn vị: {draftFilters.organizationUnitId}
                      </ComboboxItem>
                    )}
                    {units.map((unit) => (
                      <ComboboxItem key={unit.id} value={unit.id}>
                        {unit.name}
                        {unit.isActive ? '' : ' (ngừng nhận tài khoản mới)'}
                      </ComboboxItem>
                    ))}
                  </ComboboxContent>
                </Combobox>
              </FormField>

              <FormField label='Trạng thái xác thực' htmlFor='admin-users-verified'>
                <Combobox
                  value={draftFilters.verified === undefined ? ALL : String(draftFilters.verified)}
                  onValueChange={(value) =>
                    setDraftFilters((old) => ({
                      ...old,
                      verified: value === ALL ? undefined : value === 'true',
                    }))
                  }
                >
                  <ComboboxAnchor>
                    <ComboboxInput id='admin-users-verified' placeholder='Tất cả' />
                    <ComboboxTrigger aria-label='Mở danh sách trạng thái xác thực' />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy trạng thái xác thực.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
                    <ComboboxItem value='true'>Đã xác thực</ComboboxItem>
                    <ComboboxItem value='false'>Chưa xác thực</ComboboxItem>
                  </ComboboxContent>
                </Combobox>
              </FormField>
            </div>
          </form>

          {unitError && <AlertError title='Chưa tải được danh sách đơn vị' errors={[unitError]} />}
          {userRetry.error && (
            <div className='space-y-2'>
              <AlertError title='Không thể tải danh sách người dùng' errors={[userRetry.error]} />
              <Button
                type='button'
                variant='secondary'
                loading={userRetry.retrying}
                onClick={() => void userRetry.retry()}
              >
                Thử lại
              </Button>
            </div>
          )}

          {(usersQuery.isPending || isClampingUsersPage) && <PageSpin />}
          {!usersQuery.isPending &&
            !isClampingUsersPage &&
            !usersQuery.error &&
            users.length === 0 && (
              <Card className='admin-table-region empty-card'>
                <h2>Chưa có người dùng phù hợp</h2>
                <p className='text-muted text-sm'>
                  Thử điều chỉnh bộ lọc hoặc tạo tài khoản nội bộ mới.
                </p>
              </Card>
            )}

          {!usersQuery.isPending &&
            !isClampingUsersPage &&
            !usersQuery.error &&
            users.length > 0 && (
              <div
                className='admin-table-region'
                role='region'
                aria-label='Bảng danh sách người dùng'
                tabIndex={0}
              >
                <DataTable
                  columns={userColumns}
                  data={users}
                  total={usersMeta?.total ?? users.length}
                  page={usersMeta?.page ?? requestedPage}
                  pageSize={pageSize}
                  fetching={usersQuery.isFetching}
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
        </div>
      )}

      {selectedTab === ADMIN_USERS_TAB.ROLES && (
        <StaffRolesPanel
          enabled={selectedTab === ADMIN_USERS_TAB.ROLES}
          query={rolesApiQuery}
          onQueryChange={handleRolesQueryChange}
          onCreate={mutations.createRole}
          onUpdate={mutations.updateRole}
          onDelete={mutations.deleteRole}
        />
      )}

      {selectedTab === ADMIN_USERS_TAB.UNITS && (
        <OrganizationUnitsPanel
          enabled={selectedTab === ADMIN_USERS_TAB.UNITS}
          query={unitsApiQuery}
          onQueryChange={handleUnitsQueryChange}
          onCreate={mutations.createUnit}
          onUpdate={mutations.updateUnit}
        />
      )}

      {isUsersTab && (
        <>
          <UserEditorDialog
            key={selectedUser?.id ?? (createOpen ? 'new-user' : 'closed-user')}
            open={createOpen || selectedUser !== null}
            user={selectedUser}
            units={units}
            roles={roles}
            onOpenChange={(open) => {
              if (open) return;
              setCreateOpen(false);
              setSelectedUser(null);
            }}
            onManageUnits={() => void navigate({ to: '/admin/units' })}
            onManageRoles={() => void navigate({ to: '/admin/roles' })}
            onCreate={mutations.createUser}
            onUpdateProfile={mutations.updateProfile}
            onUpdateAccess={mutations.updateAccess}
            onUpdateStatus={mutations.updateStatus}
          />
          <UserPasswordResetDialog
            key={passwordResetUser?.id ?? 'closed-password-reset'}
            open={passwordResetUser !== null}
            user={passwordResetUser}
            onOpenChange={(open) => {
              if (!open) setPasswordResetUser(null);
            }}
            onResetPassword={mutations.resetUserPassword}
          />
        </>
      )}
    </section>
  );
}
