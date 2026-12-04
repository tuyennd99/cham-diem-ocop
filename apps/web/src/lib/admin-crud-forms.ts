import type {
  AdminCategoryRecord,
  CreateAdminCategoryInput,
  CreateOrganizationUnitInput,
  CreateStaffRoleInput,
  OrganizationUnitRecord,
  StaffPermission,
  StaffRoleRecord,
  UpdateAdminCategoryInput,
  UpdateOrganizationUnitInput,
  UpdateStaffRoleInput,
} from '@ocop/shared';
import { planStaffRolePermissions } from '@ocop/shared';

export interface StaffRoleFormValues {
  code: string;
  name: string;
  description: string;
  order: number | undefined;
  isActive: boolean;
  permissions: StaffPermission[];
  reason: string;
}

export interface OrganizationUnitFormValues {
  code: string;
  name: string;
  description: string;
  order: number | undefined;
  isActive: boolean;
  managingAgencyId: string;
  reason: string;
}

export interface CategoryFormValues {
  name: string;
  groupName: string;
  subGroupName: string;
  description: string;
  order: number | undefined;
  isActive: boolean;
  managingAgencyIds: string[];
  reason: string;
}

export function validateRequiredText(value: string, message: string): string | undefined {
  return value.trim() ? undefined : message;
}

export function validateNonNegativeInteger(
  value: number | undefined,
  label = 'Thứ tự hiển thị',
): string | undefined {
  if (value === undefined || !Number.isInteger(value) || value < 0) {
    return `${label} phải là số nguyên lớn hơn hoặc bằng 0.`;
  }
  return undefined;
}

export function staffRoleDefaultValues(
  role: StaffRoleRecord | null,
  defaultOrder: number,
): StaffRoleFormValues {
  return {
    code: role?.code ?? '',
    name: role?.name ?? '',
    description: role?.description ?? '',
    order: role?.order ?? defaultOrder,
    isActive: role?.isActive ?? true,
    permissions: role?.permissions ? [...role.permissions] : [],
    reason: '',
  };
}

export function buildStaffRolePayload(
  values: StaffRoleFormValues,
  role: StaffRoleRecord | null,
):
  | { ok: false; message: string }
  | { ok: true; kind: 'create'; payload: CreateStaffRoleInput }
  | { ok: true; kind: 'update'; id: string; payload: UpdateStaffRoleInput } {
  const orderError = validateNonNegativeInteger(values.order);
  if (orderError) return { ok: false, message: orderError };
  const name = values.name.trim();
  if (!name) return { ok: false, message: 'Vui lòng nhập tên vai trò.' };
  const reason = values.reason.trim();
  if (!reason) {
    return {
      ok: false,
      message: role ? 'Vui lòng nhập lý do thay đổi.' : 'Vui lòng nhập lý do tạo vai trò.',
    };
  }
  const code = role ? role.code : values.code.trim().toUpperCase();
  if (!role && !code) return { ok: false, message: 'Vui lòng nhập mã vai trò.' };

  const plan = planStaffRolePermissions({
    roleCode: code,
    isSystem: role?.isSystem,
    permissions: values.permissions,
  });
  if (!plan.ok) {
    return { ok: false, message: plan.message };
  }

  const order = values.order as number;
  if (role) {
    return {
      ok: true,
      kind: 'update',
      id: role.id,
      payload: {
        name,
        description: values.description.trim() || null,
        order,
        ...(role.isSystem ? {} : { isActive: values.isActive }),
        permissions: plan.permissions,
        reason,
      },
    };
  }

  return {
    ok: true,
    kind: 'create',
    payload: {
      code,
      name,
      description: values.description.trim() || null,
      order,
      isActive: values.isActive,
      permissions: plan.permissions,
      reason,
    },
  };
}

export function organizationUnitDefaultValues(
  unit: OrganizationUnitRecord | null,
  defaultOrder: number,
): OrganizationUnitFormValues {
  return {
    code: unit?.code ?? '',
    name: unit?.name ?? '',
    description: unit?.description ?? '',
    order: unit?.order ?? defaultOrder,
    isActive: unit?.isActive ?? true,
    managingAgencyId: unit?.managingAgencyId ?? '',
    reason: '',
  };
}

export function buildOrganizationUnitPayload(
  values: OrganizationUnitFormValues,
  unit: OrganizationUnitRecord | null,
):
  | { ok: false; message: string }
  | { ok: true; kind: 'create'; payload: CreateOrganizationUnitInput }
  | { ok: true; kind: 'update'; id: string; payload: UpdateOrganizationUnitInput } {
  const orderError = validateNonNegativeInteger(values.order);
  if (orderError) return { ok: false, message: orderError };
  const name = values.name.trim();
  if (!name) return { ok: false, message: 'Vui lòng nhập tên đơn vị.' };
  const reason = values.reason.trim();
  if (!reason) {
    return {
      ok: false,
      message: unit ? 'Vui lòng nhập lý do thay đổi.' : 'Vui lòng nhập lý do tạo đơn vị.',
    };
  }
  const order = values.order as number;
  const common = {
    name,
    description: values.description.trim() || null,
    order,
    isActive: values.isActive,
    managingAgencyId: values.managingAgencyId || null,
    reason,
  };

  if (unit) {
    return { ok: true, kind: 'update', id: unit.id, payload: common };
  }

  const code = values.code.trim();
  if (!code) return { ok: false, message: 'Vui lòng nhập mã đơn vị.' };
  return {
    ok: true,
    kind: 'create',
    payload: {
      code,
      ...common,
    },
  };
}

export function categoryDefaultValues(category: AdminCategoryRecord | null): CategoryFormValues {
  return {
    name: category?.name ?? '',
    groupName: category?.groupName ?? '',
    subGroupName: category?.subGroupName ?? '',
    description: category?.description ?? '',
    order: category?.order ?? 0,
    isActive: category?.isActive ?? false,
    managingAgencyIds: (category?.managingAgencies ?? []).map((a) => a.id).sort(),
    reason: '',
  };
}

export function buildCategoryPayload(
  values: CategoryFormValues,
  category: AdminCategoryRecord | null,
):
  | { ok: false; message: string }
  | { ok: true; kind: 'create'; payload: CreateAdminCategoryInput }
  | { ok: true; kind: 'update'; id: string; payload: UpdateAdminCategoryInput } {
  const orderError = validateNonNegativeInteger(values.order);
  if (orderError) return { ok: false, message: orderError };
  const name = values.name.trim();
  if (!name) return { ok: false, message: 'Vui lòng nhập tên danh mục sản phẩm.' };
  const reason = values.reason.trim();
  if (!reason) return { ok: false, message: 'Vui lòng nhập lý do thao tác.' };
  const order = values.order as number;
  const managingAgencyIds = [...new Set(values.managingAgencyIds.filter(Boolean))];
  const groupName = values.groupName?.trim() || null;
  const subGroupName = values.subGroupName?.trim() || null;

  if (category) {
    return {
      ok: true,
      kind: 'update',
      id: category.id,
      payload: {
        name,
        groupName,
        subGroupName,
        description: values.description.trim() || null,
        order,
        isActive: values.isActive,
        managingAgencyIds,
        reason,
      },
    };
  }

  return {
    ok: true,
    kind: 'create',
    payload: {
      name,
      groupName,
      subGroupName,
      description: values.description.trim() || null,
      order,
      managingAgencyIds,
      reason,
    },
  };
}
