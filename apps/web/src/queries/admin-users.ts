import type { AdminUserQuery, OrganizationUnitQuery, StaffRoleQuery } from '@ocop/shared';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import { adminUsersApi } from '../api/admin-users';
import { authApi } from '../api/auth';
import { queryKeys } from '../constants/query-key';
import { staffAccessWouldRevokeSession } from '../lib/admin-user-form';
import { messageOf } from '../lib/api-error';
import { getSession, setSession } from '../lib/auth';

export function useAdminUsers(query: AdminUserQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminUsers.users.list(query),
    queryFn: () => adminUsersApi.list(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAdminUser(id: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminUsers.users.detail(id),
    queryFn: () => adminUsersApi.detail(id),
    enabled: enabled && Boolean(id),
  });
}

export function useOrganizationUnits(query: OrganizationUnitQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminUsers.units.list(query),
    queryFn: () => adminUsersApi.units(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAdminRoles(query: StaffRoleQuery, enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminUsers.roles.list(query),
    queryFn: () => adminUsersApi.roles(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useRegistrantOwners(
  query: Pick<AdminUserQuery, 'page' | 'limit' | 'q'> = {},
  enabled = true,
) {
  return useQuery({
    queryKey: queryKeys.adminUsers.owners(query),
    queryFn: () => adminUsersApi.listRegistrantOwners(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useAdminUserMutations() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const create = useMutation({
    mutationFn: adminUsersApi.create,
    onSuccess: (res) => toast.success(`Đã tạo tài khoản ${res.data.fullName}.`),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
    gcTime: 0,
  });
  const update = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminUsersApi.update>[1] }) =>
      adminUsersApi.update(id, data),
    onSuccess: () => toast.success('Đã lưu thông tin hồ sơ người dùng.'),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const access = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminUsersApi.access>[1] }) =>
      adminUsersApi.access(id, data),
    onSuccess: () => toast.success('Đã lưu quyền và đơn vị công tác.'),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const status = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Parameters<typeof adminUsersApi.status>[1] }) =>
      adminUsersApi.status(id, data),
    onSuccess: () => toast.success('Đã lưu trạng thái hoạt động của tài khoản.'),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const resetPassword = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof adminUsersApi.resetPassword>[1];
    }) => adminUsersApi.resetPassword(id, data),
    onSuccess: () => toast.success('Đã đặt lại mật khẩu tài khoản.'),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
    gcTime: 0,
  });
  const createUnit = useMutation({
    mutationFn: adminUsersApi.createUnit,
    onSuccess: (res) => toast.success(`Đã tạo đơn vị ${res.data.name}.`),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const updateUnit = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof adminUsersApi.updateUnit>[1];
    }) => adminUsersApi.updateUnit(id, data),
    onSuccess: (res) => toast.success(`Đã cập nhật đơn vị ${res.data.name}.`),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const createRole = useMutation({
    mutationFn: adminUsersApi.createRole,
    onSuccess: (res) => toast.success(`Đã tạo vai trò ${res.data.name}.`),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const updateRole = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: Parameters<typeof adminUsersApi.updateRole>[1];
    }) => adminUsersApi.updateRole(id, data),
    onSuccess: (res) => toast.success(`Đã cập nhật vai trò ${res.data.name}.`),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });
  const deleteRole = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      adminUsersApi.deleteRole(id, reason),
    onSuccess: () => toast.success('Đã xóa vai trò tùy chỉnh.'),
    onError: (err) => toast.error(messageOf(err)),
    retry: false,
  });

  const invalidateUsers = (rolesRefetchType: 'active' | 'none' = 'active') => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers.users.all });
    void queryClient.invalidateQueries({
      queryKey: queryKeys.adminUsers.roles.all,
      refetchType: rolesRefetchType,
    });
  };
  const invalidateStaffViews = (rolesRefetchType: 'active' | 'none' = 'active') => {
    invalidateUsers(rolesRefetchType);
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.judges });
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.assignments });
    void queryClient.invalidateQueries({ queryKey: queryKeys.admin.all });
  };
  const finishRevokingSelf = (id: string, tokenRevoked = true) => {
    if (!tokenRevoked || getSession()?.user.id !== id) return false;
    setSession(null);
    queryClient.removeQueries({ queryKey: queryKeys.adminUsers.users.all });
    queryClient.removeQueries({ queryKey: queryKeys.adminUsers.units.all });
    queryClient.removeQueries({ queryKey: queryKeys.adminUsers.roles.all });
    queryClient.removeQueries({ queryKey: queryKeys.admin.all });
    queryClient.removeQueries({ queryKey: queryKeys.judge.all });
    void navigate({ to: '/login', replace: true });
    return true;
  };

  return {
    createUser: async (data: Parameters<typeof adminUsersApi.create>[0]) => {
      try {
        const result = await create.mutateAsync(data);
        invalidateStaffViews();
        return result;
      } finally {
        create.reset();
      }
    },
    updateProfile: async (id: string, data: Parameters<typeof adminUsersApi.update>[1]) => {
      const result = await update.mutateAsync({ id, data });
      invalidateStaffViews();
      if (getSession()?.user.id === id) {
        void (async () => {
          try {
            const { data: user } = await authApi.me();
            queryClient.setQueryData(queryKeys.me, user);
          } catch {
            const session = getSession();
            if (session?.user.id === id) {
              setSession({
                ...session,
                user: {
                  ...session.user,
                  fullName: result.data.fullName,
                  phone: result.data.phone,
                },
              });
            }
          }
        })();
      }
      return result;
    },
    updateAccess: async (id: string, data: Parameters<typeof adminUsersApi.access>[1]) => {
      const result = await access.mutateAsync({ id, data });
      const current = getSession();
      if (
        !finishRevokingSelf(
          id,
          staffAccessWouldRevokeSession(
            current?.user,
            result.data.roles,
            result.data.organizationUnitId,
          ),
        )
      ) {
        invalidateStaffViews();
      }
      return result;
    },
    updateStatus: async (id: string, data: Parameters<typeof adminUsersApi.status>[1]) => {
      const result = await status.mutateAsync({ id, data });
      if (!finishRevokingSelf(id, !data.isActive)) invalidateStaffViews();
      return result;
    },
    resetUserPassword: async (
      id: string,
      data: Parameters<typeof adminUsersApi.resetPassword>[1],
    ) => {
      try {
        const result = await resetPassword.mutateAsync({ id, data });
        if (!finishRevokingSelf(id)) invalidateStaffViews();
        return result;
      } finally {
        resetPassword.reset();
      }
    },
    createUnit: async (data: Parameters<typeof adminUsersApi.createUnit>[0]) => {
      const result = await createUnit.mutateAsync(data);
      invalidateUsers();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers.units.all });
      return result;
    },
    updateUnit: async (id: string, data: Parameters<typeof adminUsersApi.updateUnit>[1]) => {
      const result = await updateUnit.mutateAsync({ id, data });
      invalidateUsers();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminUsers.units.all });
      return result;
    },
    createRole: async (data: Parameters<typeof adminUsersApi.createRole>[0]) => {
      const result = await createRole.mutateAsync(data);
      invalidateStaffViews();
      return result;
    },
    updateRole: async (id: string, data: Parameters<typeof adminUsersApi.updateRole>[1]) => {
      const result = await updateRole.mutateAsync({ id, data });
      invalidateStaffViews();
      return result;
    },
    deleteRole: async (id: string, reason?: string, options?: { skipActiveRefetch?: boolean }) => {
      const result = await deleteRole.mutateAsync({ id, reason });
      invalidateStaffViews(options?.skipActiveRefetch ? 'none' : 'active');
      return result;
    },
  };
}
