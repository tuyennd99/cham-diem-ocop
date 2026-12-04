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
  DialogContent,
  DialogDescription,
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
  onResetPassword: (id: string, input: { password: string; reason: string }) => Promise<unknown>;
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
                  {role.name} <span className='text-muted font-mono text-xs'>({role.code})</span>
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
  const [profileBaseline, setProfileBaseline] = useState(() => ({
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
  }));
  const [accessBaseline, setAccessBaseline] = useState(() => ({
    roleIds: initialRoleIds,
    organizationUnitId: user?.organizationUnitId ?? '',
  }));
  const [statusBaseline, setStatusBaseline] = useState(user?.isActive ?? true);

  const [profileNotice, setProfileNotice] = useState('');
  const [accessNotice, setAccessNotice] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [passwordNotice, setPasswordNotice] = useState('');
  const [error, setError] = useState('');
  const [activeSection, setActiveSection] = useState<
    'profile' | 'access' | 'status' | 'password' | 'create' | null
  >(null);
  const busy = activeSection !== null;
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
    return [...map.values()];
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
    return list;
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

  async function perform(
    section: NonNullable<typeof activeSection>,
    action: () => Promise<unknown>,
  ): Promise<boolean> {
    if (busy) return false;
    setError('');
    setActiveSection(section);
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
      setActiveSection(null);
    }
  }

  // Form 1: Tạo tài khoản nội bộ
  const createForm = useAppForm({
    defaultValues: emptyStaffForm,
    onSubmit: async ({ value }) => {
      await perform('create', async () => {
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

  // Form 2: Cập nhật hồ sơ (tách biệt)
  const profileForm = useAppForm({
    defaultValues: {
      email: user?.email ?? '',
      fullName: user?.fullName ?? '',
      phone: user?.phone ?? '',
      reason: '',
    },
    onSubmit: async ({ value }) => {
      if (!user) return;
      setProfileNotice('');
      await perform('profile', async () => {
        await props.onUpdateProfile(user.id, {
          fullName: value.fullName,
          phone: value.phone || null,
          reason: value.reason,
        });
        const nextBaseline = { fullName: value.fullName, phone: value.phone };
        setProfileBaseline(nextBaseline);
        profileForm.reset({
          email: user.email,
          fullName: value.fullName,
          phone: value.phone,
          reason: '',
        });
        setProfileNotice('Đã lưu thông tin hồ sơ người dùng.');
      });
    },
  });

  // Form 3: Cập nhật vai trò & đơn vị nhân sự (tách biệt)
  const accessForm = useAppForm({
    defaultValues: {
      roleIds: initialRoleIds,
      organizationUnitId: user?.organizationUnitId ?? '',
      reason: '',
    },
    onSubmit: async ({ value }) => {
      if (!user || !isStaff) return;
      setAccessNotice('');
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
      const payload = staffAccessPayloadForForm({
        roleIds: value.roleIds,
        organizationUnitId: value.organizationUnitId || null,
        reason: value.reason,
      });
      const beforeRoles = availableRoles.filter((role) => accessBaseline.roleIds.includes(role.id));
      const afterRoles = availableRoles.filter((role) => payload.roleIds.includes(role.id));
      const selfWillRevoke =
        getSession()?.user.id === user.id &&
        staffAccessWouldRevokeSession(getSession()?.user, afterRoles, payload.organizationUnitId);
      const accessWillRevoke =
        !sameIdSet(payload.roleIds, accessBaseline.roleIds) ||
        (payload.organizationUnitId ?? '') !== accessBaseline.organizationUnitId;
      if (
        !window.confirm(
          `Xác nhận cập nhật vai trò cho ${user.email}?\nTrước: ${formatRoleNames(beforeRoles)}\nSau: ${formatRoleNames(afterRoles)}${accessWillRevoke ? '\n\nCảnh báo: Phiên đăng nhập hiện tại của tài khoản này sẽ bị thu hồi.' : ''}${selfWillRevoke ? ' Phiên làm việc hiện tại của bạn cũng sẽ bị đăng xuất để áp dụng quyền mới.' : ''}`,
        )
      ) {
        return;
      }
      await perform('access', async () => {
        await props.onUpdateAccess(user.id, payload);
        const nextBaseline = {
          roleIds: payload.roleIds,
          organizationUnitId: payload.organizationUnitId ?? '',
        };
        setAccessBaseline(nextBaseline);
        accessForm.reset({
          roleIds: nextBaseline.roleIds,
          organizationUnitId: nextBaseline.organizationUnitId,
          reason: '',
        });
        setAccessNotice('Đã lưu vai trò và đơn vị công tác.');
      });
    },
  });

  // Form 4: Khóa / mở trạng thái tài khoản (tách biệt)
  const statusForm = useAppForm({
    defaultValues: {
      isActive: user?.isActive ?? true,
      reason: '',
    },
    onSubmit: async ({ value }) => {
      if (!user) return;
      setStatusNotice('');
      if (!value.isActive && !window.confirm(`Khóa tài khoản ${user.email}?`)) return;
      await perform('status', async () => {
        const ok = await props.onUpdateStatus(user.id, {
          isActive: value.isActive,
          reason: value.reason,
        });
        if (ok) {
          setStatusBaseline(value.isActive);
          statusForm.reset({ isActive: value.isActive, reason: '' });
          setStatusNotice('Đã lưu trạng thái hoạt động của tài khoản.');
        }
      });
    },
  });

  // Form 5: Đặt lại mật khẩu (tách biệt)
  const passwordForm = useAppForm({
    defaultValues: {
      password: '',
      reason: '',
    },
    onSubmit: async ({ value }) => {
      if (!user) return;
      setPasswordNotice('');
      if (!window.confirm(`Đặt lại mật khẩu cho ${user.email}?`)) return;
      await perform('password', async () => {
        validatePasswordBytes(value.password);
        await props.onResetPassword(user.id, { password: value.password, reason: value.reason });
        passwordForm.reset({ password: '', reason: '' });
        setPasswordNotice('Đã đặt lại mật khẩu tài khoản.');
      });
    },
  });

  useEffect(() => {
    if (!open) {
      createForm.reset(emptyStaffForm);
      passwordForm.reset({ password: '', reason: '' });
      setError('');
    }
  }, [open, createForm, passwordForm]);

  const createValues = useSelector(createForm.store, (state) => state.values);
  const profileValues = useSelector(profileForm.store, (state) => state.values);
  const accessValues = useSelector(accessForm.store, (state) => state.values);
  const statusValues = useSelector(statusForm.store, (state) => state.values);
  const passwordValues = useSelector(passwordForm.store, (state) => state.values);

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

  const profileDirty =
    open &&
    Boolean(user) &&
    (profileValues.fullName !== profileBaseline.fullName ||
      profileValues.phone !== profileBaseline.phone ||
      profileValues.reason.trim().length > 0);

  const accessDirty =
    open &&
    isStaff &&
    (!sameIdSet(accessValues.roleIds, accessBaseline.roleIds) ||
      accessValues.organizationUnitId !== accessBaseline.organizationUnitId ||
      accessValues.reason.trim().length > 0);

  const statusDirty =
    open &&
    Boolean(user) &&
    (statusValues.isActive !== statusBaseline || statusValues.reason.trim().length > 0);

  const passwordDirty =
    open &&
    Boolean(user) &&
    (passwordValues.password.length > 0 || passwordValues.reason.trim().length > 0);

  const dirty = createDirty || profileDirty || accessDirty || statusDirty || passwordDirty;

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
    profileForm.reset({
      email: user?.email ?? '',
      fullName: profileBaseline.fullName,
      phone: profileBaseline.phone,
      reason: '',
    });
    accessForm.reset({
      roleIds: accessBaseline.roleIds,
      organizationUnitId: accessBaseline.organizationUnitId,
      reason: '',
    });
    statusForm.reset({ isActive: statusBaseline, reason: '' });
    passwordForm.reset({ password: '', reason: '' });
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

  const content = user ? (
    <>
      <DialogHeader>
        <DialogTitle>Thông tin người dùng: {user.fullName}</DialogTitle>
        <DialogDescription>
          {user.email} ·{' '}
          {user.kind === USER_KIND.REGISTRANT ? 'Tài khoản người đăng ký' : 'Tài khoản nội bộ'} ·{' '}
          {user.verified ? 'Đã xác thực' : 'Chưa xác thực'}
        </DialogDescription>
      </DialogHeader>
      {error && <AlertError title='Không thể thực hiện thao tác' errors={[error]} />}

      <AppForm form={profileForm} className='admin-form account-form filter-card'>
        <h3>Hồ sơ</h3>
        <profileForm.AppField name='email'>
          {(field) => <field.Input id='user-editor-1' label='Email' readOnly disabled />}
        </profileForm.AppField>
        <profileForm.AppField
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
        </profileForm.AppField>
        <profileForm.AppField name='phone'>
          {(field) => (
            <field.Input id='user-editor-3' label='Số điện thoại' disabled={busy} maxLength={30} />
          )}
        </profileForm.AppField>
        <profileForm.AppField
          name='reason'
          validators={{
            onChange: ({ value }) =>
              validateRequiredText(value, 'Vui lòng nhập lý do cập nhật hồ sơ.'),
          }}
        >
          {(field) => (
            <field.Input
              id='user-editor-4'
              label='Lý do cập nhật hồ sơ'
              disabled={busy}
              maxLength={255}
              required
            />
          )}
        </profileForm.AppField>
        {profileNotice && (
          <p className='form-message' role='status'>
            {profileNotice}
          </p>
        )}
        <div className='admin-actions'>
          <profileForm.SubmitButton variant='secondary' busyLabel='Đang lưu…' disabled={busy}>
            Lưu hồ sơ
          </profileForm.SubmitButton>
        </div>
      </AppForm>

      {isStaff && (
        <AppForm form={accessForm} className='admin-form account-form filter-card'>
          <h3>Vai trò và đơn vị</h3>
          <p className='text-muted text-xs'>
            Chọn một hoặc nhiều vai trò nội bộ. Tài khoản nội bộ độc lập hoàn toàn với tài khoản
            người đăng ký.
          </p>
          <accessForm.Field
            name='roleIds'
            validators={{
              onChange: ({ value }) =>
                value.length === 0 ? 'Tài khoản nội bộ phải có ít nhất một vai trò.' : undefined,
            }}
          >
            {(field) => (
              <RoleChecklistField
                idPrefix='user-edit'
                availableRoles={availableRoles}
                selectedRoleIds={field.state.value}
                disabled={busy}
                error={field.state.meta.errors[0] ? String(field.state.meta.errors[0]) : undefined}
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
          </accessForm.Field>
          <accessForm.AppField name='organizationUnitId'>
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
          </accessForm.AppField>
          <accessForm.AppField
            name='reason'
            validators={{
              onChange: ({ value }) =>
                validateRequiredText(value, 'Vui lòng nhập lý do thay đổi vai trò/đơn vị.'),
            }}
          >
            {(field) => (
              <field.Input
                id='user-editor-6'
                label='Lý do thay đổi vai trò/đơn vị'
                disabled={busy}
                maxLength={255}
                required
              />
            )}
          </accessForm.AppField>
          {(!sameIdSet(accessValues.roleIds, accessBaseline.roleIds) ||
            accessValues.organizationUnitId !== accessBaseline.organizationUnitId) && (
            <p className='text-xs font-medium text-amber-700 dark:text-amber-400' role='status'>
              Cảnh báo thu hồi phiên: Thay đổi vai trò hoặc đơn vị công tác sẽ thu hồi các phiên
              đăng nhập hiện tại của tài khoản này
              {getSession()?.user.id === user.id ? ' (bạn sẽ cần đăng nhập lại).' : '.'}
            </p>
          )}
          {accessNotice && (
            <p className='form-message' role='status'>
              {accessNotice}
            </p>
          )}
          <div className='admin-actions'>
            <accessForm.SubmitButton variant='secondary' busyLabel='Đang lưu…' disabled={busy}>
              Lưu vai trò và đơn vị
            </accessForm.SubmitButton>
          </div>
        </AppForm>
      )}

      <AppForm form={statusForm} className='admin-form account-form filter-card'>
        <h3>Trạng thái</h3>
        <statusForm.AppField name='isActive'>
          {(field) => <field.Checkbox id='user-editor-7' label='Đang hoạt động' disabled={busy} />}
        </statusForm.AppField>
        <statusForm.AppField
          name='reason'
          validators={{
            onChange: ({ value }) =>
              validateRequiredText(value, 'Vui lòng nhập lý do thay đổi trạng thái.'),
          }}
        >
          {(field) => (
            <field.Input
              id='user-editor-8'
              label='Lý do thay đổi trạng thái'
              disabled={busy}
              maxLength={255}
              required
            />
          )}
        </statusForm.AppField>
        {statusNotice && (
          <p className='form-message' role='status'>
            {statusNotice}
          </p>
        )}
        <div className='admin-actions'>
          <statusForm.SubmitButton variant='secondary' busyLabel='Đang lưu…' disabled={busy}>
            Lưu trạng thái
          </statusForm.SubmitButton>
        </div>
      </AppForm>

      <AppForm form={passwordForm} className='admin-form account-form filter-card'>
        <h3>Đặt lại mật khẩu</h3>
        <passwordForm.AppField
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
              id='user-editor-9'
              label={`Mật khẩu mới (${isStaff ? 'tối thiểu 12 ký tự' : 'tối thiểu 8 ký tự'})`}
              disabled={busy}
              minLength={isStaff ? 12 : 8}
              maxLength={72}
              autoComplete='new-password'
              required
            />
          )}
        </passwordForm.AppField>
        <passwordForm.AppField
          name='reason'
          validators={{
            onChange: ({ value }) =>
              validateRequiredText(value, 'Vui lòng nhập lý do đặt lại mật khẩu.'),
          }}
        >
          {(field) => (
            <field.Input
              id='user-editor-10'
              label='Lý do đặt lại mật khẩu'
              disabled={busy}
              maxLength={255}
              required
            />
          )}
        </passwordForm.AppField>
        {passwordNotice && (
          <p className='form-message' role='status'>
            {passwordNotice}
          </p>
        )}
        <div className='admin-actions'>
          <passwordForm.SubmitButton variant='secondary' busyLabel='Đang lưu…' disabled={busy}>
            Đặt lại mật khẩu
          </passwordForm.SubmitButton>
        </div>
      </AppForm>
    </>
  ) : (
    <>
      <DialogHeader>
        <DialogTitle>Tạo tài khoản nội bộ</DialogTitle>
        <DialogDescription>
          Chọn đơn vị đang hoạt động và ít nhất một vai trò nội bộ.
        </DialogDescription>
      </DialogHeader>
      {error && <AlertError title='Không thể thực hiện thao tác' errors={[error]} />}
      <AppForm form={createForm} className='admin-form account-form'>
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
              error={field.state.meta.errors[0] ? String(field.state.meta.errors[0]) : undefined}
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
        <div className='admin-actions'>
          <createForm.SubmitButton
            busyLabel='Đang tạo…'
            disabled={busy || noActiveUnit || noActiveRole}
          >
            Tạo tài khoản
          </createForm.SubmitButton>
          <Button
            type='button'
            variant='secondary'
            disabled={busy}
            onClick={() => changeOpen(false)}
          >
            Đóng
          </Button>
        </div>
      </AppForm>
    </>
  );

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent
        className='admin-dialog max-h-[90vh] max-w-3xl overflow-y-auto'
        data-admin-ui='true'
      >
        {content}
      </DialogContent>
    </Dialog>
  );
}
