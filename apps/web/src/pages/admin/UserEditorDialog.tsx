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
import { useBlocker } from '@tanstack/react-router';
import { STAFF_PERMISSION_LABELS } from '@/constants/permissions';
import AlertError from '@/components/alert-error';
import { FormField } from '@/components/form-field';
import PasswordInput from '@/components/password-input';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
  onToggleRole: (roleId: string, checked: boolean) => void;
  onManageRoles?: () => void;
}

function RoleChecklistField({
  idPrefix,
  availableRoles,
  selectedRoleIds,
  disabled,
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

  const [createForm, setCreateForm] = useState(emptyStaffForm);
  const [profileBaseline, setProfileBaseline] = useState(() => ({
    fullName: user?.fullName ?? '',
    phone: user?.phone ?? '',
  }));
  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [profileReason, setProfileReason] = useState('');
  const [profileNotice, setProfileNotice] = useState('');

  const initialRoleIds = useMemo(
    () => staffRoleIdsForForm(user?.roles?.map((role) => role.id) ?? []),
    [user],
  );
  const [accessBaseline, setAccessBaseline] = useState(() => ({
    roleIds: initialRoleIds,
    organizationUnitId: user?.organizationUnitId ?? '',
  }));
  const [roleIds, setRoleIds] = useState<string[]>(initialRoleIds);
  const [organizationUnitId, setOrganizationUnitId] = useState(user?.organizationUnitId ?? '');
  const [accessReason, setAccessReason] = useState('');
  const [accessNotice, setAccessNotice] = useState('');

  const [statusBaseline, setStatusBaseline] = useState(user?.isActive ?? true);
  const [statusIsActive, setStatusIsActive] = useState(user?.isActive ?? true);
  const [statusReason, setStatusReason] = useState('');
  const [statusNotice, setStatusNotice] = useState('');

  const [password, setPassword] = useState('');
  const [passwordReason, setPasswordReason] = useState('');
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

  useEffect(() => {
    if (!open) setPassword('');
  }, [open]);

  const createDirty =
    open &&
    !user &&
    (createForm.email.trim().length > 0 ||
      createForm.fullName.trim().length > 0 ||
      createForm.phone.trim().length > 0 ||
      createForm.password.length > 0 ||
      createForm.organizationUnitId.length > 0 ||
      createForm.roleIds.length > 0 ||
      createForm.reason.trim().length > 0);

  const profileDirty =
    open &&
    Boolean(user) &&
    (fullName !== profileBaseline.fullName ||
      phone !== profileBaseline.phone ||
      profileReason.trim().length > 0);

  const accessDirty =
    open &&
    isStaff &&
    (!sameIdSet(roleIds, accessBaseline.roleIds) ||
      organizationUnitId !== accessBaseline.organizationUnitId ||
      accessReason.trim().length > 0);

  const statusDirty =
    open && Boolean(user) && (statusIsActive !== statusBaseline || statusReason.trim().length > 0);

  const passwordDirty =
    open && Boolean(user) && (password.length > 0 || passwordReason.trim().length > 0);

  const dirty = createDirty || profileDirty || accessDirty || statusDirty || passwordDirty;

  useBlocker({
    shouldBlockFn: () =>
      !bypassBlockerRef.current &&
      getSession() !== null &&
      dirty &&
      !window.confirm('Biểu mẫu người dùng có thay đổi chưa lưu. Rời trang và bỏ thay đổi?'),
    enableBeforeUnload: () => !bypassBlockerRef.current && getSession() !== null && dirty,
  });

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
      setPassword('');
      setPasswordReason('');
      if (!user) setCreateForm(emptyStaffForm);
      setError('');
    }
    props.onOpenChange(nextOpen);
  }

  function jumpToTab(confirmMessage: string, callback?: () => void) {
    if (busy || !callback) return;
    if (dirty && !window.confirm(confirmMessage)) {
      return;
    }
    bypassBlockerRef.current = true;
    setCreateForm(emptyStaffForm);
    setPassword('');
    setError('');
    props.onOpenChange(false);
    callback();
    setTimeout(() => {
      bypassBlockerRef.current = false;
    }, 0);
  }

  const noActiveUnit = props.units.every((unit) => !unit.isActive);
  const noActiveRole = props.roles.every((role) => !role.isActive);

  const selectedEditRoles = availableRoles.filter((role) => roleIds.includes(role.id));
  const editHasScoringRole = accessOf({
    kind: USER_KIND.STAFF,
    roles: selectedEditRoles,
  }).can(STAFF_PERMISSION.PRODUCT_SCORE);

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
      <form
        className='admin-form account-form filter-card'
        onSubmit={(event) => {
          event.preventDefault();
          setProfileNotice('');
          void perform('profile', async () => {
            await props.onUpdateProfile(user.id, {
              fullName,
              phone: phone || null,
              reason: profileReason,
            });
            setProfileBaseline({ fullName, phone });
            setProfileReason('');
            setProfileNotice('Đã lưu thông tin hồ sơ người dùng.');
          });
        }}
      >
        <h3>Hồ sơ</h3>
        <FormField label='Email' htmlFor='user-editor-1'>
          <Input id='user-editor-1' value={user.email} readOnly disabled />
        </FormField>
        <FormField label='Họ tên' htmlFor='user-editor-2'>
          <Input
            id='user-editor-2'
            value={fullName}
            disabled={busy}
            onChange={(event) => setFullName(event.target.value)}
            maxLength={255}
            required
          />
        </FormField>
        <FormField label='Số điện thoại' htmlFor='user-editor-3'>
          <Input
            id='user-editor-3'
            value={phone}
            disabled={busy}
            onChange={(event) => setPhone(event.target.value)}
            maxLength={30}
          />
        </FormField>
        <FormField label='Lý do cập nhật hồ sơ' htmlFor='user-editor-4'>
          <Input
            id='user-editor-4'
            value={profileReason}
            disabled={busy}
            onChange={(event) => setProfileReason(event.target.value)}
            maxLength={255}
            required
          />
        </FormField>
        {profileNotice && (
          <p className='form-message' role='status'>
            {profileNotice}
          </p>
        )}
        <div className='admin-actions'>
          <Button
            type='submit'
            variant='secondary'
            loading={activeSection === 'profile'}
            disabled={busy}
          >
            {activeSection === 'profile' ? 'Đang lưu…' : 'Lưu hồ sơ'}
          </Button>
        </div>
      </form>

      {isStaff && (
        <form
          className='admin-form account-form filter-card'
          onSubmit={(event) => {
            event.preventDefault();
            setAccessNotice('');
            if (roleIds.length === 0) {
              setError('Tài khoản nội bộ phải có ít nhất một vai trò.');
              return;
            }
            if (editHasScoringRole && !organizationUnitId) {
              setError('Giám khảo phải thuộc một đơn vị công tác.');
              return;
            }
            const payload = staffAccessPayloadForForm({
              roleIds,
              organizationUnitId: organizationUnitId || null,
              reason: accessReason,
            });
            const beforeRoles = availableRoles.filter((role) =>
              accessBaseline.roleIds.includes(role.id),
            );
            const afterRoles = availableRoles.filter((role) => payload.roleIds.includes(role.id));
            const selfWillRevoke =
              getSession()?.user.id === user.id &&
              staffAccessWouldRevokeSession(
                getSession()?.user,
                afterRoles,
                payload.organizationUnitId,
              );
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
            void perform('access', async () => {
              await props.onUpdateAccess(user.id, payload);
              setAccessBaseline({
                roleIds: payload.roleIds,
                organizationUnitId: payload.organizationUnitId ?? '',
              });
              setAccessReason('');
              setAccessNotice('Đã lưu vai trò và đơn vị công tác.');
            });
          }}
        >
          <h3>Vai trò và đơn vị</h3>
          <p className='text-muted text-xs'>
            Chọn một hoặc nhiều vai trò nội bộ. Tài khoản nội bộ độc lập hoàn toàn với tài khoản
            người đăng ký.
          </p>
          <RoleChecklistField
            idPrefix='user-edit'
            availableRoles={availableRoles}
            selectedRoleIds={roleIds}
            disabled={busy}
            onToggleRole={(roleId, checked) =>
              setRoleIds((current) =>
                staffRoleIdsForForm(
                  checked ? [...current, roleId] : current.filter((item) => item !== roleId),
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
          <FormField label='Đơn vị công tác' htmlFor='user-editor-5'>
            <Combobox
              value={organizationUnitId}
              onValueChange={setOrganizationUnitId}
              disabled={busy}
            >
              <ComboboxAnchor>
                <ComboboxInput id='user-editor-5' placeholder='Chưa gán đơn vị' />
                <ComboboxTrigger aria-label='Mở danh sách đơn vị công tác' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy đơn vị phù hợp.</ComboboxEmpty>
                {props.units.map((unit) => (
                  <ComboboxItem key={unit.id} value={unit.id} disabled={!unit.isActive}>
                    {unit.name}
                    {unit.isActive ? '' : ' (ngừng nhận tài khoản mới)'}
                  </ComboboxItem>
                ))}
                {user.organizationUnitId &&
                  !props.units.some((unit) => unit.id === user.organizationUnitId) && (
                    <ComboboxItem value={user.organizationUnitId} disabled>
                      {user.organizationUnit?.name ?? 'Đơn vị hiện tại'} (đang được giữ trên tài
                      khoản)
                    </ComboboxItem>
                  )}
              </ComboboxContent>
            </Combobox>
          </FormField>
          <FormField label='Lý do thay đổi vai trò/đơn vị' htmlFor='user-editor-6'>
            <Input
              id='user-editor-6'
              value={accessReason}
              disabled={busy}
              onChange={(event) => setAccessReason(event.target.value)}
              maxLength={255}
              required
            />
          </FormField>
          {(!sameIdSet(roleIds, accessBaseline.roleIds) ||
            organizationUnitId !== accessBaseline.organizationUnitId) && (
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
            <Button
              type='submit'
              variant='secondary'
              loading={activeSection === 'access'}
              disabled={busy}
            >
              {activeSection === 'access' ? 'Đang lưu…' : 'Lưu vai trò và đơn vị'}
            </Button>
          </div>
        </form>
      )}

      <form
        className='admin-form account-form filter-card'
        onSubmit={(event) => {
          event.preventDefault();
          setStatusNotice('');
          if (!statusIsActive && !window.confirm(`Khóa tài khoản ${user.email}?`)) return;
          void perform('status', async () => {
            const ok = await props.onUpdateStatus(user.id, {
              isActive: statusIsActive,
              reason: statusReason,
            });
            if (ok) {
              setStatusBaseline(statusIsActive);
              setStatusReason('');
              setStatusNotice('Đã lưu trạng thái hoạt động của tài khoản.');
            }
          });
        }}
      >
        <h3>Trạng thái</h3>
        <div className='inline-flex items-center gap-2'>
          <Checkbox
            id='user-editor-7'
            checked={statusIsActive}
            onCheckedChange={(checked) => setStatusIsActive(checked === true)}
            disabled={busy}
          />
          <Label htmlFor='user-editor-7' className='cursor-pointer'>
            Đang hoạt động
          </Label>
        </div>
        <FormField label='Lý do thay đổi trạng thái' htmlFor='user-editor-8'>
          <Input
            id='user-editor-8'
            value={statusReason}
            disabled={busy}
            onChange={(event) => setStatusReason(event.target.value)}
            maxLength={255}
            required
          />
        </FormField>
        {statusNotice && (
          <p className='form-message' role='status'>
            {statusNotice}
          </p>
        )}
        <div className='admin-actions'>
          <Button
            type='submit'
            variant='secondary'
            loading={activeSection === 'status'}
            disabled={busy}
          >
            {activeSection === 'status' ? 'Đang lưu…' : 'Lưu trạng thái'}
          </Button>
        </div>
      </form>

      <form
        className='admin-form account-form filter-card'
        onSubmit={(event) => {
          event.preventDefault();
          setPasswordNotice('');
          if (!window.confirm(`Đặt lại mật khẩu cho ${user.email}?`)) return;
          void perform('password', async () => {
            validatePasswordBytes(password);
            await props.onResetPassword(user.id, { password, reason: passwordReason });
            setPassword('');
            setPasswordReason('');
            setPasswordNotice('Đã đặt lại mật khẩu tài khoản.');
          });
        }}
      >
        <h3>Đặt lại mật khẩu</h3>
        <FormField
          label={<>Mật khẩu mới ({isStaff ? 'tối thiểu 12 ký tự' : 'tối thiểu 8 ký tự'})</>}
          htmlFor='user-editor-9'
        >
          <PasswordInput
            id='user-editor-9'
            value={password}
            disabled={busy}
            onChange={(event) => setPassword(event.target.value)}
            minLength={isStaff ? 12 : 8}
            maxLength={72}
            autoComplete='new-password'
            required
          />
        </FormField>
        <FormField label='Lý do đặt lại mật khẩu' htmlFor='user-editor-10'>
          <Input
            id='user-editor-10'
            value={passwordReason}
            disabled={busy}
            onChange={(event) => setPasswordReason(event.target.value)}
            maxLength={255}
            required
          />
        </FormField>
        {passwordNotice && (
          <p className='form-message' role='status'>
            {passwordNotice}
          </p>
        )}
        <div className='admin-actions'>
          <Button
            type='submit'
            variant='secondary'
            loading={activeSection === 'password'}
            disabled={busy}
          >
            {activeSection === 'password' ? 'Đang lưu…' : 'Đặt lại mật khẩu'}
          </Button>
        </div>
      </form>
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
      <form
        className='admin-form account-form'
        onSubmit={(event) => {
          event.preventDefault();
          void perform('create', async () => {
            const roleIdsPayload = staffRoleIdsForForm(createForm.roleIds);
            if (!roleIdsPayload.length) throw new Error('Chọn ít nhất một vai trò nội bộ.');
            if (!createForm.organizationUnitId) {
              throw new Error('Chọn đơn vị công tác cho tài khoản nội bộ.');
            }
            validatePasswordBytes(createForm.password);
            await props.onCreate({
              email: createForm.email,
              fullName: createForm.fullName,
              phone: createForm.phone || null,
              password: createForm.password,
              organizationUnitId: createForm.organizationUnitId,
              roleIds: roleIdsPayload,
              reason: createForm.reason,
            });
            bypassBlockerRef.current = true;
            setCreateForm(emptyStaffForm);
            setPassword('');
            props.onOpenChange(false);
            setTimeout(() => {
              bypassBlockerRef.current = false;
            }, 0);
          });
        }}
      >
        <FormField label='Email' htmlFor='user-editor-11'>
          <Input
            id='user-editor-11'
            type='email'
            value={createForm.email}
            disabled={busy}
            onChange={(event) => setCreateForm({ ...createForm, email: event.target.value })}
            maxLength={320}
            autoComplete='off'
            required
          />
        </FormField>
        <FormField label='Họ tên' htmlFor='user-editor-12'>
          <Input
            id='user-editor-12'
            value={createForm.fullName}
            disabled={busy}
            onChange={(event) => setCreateForm({ ...createForm, fullName: event.target.value })}
            maxLength={255}
            required
          />
        </FormField>
        <FormField label='Số điện thoại' htmlFor='user-editor-13'>
          <Input
            id='user-editor-13'
            type='tel'
            value={createForm.phone}
            disabled={busy}
            onChange={(event) => setCreateForm({ ...createForm, phone: event.target.value })}
            maxLength={30}
          />
        </FormField>
        <FormField label='Mật khẩu tạm thời (tối thiểu 12 ký tự)' htmlFor='user-editor-14'>
          <PasswordInput
            id='user-editor-14'
            value={createForm.password}
            disabled={busy}
            onChange={(event) => setCreateForm({ ...createForm, password: event.target.value })}
            minLength={12}
            maxLength={72}
            autoComplete='new-password'
            required
          />
        </FormField>
        <FormField label='Đơn vị công tác' htmlFor='user-editor-15'>
          <Combobox
            value={createForm.organizationUnitId}
            disabled={busy}
            onValueChange={(value) => setCreateForm({ ...createForm, organizationUnitId: value })}
          >
            <ComboboxAnchor>
              <ComboboxInput id='user-editor-15' placeholder='Chọn đơn vị' />
              <ComboboxTrigger aria-label='Mở danh sách đơn vị công tác' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy đơn vị phù hợp.</ComboboxEmpty>
              {props.units
                .filter((unit) => unit.isActive)
                .map((unit) => (
                  <ComboboxItem key={unit.id} value={unit.id}>
                    {unit.name}
                  </ComboboxItem>
                ))}
            </ComboboxContent>
          </Combobox>
        </FormField>
        <RoleChecklistField
          idPrefix='user-create'
          availableRoles={props.roles.filter((role) => role.isActive)}
          selectedRoleIds={createForm.roleIds}
          disabled={busy}
          onToggleRole={(roleId, checked) =>
            setCreateForm((current) => ({
              ...current,
              roleIds: staffRoleIdsForForm(
                checked
                  ? [...current.roleIds, roleId]
                  : current.roleIds.filter((item) => item !== roleId),
              ),
            }))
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
        <FormField label='Lý do tạo tài khoản' htmlFor='user-editor-16'>
          <Input
            id='user-editor-16'
            value={createForm.reason}
            disabled={busy}
            onChange={(event) => setCreateForm({ ...createForm, reason: event.target.value })}
            maxLength={255}
            required
          />
        </FormField>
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
          <Button
            type='submit'
            loading={activeSection === 'create'}
            disabled={busy || noActiveUnit || noActiveRole}
          >
            {activeSection === 'create' ? 'Đang tạo…' : 'Tạo tài khoản'}
          </Button>
          <Button
            type='button'
            variant='secondary'
            disabled={busy}
            onClick={() => changeOpen(false)}
          >
            Đóng
          </Button>
        </div>
      </form>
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
