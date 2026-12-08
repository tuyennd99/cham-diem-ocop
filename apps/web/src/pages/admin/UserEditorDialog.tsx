import { useEffect, useMemo, useRef, useState } from 'react';
import {
  accessOf,
  STAFF_PERMISSION,
  USER_KIND,
  type AdminUserRecord,
  type CreateAdminUserInput,
  type OrganizationUnitRecord,
  type StaffRoleRecord,
  type StaffRoleSummary,
  type UpdateAdminUserProfileInput,
  type UpdateAdminUserStatusInput,
} from '@ocop/shared';
import { useSelector } from '@tanstack/react-form';
import { useBlocker } from '@tanstack/react-router';
import { STAFF_PERMISSION_LABELS } from '@/constants/permissions';
import AlertError from '@/components/alert-error';
import { AppForm, useAppForm } from '@/components/form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { validateRequiredText } from '../../lib/admin-crud-forms';
import {
  staffAccessPayloadForForm,
  staffAccessWouldRevokeSession,
  staffRoleIdsForForm,
} from '../../lib/admin-user-form';
import { messageOf } from '../../lib/api-error';
import { getSession, validatePasswordBytes } from '../../lib/auth';
import type { UpdateAdminUserStaffAccessInput } from '../../types/admin';

interface UserEditorDialogProps {
  open: boolean;
  user: AdminUserRecord | null;
  units: OrganizationUnitRecord[];
  roles: StaffRoleRecord[];
  onOpenChange: (open: boolean) => void;
  onManageUnits?: () => void;
  onManageRoles?: () => void;
  onCreate: (input: CreateAdminUserInput) => Promise<unknown>;
  onUpdateProfile: (id: string, input: UpdateAdminUserProfileInput) => Promise<unknown>;
  onUpdateAccess: (id: string, input: UpdateAdminUserStaffAccessInput) => Promise<unknown>;
  onUpdateStatus: (id: string, input: UpdateAdminUserStatusInput) => Promise<unknown>;
}

const emptyStaffForm = {
  email: '',
  fullName: '',
  phone: '',
  password: '',
  organizationUnitId: '',
  roleIds: [] as string[],
  reason: '',
};

function sameIdSet(a: readonly string[], b: readonly string[]): boolean {
  return (
    [...staffRoleIdsForForm(a)].sort().join(',') === [...staffRoleIdsForForm(b)].sort().join(',')
  );
}

function formatRoleNames(roles: readonly StaffRoleSummary[]): string {
  if (roles.length === 0) return 'Chưa gán vai trò';
  return roles.map((role) => `${role.name} (${role.code})`).join(', ');
}

interface RoleChecklistFieldProps {
  idPrefix: string;
  availableRoles: readonly (StaffRoleRecord | StaffRoleSummary)[];
  selectedRoleIds: readonly string[];
  disabled: boolean;
  error?: string;
  onToggleRole: (roleId: string, checked: boolean) => void;
  onManageRoles?: () => void;
}

function RoleChecklistField({
  idPrefix,
  availableRoles,
  selectedRoleIds,
  disabled,
  error,
  onToggleRole,
  onManageRoles,
}: RoleChecklistFieldProps) {
  const selectedRoles = availableRoles.filter((role) => selectedRoleIds.includes(role.id));
  const effectiveAccess = useMemo(
    () => accessOf({ kind: USER_KIND.STAFF, roles: selectedRoles }),
    [selectedRoles],
  );

  return (
    <fieldset className='account-form space-y-3 rounded-md border p-3'>
      <div className='flex flex-wrap items-center justify-between gap-2'>
        <legend className='px-1 text-sm font-semibold'>Vai trò nội bộ</legend>
        {onManageRoles && (
          <Button
            type='button'
            variant='ghost'
            size='sm'
            disabled={disabled}
            onClick={onManageRoles}
          >
            Quản lý vai trò
          </Button>
        )}
      </div>
      <div role='group' aria-label='Danh sách vai trò nội bộ' className='grid gap-2'>
        {availableRoles.map((role) => {
          const checked = selectedRoleIds.includes(role.id);
          return (
            <div key={role.id} className='flex items-start gap-2.5'>
              <Checkbox
                id={`${idPrefix}-role-${role.id}`}
                checked={checked}
                disabled={disabled || (!role.isActive && !checked)}
                onCheckedChange={(next) => onToggleRole(role.id, next === true)}
              />
              <div className='leading-tight'>
                <Label htmlFor={`${idPrefix}-role-${role.id}`} className='cursor-pointer'>
                  {role.name} <span className='text-muted text-xs'>({role.code})</span>
                  {!role.isActive ? ' · Đang tạm khóa' : ''}
                </Label>
                <p className='text-muted mt-0.5 text-xs'>
                  {role.permissions.map((perm) => STAFF_PERMISSION_LABELS[perm] ?? perm).join(', ')}
                </p>
              </div>
            </div>
          );
        })}
        {availableRoles.length === 0 && (
          <p className='text-muted text-xs'>Chưa có vai trò nội bộ đang hoạt động.</p>
        )}
      </div>
      {error && (
        <p role='alert' className='field-error text-xs font-medium'>
          {error}
        </p>
      )}
      <div className='border-border border-t pt-2.5'>
        <div className='text-xs font-medium'>Quyền hiệu lực đi kèm (chỉ đọc):</div>
        {effectiveAccess.permissions.length > 0 ? (
          <div className='mt-1.5 flex flex-wrap gap-1'>
            {effectiveAccess.permissions.map((perm) => (
              <Badge key={perm} variant='outline'>
                {STAFF_PERMISSION_LABELS[perm] ?? perm}
              </Badge>
            ))}
          </div>
        ) : (
          <p className='text-muted mt-1 text-xs'>Chọn ít nhất một vai trò để xem quyền hiệu lực.</p>
        )}
      </div>
    </fieldset>
  );
}

export function UserEditorDialog(props: UserEditorDialogProps) {
  const { open, user } = props;
  const isStaff = Boolean(user && user.kind === USER_KIND.STAFF);

  const initialRoleIds = useMemo(
    () => staffRoleIdsForForm(user?.roles?.map((role) => role.id) ?? []),
    [user],
  );
  const [baseline, setBaseline] = useState(() => ({
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
    roleIds: initialRoleIds,
    organizationUnitId: user?.organizationUnitId ?? '',
    isActive: user?.isActive ?? true,
  }));

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const bypassBlockerRef = useRef(false);

  const availableRoles = useMemo(() => {
    const map = new Map<string, StaffRoleRecord | StaffRoleSummary>();
    for (const role of props.roles) {
      map.set(role.id, role);
    }
    for (const assigned of user?.roles ?? []) {
      if (!map.has(assigned.id)) {
        map.set(assigned.id, assigned);
      }
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'vi'));
  }, [props.roles, user?.roles]);

  const editUnitOptions = useMemo(() => {
    const list = props.units.map((unit) => ({
      value: unit.id,
      label: `${unit.name}${unit.isActive ? '' : ' (ngừng nhận tài khoản mới)'}`,
      disabled: !unit.isActive,
    }));
    if (
      user?.organizationUnitId &&
      !props.units.some((unit) => unit.id === user.organizationUnitId)
    ) {
      list.push({
        value: user.organizationUnitId,
        label: `${user.organizationUnit?.name ?? 'Đơn vị hiện tại'} (đang được giữ trên tài khoản)`,
        disabled: true,
      });
    }
    return list.sort((a, b) => a.label.localeCompare(b.label, 'vi'));
  }, [props.units, user?.organizationUnit?.name, user?.organizationUnitId]);

  const activeUnitOptions = useMemo(
    () =>
      props.units
        .filter((unit) => unit.isActive)
        .map((unit) => ({
          value: unit.id,
          label: unit.name,
        })),
    [props.units],
  );

  async function perform(action: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false;
    setError('');
    setBusy(true);
    try {
      await action();
      if (getSession() === null) {
        bypassBlockerRef.current = true;
      }
      return true;
    } catch (cause) {
      setError(messageOf(cause));
      return false;
    } finally {
      setBusy(false);
    }
  }

  // Form 1: Tạo tài khoản nội bộ
  const createForm = useAppForm({
    defaultValues: emptyStaffForm,
    onSubmit: async ({ value }) => {
      await perform(async () => {
        const roleIdsPayload = staffRoleIdsForForm(value.roleIds);
        if (!roleIdsPayload.length) throw new Error('Chọn ít nhất một vai trò nội bộ.');
        if (!value.organizationUnitId) {
          throw new Error('Chọn đơn vị công tác cho tài khoản nội bộ.');
        }
        validatePasswordBytes(value.password);
        await props.onCreate({
          email: value.email,
          fullName: value.fullName,
          phone: value.phone || null,
          password: value.password,
          organizationUnitId: value.organizationUnitId,
          roleIds: roleIdsPayload,
          reason: value.reason,
        });
        bypassBlockerRef.current = true;
        createForm.reset(emptyStaffForm);
        props.onOpenChange(false);
        setTimeout(() => {
          bypassBlockerRef.current = false;
        }, 0);
      });
    },
  });

  // Form 2: Cập nhật thông tin người dùng (gộp hồ sơ, vai trò/đơn vị, trạng thái)
  const editForm = useAppForm({
    defaultValues: {
      email: user?.email ?? '',
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
      roleIds: initialRoleIds,
      organizationUnitId: user?.organizationUnitId ?? '',
      isActive: user?.isActive ?? true,
      reason: '',
    },
    onSubmit: async ({ value }) => {
      if (!user) return;
      const profileChanged = value.fullName !== baseline.fullName || value.phone !== baseline.phone;
      const accessChanged =
        isStaff &&
        (!sameIdSet(value.roleIds, baseline.roleIds) ||
          value.organizationUnitId !== baseline.organizationUnitId);
      const statusChanged = value.isActive !== baseline.isActive;

      if (!profileChanged && !accessChanged && !statusChanged) {
        setError('Chưa có thay đổi nào để lưu.');
        return;
      }

      let accessPayload: UpdateAdminUserStaffAccessInput | null = null;
      if (accessChanged) {
        const selectedEditRoles = availableRoles.filter((role) => value.roleIds.includes(role.id));
        const editHasScoringRole = accessOf({
          kind: USER_KIND.STAFF,
          roles: selectedEditRoles,
        }).can(STAFF_PERMISSION.PRODUCT_SCORE);
        if (value.roleIds.length === 0) {
          setError('Tài khoản nội bộ phải có ít nhất một vai trò.');
          return;
        }
        if (editHasScoringRole && !value.organizationUnitId) {
          setError('Giám khảo phải thuộc một đơn vị công tác.');
          return;
        }
        accessPayload = staffAccessPayloadForForm({
          roleIds: value.roleIds,
          organizationUnitId: value.organizationUnitId || null,
          reason: value.reason,
        });
        const beforeRoles = availableRoles.filter((role) => baseline.roleIds.includes(role.id));
        const afterRoles = availableRoles.filter((role) =>
          accessPayload!.roleIds.includes(role.id),
        );
        const selfWillRevoke =
          getSession()?.user.id === user.id &&
          staffAccessWouldRevokeSession(
            getSession()?.user,
            afterRoles,
            accessPayload.organizationUnitId,
          );
        if (
          !window.confirm(
            `Xác nhận cập nhật vai trò cho ${user.email}?\nTrước: ${formatRoleNames(beforeRoles)}\nSau: ${formatRoleNames(afterRoles)}\n\nCảnh báo: Phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi.${selfWillRevoke ? ' Phiên làm việc hiện tại của bạn cũng sẽ bị đăng xuất để áp dụng quyền mới.' : ''}`,
          )
        ) {
          return;
        }
      }

      if (statusChanged && !value.isActive && !window.confirm(`Khóa tài khoản ${user.email}?`)) {
        return;
      }

      await perform(async () => {
        const nextBaseline = { ...baseline };
        if (profileChanged) {
          await props.onUpdateProfile(user.id, {
            fullName: value.fullName,
            phone: value.phone || null,
            reason: value.reason,
          });
          nextBaseline.fullName = value.fullName;
          nextBaseline.phone = value.phone;
          setBaseline({ ...nextBaseline });
        }
        if (accessChanged && accessPayload) {
          await props.onUpdateAccess(user.id, accessPayload);
          nextBaseline.roleIds = accessPayload.roleIds;
          nextBaseline.organizationUnitId = accessPayload.organizationUnitId ?? '';
          setBaseline({ ...nextBaseline });
        }
        if (statusChanged) {
          await props.onUpdateStatus(user.id, {
            isActive: value.isActive,
            reason: value.reason,
          });
          nextBaseline.isActive = value.isActive;
          setBaseline({ ...nextBaseline });
        }
        bypassBlockerRef.current = true;
        editForm.reset({
          email: user.email,
          ...nextBaseline,
          reason: '',
        });
        props.onOpenChange(false);
        setTimeout(() => {
          bypassBlockerRef.current = false;
        }, 0);
      });
    },
  });

  useEffect(() => {
    if (!open) {
      createForm.reset(emptyStaffForm);
      setError('');
    }
  }, [open, createForm]);

  const createValues = useSelector(createForm.store, (state) => state.values);
  const editValues = useSelector(editForm.store, (state) => state.values);

  const createDirty =
    open &&
    !user &&
    (createValues.email.trim().length > 0 ||
      createValues.fullName.trim().length > 0 ||
      createValues.phone.trim().length > 0 ||
      createValues.password.length > 0 ||
      createValues.organizationUnitId.length > 0 ||
      createValues.roleIds.length > 0 ||
      createValues.reason.trim().length > 0);

  const accessModified =
    isStaff &&
    (!sameIdSet(editValues.roleIds, baseline.roleIds) ||
      editValues.organizationUnitId !== baseline.organizationUnitId);

  const editHasChanges =
    Boolean(user) &&
    (editValues.fullName !== baseline.fullName ||
      editValues.phone !== baseline.phone ||
      accessModified ||
      editValues.isActive !== baseline.isActive);

  const editDirty =
    open && Boolean(user) && (editHasChanges || editValues.reason.trim().length > 0);
  const dirty = createDirty || editDirty;

  useBlocker({
    shouldBlockFn: () =>
      !bypassBlockerRef.current &&
      getSession() !== null &&
      dirty &&
      !window.confirm('Biểu mẫu người dùng có thay đổi chưa lưu. Rời trang và bỏ thay đổi?'),
    enableBeforeUnload: () => !bypassBlockerRef.current && getSession() !== null && dirty,
  });

  function resetAllForms() {
    createForm.reset(emptyStaffForm);
    editForm.reset({
      email: user?.email ?? '',
      fullName: baseline.fullName,
      phone: baseline.phone,
      roleIds: baseline.roleIds,
      organizationUnitId: baseline.organizationUnitId,
      isActive: baseline.isActive,
      reason: '',
    });
    setError('');
  }

  function changeOpen(nextOpen: boolean) {
    if (!nextOpen && busy) return;
    if (
      !nextOpen &&
      !bypassBlockerRef.current &&
      dirty &&
      !window.confirm('Biểu mẫu người dùng có thay đổi chưa lưu. Đóng hộp thoại và bỏ thay đổi?')
    ) {
      return;
    }
    if (!nextOpen) {
      resetAllForms();
    }
    props.onOpenChange(nextOpen);
  }

  function jumpToTab(confirmMessage: string, callback?: () => void) {
    if (busy || !callback) return;
    if (dirty && !window.confirm(confirmMessage)) {
      return;
    }
    bypassBlockerRef.current = true;
    resetAllForms();
    props.onOpenChange(false);
    callback();
    setTimeout(() => {
      bypassBlockerRef.current = false;
    }, 0);
  }

  const noActiveUnit = props.units.every((unit) => !unit.isActive);
  const noActiveRole = props.roles.every((role) => !role.isActive);

  if (user) {
    return (
      <Dialog open={open} onOpenChange={changeOpen}>
        <DialogContent layout='sticky' className='admin-dialog max-w-2xl' data-admin-ui='true'>
          <DialogHeader>
            <DialogTitle>Thông tin người dùng: {user.fullName}</DialogTitle>
            <DialogDescription>
              {user.email} ·{' '}
              {user.kind === USER_KIND.REGISTRANT ? 'Tài khoản người đăng ký' : 'Tài khoản nội bộ'}{' '}
              · {user.verified ? 'Đã xác thực' : 'Chưa xác thực'}
            </DialogDescription>
          </DialogHeader>
          <AppForm
            form={editForm}
            className='flex min-h-0 flex-1 flex-col overflow-hidden'
            error={error}
            errorTitle='Không thể lưu thay đổi'
            footer={
              <DialogFooter>
                <Button
                  type='button'
                  variant='secondary'
                  disabled={busy}
                  onClick={() => changeOpen(false)}
                >
                  Đóng
                </Button>
                <editForm.SubmitButton
                  variant='primary'
                  busyLabel='Đang lưu…'
                  disabled={busy || !editHasChanges}
                >
                  Lưu thay đổi
                </editForm.SubmitButton>
              </DialogFooter>
            }
          >
            <DialogBody className='admin-form account-form'>
              <div className='grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'>
                <editForm.AppField name='email'>
                  {(field) => <field.Input id='user-editor-1' label='Email' readOnly disabled />}
                </editForm.AppField>
                <editForm.AppField name='phone'>
                  {(field) => (
                    <field.Input
                      id='user-editor-3'
                      label='Số điện thoại'
                      disabled={busy}
                      maxLength={30}
                    />
                  )}
                </editForm.AppField>
              </div>

              <editForm.AppField
                name='fullName'
                validators={{
                  onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập họ tên.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='user-editor-2'
                    label='Họ tên'
                    disabled={busy}
                    maxLength={255}
                    required
                  />
                )}
              </editForm.AppField>

              {isStaff && (
                <>
                  <editForm.Field
                    name='roleIds'
                    validators={{
                      onChange: ({ value }) =>
                        value.length === 0
                          ? 'Tài khoản nội bộ phải có ít nhất một vai trò.'
                          : undefined,
                    }}
                  >
                    {(field) => (
                      <RoleChecklistField
                        idPrefix='user-edit'
                        availableRoles={availableRoles}
                        selectedRoleIds={field.state.value}
                        disabled={busy}
                        error={
                          field.state.meta.errors[0]
                            ? String(field.state.meta.errors[0])
                            : undefined
                        }
                        onToggleRole={(roleId, checked) =>
                          field.handleChange(
                            staffRoleIdsForForm(
                              checked
                                ? [...field.state.value, roleId]
                                : field.state.value.filter((item) => item !== roleId),
                            ),
                          )
                        }
                        onManageRoles={
                          props.onManageRoles
                            ? () =>
                                jumpToTab(
                                  'Bạn có thay đổi chưa lưu. Rời hộp thoại để chuyển sang Quản lý vai trò?',
                                  props.onManageRoles,
                                )
                            : undefined
                        }
                      />
                    )}
                  </editForm.Field>

                  <editForm.AppField name='organizationUnitId'>
                    {(field) => (
                      <field.Combobox
                        id='user-editor-5'
                        label='Đơn vị công tác'
                        options={editUnitOptions}
                        placeholder='Chưa gán đơn vị'
                        emptyText='Không tìm thấy đơn vị phù hợp.'
                        disabled={busy}
                      />
                    )}
                  </editForm.AppField>

                  {accessModified && (
                    <p className='text-xs font-medium text-[var(--gold-text)]' role='status'>
                      Cảnh báo thu hồi phiên: Thay đổi vai trò hoặc đơn vị công tác sẽ thu hồi các
                      phiên đăng nhập hiện tại của tài khoản này
                      {getSession()?.user.id === user.id ? ' (bạn sẽ cần đăng nhập lại).' : '.'}
                    </p>
                  )}
                </>
              )}

              <editForm.AppField name='isActive'>
                {(field) => (
                  <field.Checkbox id='user-editor-7' label='Đang hoạt động' disabled={busy} />
                )}
              </editForm.AppField>

              <editForm.AppField
                name='reason'
                validators={{
                  onChange: ({ value }) =>
                    validateRequiredText(value, 'Vui lòng nhập lý do thay đổi.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='user-editor-4'
                    label='Lý do thay đổi'
                    disabled={busy}
                    maxLength={255}
                    required
                  />
                )}
              </editForm.AppField>
            </DialogBody>
          </AppForm>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent layout='sticky' className='admin-dialog max-w-2xl' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>Tạo tài khoản nội bộ</DialogTitle>
          <DialogDescription>
            Chọn đơn vị đang hoạt động và ít nhất một vai trò nội bộ.
          </DialogDescription>
        </DialogHeader>
        <AppForm
          form={createForm}
          className='flex min-h-0 flex-1 flex-col overflow-hidden'
          error={error}
          errorTitle='Không thể thực hiện thao tác'
          footer={
            <DialogFooter>
              <Button
                type='button'
                variant='secondary'
                disabled={busy}
                onClick={() => changeOpen(false)}
              >
                Đóng
              </Button>
              <createForm.SubmitButton
                busyLabel='Đang tạo…'
                disabled={busy || noActiveUnit || noActiveRole}
              >
                Tạo tài khoản
              </createForm.SubmitButton>
            </DialogFooter>
          }
        >
          <DialogBody className='admin-form account-form'>
            <div className='grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'>
              <createForm.AppField
                name='email'
                validators={{
                  onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập email.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='user-editor-11'
                    label='Email'
                    type='email'
                    disabled={busy}
                    maxLength={320}
                    autoComplete='off'
                    required
                  />
                )}
              </createForm.AppField>
              <createForm.AppField
                name='fullName'
                validators={{
                  onChange: ({ value }) => validateRequiredText(value, 'Vui lòng nhập họ tên.'),
                }}
              >
                {(field) => (
                  <field.Input
                    id='user-editor-12'
                    label='Họ tên'
                    disabled={busy}
                    maxLength={255}
                    required
                  />
                )}
              </createForm.AppField>
            </div>
            <div className='grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'>
              <createForm.AppField name='phone'>
                {(field) => (
                  <field.Input
                    id='user-editor-13'
                    label='Số điện thoại'
                    type='tel'
                    disabled={busy}
                    maxLength={30}
                  />
                )}
              </createForm.AppField>
              <createForm.AppField
                name='password'
                validators={{
                  onChange: ({ value }) => {
                    if (!value) return 'Vui lòng nhập mật khẩu tạm thời.';
                    if (value.length < 12) return 'Mật khẩu tạm thời phải có ít nhất 12 ký tự.';
                    return undefined;
                  },
                }}
              >
                {(field) => (
                  <field.Password
                    id='user-editor-14'
                    label='Mật khẩu tạm thời (tối thiểu 12 ký tự)'
                    disabled={busy}
                    minLength={12}
                    maxLength={72}
                    autoComplete='new-password'
                    required
                  />
                )}
              </createForm.AppField>
            </div>
            <createForm.AppField
              name='organizationUnitId'
              validators={{
                onChange: ({ value }) =>
                  !value ? 'Chọn đơn vị công tác cho tài khoản nội bộ.' : undefined,
              }}
            >
              {(field) => (
                <field.Combobox
                  id='user-editor-15'
                  label='Đơn vị công tác'
                  options={activeUnitOptions}
                  placeholder='Chọn đơn vị'
                  emptyText='Không tìm thấy đơn vị phù hợp.'
                  disabled={busy}
                  required
                />
              )}
            </createForm.AppField>
            <createForm.Field
              name='roleIds'
              validators={{
                onChange: ({ value }) =>
                  value.length === 0 ? 'Chọn ít nhất một vai trò nội bộ.' : undefined,
              }}
            >
              {(field) => (
                <RoleChecklistField
                  idPrefix='user-create'
                  availableRoles={props.roles.filter((role) => role.isActive)}
                  selectedRoleIds={field.state.value}
                  disabled={busy}
                  error={
                    field.state.meta.errors[0] ? String(field.state.meta.errors[0]) : undefined
                  }
                  onToggleRole={(roleId, checked) =>
                    field.handleChange(
                      staffRoleIdsForForm(
                        checked
                          ? [...field.state.value, roleId]
                          : field.state.value.filter((item) => item !== roleId),
                      ),
                    )
                  }
                  onManageRoles={
                    props.onManageRoles
                      ? () =>
                          jumpToTab(
                            'Bạn đã nhập thông tin tài khoản. Bỏ nội dung đang nhập để chuyển sang Quản lý vai trò?',
                            props.onManageRoles,
                          )
                      : undefined
                  }
                />
              )}
            </createForm.Field>
            <createForm.AppField
              name='reason'
              validators={{
                onChange: ({ value }) =>
                  validateRequiredText(value, 'Vui lòng nhập lý do tạo tài khoản.'),
              }}
            >
              {(field) => (
                <field.Input
                  id='user-editor-16'
                  label='Lý do tạo tài khoản'
                  disabled={busy}
                  maxLength={255}
                  required
                />
              )}
            </createForm.AppField>
            {(noActiveUnit || noActiveRole) && (
              <div className='space-y-2'>
                <AlertError
                  title={noActiveUnit ? 'Chưa có đơn vị hoạt động' : 'Chưa có vai trò hoạt động'}
                  errors={[
                    noActiveUnit
                      ? 'Cần có đơn vị đang hoạt động trước khi tạo tài khoản nội bộ.'
                      : 'Cần có ít nhất một vai trò đang hoạt động trước khi tạo tài khoản nội bộ.',
                  ]}
                />
                <div className='admin-actions'>
                  {noActiveUnit && props.onManageUnits && (
                    <Button
                      type='button'
                      variant='secondary'
                      size='sm'
                      disabled={busy}
                      onClick={() =>
                        jumpToTab(
                          'Bạn đã nhập thông tin tài khoản. Bỏ nội dung đang nhập để chuyển sang Quản lý đơn vị?',
                          props.onManageUnits,
                        )
                      }
                    >
                      Quản lý đơn vị
                    </Button>
                  )}
                  {noActiveRole && props.onManageRoles && (
                    <Button
                      type='button'
                      variant='secondary'
                      size='sm'
                      disabled={busy}
                      onClick={() =>
                        jumpToTab(
                          'Bạn đã nhập thông tin tài khoản. Bỏ nội dung đang nhập để chuyển sang Quản lý vai trò?',
                          props.onManageRoles,
                        )
                      }
                    >
                      Quản lý vai trò
                    </Button>
                  )}
                </div>
              </div>
            )}
          </DialogBody>
        </AppForm>
      </DialogContent>
    </Dialog>
  );
}

interface UserPasswordResetDialogProps {
  open: boolean;
  user: AdminUserRecord | null;
  onOpenChange: (open: boolean) => void;
  onResetPassword: (id: string, input: { password: string; reason: string }) => Promise<unknown>;
}

export function UserPasswordResetDialog({
  open,
  user,
  onOpenChange,
  onResetPassword,
}: UserPasswordResetDialogProps) {
  const isStaff = Boolean(user && user.kind === USER_KIND.STAFF);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const form = useAppForm({
    defaultValues: { password: '', reason: '' },
    onSubmit: async ({ value }) => {
      if (!user || busy) return;
      if (!window.confirm(`Đặt lại mật khẩu cho ${user.email}?`)) return;
      setError('');
      setBusy(true);
      try {
        validatePasswordBytes(value.password);
        await onResetPassword(user.id, { password: value.password, reason: value.reason });
        form.reset({ password: '', reason: '' });
        onOpenChange(false);
      } catch (cause) {
        setError(messageOf(cause));
      } finally {
        setBusy(false);
      }
    },
  });

  const values = useSelector(form.store, (state) => state.values);
  const dirty = open && (values.password.length > 0 || values.reason.trim().length > 0);

  function requestOpenChange(nextOpen: boolean) {
    if (!nextOpen && busy) return;
    if (
      !nextOpen &&
      dirty &&
      !window.confirm('Biểu mẫu đặt lại mật khẩu có nội dung chưa lưu. Đóng hộp thoại và bỏ?')
    ) {
      return;
    }
    if (!nextOpen) {
      form.reset({ password: '', reason: '' });
      setError('');
    }
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={requestOpenChange}>
      <DialogContent layout='sticky' className='admin-dialog max-w-md' data-admin-ui='true'>
        <DialogHeader>
          <DialogTitle>Đặt lại mật khẩu</DialogTitle>
          <DialogDescription>
            {user
              ? `${user.fullName} (${user.email}) · ${isStaff ? 'Tài khoản nội bộ' : 'Tài khoản người đăng ký'}`
              : ''}
          </DialogDescription>
        </DialogHeader>
        <AppForm
          form={form}
          className='flex min-h-0 flex-1 flex-col overflow-hidden'
          error={error}
          errorTitle='Không thể đặt lại mật khẩu'
          footer={
            <DialogFooter>
              <Button
                type='button'
                variant='secondary'
                disabled={busy}
                onClick={() => requestOpenChange(false)}
              >
                Đóng
              </Button>
              <form.SubmitButton variant='primary' busyLabel='Đang lưu…' disabled={busy}>
                Đặt lại mật khẩu
              </form.SubmitButton>
            </DialogFooter>
          }
        >
          <DialogBody className='admin-form account-form'>
            <form.AppField
              name='password'
              validators={{
                onChange: ({ value }) => {
                  const min = isStaff ? 12 : 8;
                  if (!value) return 'Vui lòng nhập mật khẩu mới.';
                  if (value.length < min) return `Mật khẩu mới phải có ít nhất ${min} ký tự.`;
                  return undefined;
                },
              }}
            >
              {(field) => (
                <field.Password
                  id='user-reset-password'
                  label={`Mật khẩu mới (${isStaff ? 'tối thiểu 12 ký tự' : 'tối thiểu 8 ký tự'})`}
                  disabled={busy}
                  minLength={isStaff ? 12 : 8}
                  maxLength={72}
                  autoComplete='new-password'
                  required
                />
              )}
            </form.AppField>
            <form.AppField
              name='reason'
              validators={{
                onChange: ({ value }) =>
                  validateRequiredText(value, 'Vui lòng nhập lý do đặt lại mật khẩu.'),
              }}
            >
              {(field) => (
                <field.Input
                  id='user-reset-password-reason'
                  label='Lý do đặt lại mật khẩu'
                  disabled={busy}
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
