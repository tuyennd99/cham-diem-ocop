export type EnumValue<T extends Record<string, string>> = T[keyof T];

interface EnumCacheEntry {
  readonly values: readonly string[];
  readonly set: ReadonlySet<string>;
}

const enumCache = new WeakMap<Record<string, string>, EnumCacheEntry>();

function getEnumCacheEntry<const T extends Record<string, string>>(
  map: T,
): EnumCacheEntry {
  let entry = enumCache.get(map);
  if (!entry) {
    const values = Object.freeze(Object.values(map));
    entry = {
      values,
      set: new Set(values),
    };
    enumCache.set(map, entry);
  }
  return entry;
}

export function enumValues<const T extends Record<string, string>>(
  map: T,
): readonly EnumValue<T>[] {
  return getEnumCacheEntry(map).values as readonly EnumValue<T>[];
}

export function isEnumValue<const T extends Record<string, string>>(
  map: T,
  value: unknown,
): value is EnumValue<T> {
  return typeof value === "string" && getEnumCacheEntry(map).set.has(value);
}

export function parseEnum<const T extends Record<string, string>>(
  map: T,
  value: unknown,
): EnumValue<T> | undefined;
export function parseEnum<const T extends Record<string, string>>(
  map: T,
  value: unknown,
  fallback: EnumValue<T>,
): EnumValue<T>;
export function parseEnum<const T extends Record<string, string>>(
  map: T,
  value: unknown,
  fallback?: EnumValue<T>,
): EnumValue<T> | undefined {
  return isEnumValue(map, value) ? value : fallback;
}

export type WireInput<T> = [T] extends [never]
  ? never
  : T extends string
    ? string extends T
      ? string | Date
      : T
    : T extends number | boolean | bigint | symbol | null | undefined
      ? T
      : T extends ReadonlyArray<infer U>
        ? ReadonlyArray<WireInput<U>>
        : T extends object
          ? { [K in keyof T]: WireInput<T[K]> }
          : T;

function serializeWireValue(value: unknown, active: Set<object>): unknown {
  if (value === null || typeof value !== "object") {
    return value;
  }
  if (
    value instanceof Date ||
    Object.prototype.toString.call(value) === "[object Date]"
  ) {
    const ms = (value as Date).getTime();
    if (!Number.isFinite(ms)) {
      throw new RangeError("Invalid Date cannot be serialized to wire contract");
    }
    return (value as Date).toISOString();
  }
  if (active.has(value)) {
    throw new RangeError(
      "Circular reference cannot be serialized to wire contract",
    );
  }
  active.add(value);
  try {
    if (Array.isArray(value)) {
      return value.map((item) => serializeWireValue(item, active));
    }
    const out: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      out[key] = serializeWireValue(entry, active);
    }
    return out;
  } finally {
    active.delete(value);
  }
}

export function toWireContract<TContract>(
  input: WireInput<TContract>,
): TContract {
  return serializeWireValue(input, new Set<object>()) as TContract;
}

export const STAFF_PERMISSION = {
  ADMIN_VIEW: "ADMIN_VIEW",
  PRODUCT_REVIEW: "PRODUCT_REVIEW",
  JUDGE_ASSIGN: "JUDGE_ASSIGN",
  RESULT_PUBLISH: "RESULT_PUBLISH",
  PRODUCT_WRITE_ON_BEHALF: "PRODUCT_WRITE_ON_BEHALF",
  CATALOG_MANAGE: "CATALOG_MANAGE",
  USER_MANAGE: "USER_MANAGE",
  PRODUCT_SCORE: "PRODUCT_SCORE",
} as const;
export type StaffPermission =
  (typeof STAFF_PERMISSION)[keyof typeof STAFF_PERMISSION];

export const USER_KIND = {
  STAFF: "STAFF",
  REGISTRANT: "REGISTRANT",
} as const;
export type UserKind = (typeof USER_KIND)[keyof typeof USER_KIND];

export type WorkspaceHomePath =
  | "/admin/products"
  | "/admin/registrations"
  | "/judge"
  | "/my/products"
  | "/my/products/new"
  | "/";

export interface StaffRoleSummary {
  readonly id: string;
  readonly code: string;
  readonly name: string;
  readonly isSystem: boolean;
  readonly isActive: boolean;
  readonly permissions: readonly StaffPermission[];
}

export const STAFF_ROLE_SORT_BY = {
  ORDER: "order",
  CODE: "code",
  NAME: "name",
  IS_ACTIVE: "isActive",
  USER_COUNT: "userCount",
  CREATED_AT: "createdAt",
} as const;
export type StaffRoleSortBy =
  (typeof STAFF_ROLE_SORT_BY)[keyof typeof STAFF_ROLE_SORT_BY];

export interface StaffRoleRecord extends StaffRoleSummary {
  readonly description: string | null;
  readonly order: number;
  readonly userCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface StaffRoleQuery {
  page?: number;
  limit?: number;
  q?: string;
  isActive?: boolean;
  sortBy?: StaffRoleSortBy;
  sortDirection?: SortDirection;
}

export interface CreateStaffRoleInput {
  code: string;
  name: string;
  description?: string | null;
  permissions: StaffPermission[];
  isActive?: boolean;
  order?: number;
  reason: string;
}

export interface UpdateStaffRoleInput {
  code?: string;
  name?: string;
  description?: string | null;
  permissions?: StaffPermission[];
  isActive?: boolean;
  order?: number;
  reason: string;
}

export interface AccessSubject {
  readonly kind?: UserKind;
  readonly roles?: readonly StaffRoleSummary[] | null;
  readonly staffPermissions?: readonly StaffPermission[] | null;
}

export interface AccessProfile {
  readonly authenticated: boolean;
  readonly kind: UserKind | null;
  readonly isRegistrant: boolean;
  readonly isStaff: boolean;
  readonly roles: readonly StaffRoleSummary[];
  readonly permissions: readonly StaffPermission[];
  readonly can: (permission: StaffPermission) => boolean;
  readonly canAny: (permissions: readonly StaffPermission[]) => boolean;
  readonly canAll: (permissions: readonly StaffPermission[]) => boolean;
  readonly homePath: WorkspaceHomePath;
  readonly scopeKey: string;
}

const ADMIN_WORKSPACE_PERMISSIONS: readonly StaffPermission[] = [
  STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
  STAFF_PERMISSION.CATALOG_MANAGE,
  STAFF_PERMISSION.USER_MANAGE,
];

const CHAIR_WORKSPACE_PERMISSIONS: readonly StaffPermission[] = [
  STAFF_PERMISSION.ADMIN_VIEW,
  STAFF_PERMISSION.PRODUCT_REVIEW,
  STAFF_PERMISSION.JUDGE_ASSIGN,
  STAFF_PERMISSION.RESULT_PUBLISH,
];

function normalizeStaffPermissions(
  permissions: readonly unknown[] | null | undefined,
): StaffPermission[] {
  if (!Array.isArray(permissions) || permissions.length === 0) return [];
  const present = new Set<StaffPermission>();
  for (const permission of permissions) {
    if (isEnumValue(STAFF_PERMISSION, permission)) {
      present.add(permission);
    }
  }
  return enumValues(STAFF_PERMISSION).filter((permission) =>
    present.has(permission),
  );
}

export function accessOf(
  subject: AccessSubject | null | undefined,
  options?: { readonly registrantHome?: "/my/products" | "/my/products/new" },
): AccessProfile {
  const hasIdentity =
    subject !== null &&
    subject !== undefined &&
    (subject.kind !== undefined ||
      subject.roles !== undefined && subject.roles !== null ||
      subject.staffPermissions !== undefined &&
        subject.staffPermissions !== null);

  if (!hasIdentity) {
    return {
      authenticated: false,
      kind: null,
      isRegistrant: false,
      isStaff: false,
      roles: Object.freeze([]),
      permissions: Object.freeze([]),
      can: () => false,
      canAny: () => false,
      canAll: () => false,
      homePath: "/",
      scopeKey: "anon",
    };
  }

  const kind: UserKind = subject.kind ?? USER_KIND.STAFF;
  if (kind === USER_KIND.REGISTRANT) {
    return {
      authenticated: true,
      kind: USER_KIND.REGISTRANT,
      isRegistrant: true,
      isStaff: false,
      roles: Object.freeze([]),
      permissions: Object.freeze([]),
      can: () => false,
      canAny: () => false,
      canAll: () => false,
      homePath: options?.registrantHome ?? "/my/products",
      scopeKey: USER_KIND.REGISTRANT,
    };
  }

  const activeRoles = Array.isArray(subject.roles)
    ? subject.roles
        .filter((role) => role.isActive)
        .map((role) => ({
          ...role,
          permissions: Object.freeze(
            normalizeStaffPermissions(role.permissions),
          ),
        }))
    : [];

  const permissions = Object.freeze(
    Array.isArray(subject.roles)
      ? normalizeStaffPermissions(activeRoles.flatMap((role) => role.permissions))
      : normalizeStaffPermissions(subject.staffPermissions),
  );
  const permissionSet = new Set<StaffPermission>(permissions);

  const can = (permission: StaffPermission): boolean =>
    permissionSet.has(permission);
  const canAny = (required: readonly StaffPermission[]): boolean =>
    required.some((permission) => permissionSet.has(permission));
  const canAll = (required: readonly StaffPermission[]): boolean =>
    required.every((permission) => permissionSet.has(permission));

  let homePath: WorkspaceHomePath = "/";
  if (canAny(ADMIN_WORKSPACE_PERMISSIONS)) {
    homePath = "/admin/products";
  } else if (can(STAFF_PERMISSION.PRODUCT_SCORE)) {
    homePath = "/judge";
  } else if (canAny(CHAIR_WORKSPACE_PERMISSIONS)) {
    homePath = "/admin/registrations";
  }

  const roleKey = activeRoles
    .map((role) => role.id)
    .sort()
    .join(",");
  const scopeKey = `${USER_KIND.STAFF}|roles:${roleKey}|perms:${permissions.join(",")}`;

  return {
    authenticated: true,
    kind: USER_KIND.STAFF,
    isRegistrant: false,
    isStaff: true,
    roles: Object.freeze(activeRoles),
    permissions,
    can,
    canAny,
    canAll,
    homePath,
    scopeKey,
  };
}

export function satisfiesAccess(
  subject: AccessSubject | null | undefined,
  requirement: {
    readonly kind?: UserKind;
    readonly allPermissions?: readonly StaffPermission[];
    readonly anyPermission?: readonly StaffPermission[];
  },
): boolean {
  const profile = accessOf(subject);
  if (!profile.authenticated) return false;
  if (requirement.kind !== undefined && profile.kind !== requirement.kind) {
    return false;
  }
  if (
    requirement.allPermissions &&
    requirement.allPermissions.length > 0 &&
    !profile.canAll(requirement.allPermissions)
  ) {
    return false;
  }
  if (
    requirement.anyPermission &&
    requirement.anyPermission.length > 0 &&
    !profile.canAny(requirement.anyPermission)
  ) {
    return false;
  }
  return true;
}

export function planStaffRolePermissions(input: {
  readonly roleCode?: string;
  readonly isSystem?: boolean;
  readonly permissions: readonly StaffPermission[];
}):
  | { readonly ok: true; readonly permissions: StaffPermission[] }
  | {
      readonly ok: false;
      readonly code: "EMPTY_PERMISSIONS" | "ADMIN_REQUIRED_PERMISSIONS";
      readonly message: string;
    } {
  const permissions = normalizeStaffPermissions(input.permissions);
  if (permissions.length === 0) {
    return {
      ok: false,
      code: "EMPTY_PERMISSIONS",
      message: "Vai trò nội bộ phải có ít nhất một quyền.",
    };
  }
  if (input.roleCode?.trim().toUpperCase() === "ADMIN") {
    if (
      !permissions.includes(STAFF_PERMISSION.USER_MANAGE) ||
      !permissions.includes(STAFF_PERMISSION.ADMIN_VIEW)
    ) {
      return {
        ok: false,
        code: "ADMIN_REQUIRED_PERMISSIONS",
        message:
          "Vai trò Quản trị (ADMIN) luôn phải giữ tối thiểu quyền USER_MANAGE và ADMIN_VIEW.",
      };
    }
  }
  return { ok: true, permissions };
}

export interface ManagingAgencySummary {
  id: string;
  code: string;
  name: string;
  order?: number;
  isActive?: boolean;
}

export interface OrganizationUnitSummary {
  id: string;
  code: string;
  name: string;
  managingAgencyId?: string | null;
  managingAgency?: ManagingAgencySummary | null;
}

export interface OrganizationUnitRecord extends OrganizationUnitSummary {
  description: string | null;
  order: number;
  isActive: boolean;
  managingAgencyId: string | null;
  managingAgency: ManagingAgencySummary | null;
  createdAt: string;
  updatedAt: string;
}

export const ORGANIZATION_UNIT_SORT_BY = {
  ORDER: "order",
  CODE: "code",
  NAME: "name",
  MANAGING_AGENCY: "managingAgency",
  DESCRIPTION: "description",
  IS_ACTIVE: "isActive",
} as const;
export type OrganizationUnitSortBy =
  (typeof ORGANIZATION_UNIT_SORT_BY)[keyof typeof ORGANIZATION_UNIT_SORT_BY];

export interface OrganizationUnitQuery {
  page?: number;
  limit?: number;
  q?: string;
  isActive?: boolean;
  managingAgencyId?: string;
  sortBy?: OrganizationUnitSortBy;
  sortDirection?: SortDirection;
}

export interface CreateOrganizationUnitInput {
  code: string;
  name: string;
  description?: string | null;
  order: number;
  isActive: boolean;
  managingAgencyId?: string | null;
  reason: string;
}

export interface UpdateOrganizationUnitInput {
  name?: string;
  description?: string | null;
  order?: number;
  isActive?: boolean;
  managingAgencyId?: string | null;
  reason: string;
}

export interface AdminUserRecord {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  kind: UserKind;
  roles: StaffRoleSummary[];
  staffPermissions: StaffPermission[];
  organizationUnitId: string | null;
  organizationUnit: OrganizationUnitSummary | null;
  verified: boolean;
  isActive: boolean;
  createdAt: string;
}

export const ADMIN_USER_SORT_BY = {
  CREATED_AT: "createdAt",
  FULL_NAME: "fullName",
  EMAIL: "email",
  UNIT: "unit",
  VERIFIED: "verified",
  IS_ACTIVE: "isActive",
} as const;
export type AdminUserSortBy =
  (typeof ADMIN_USER_SORT_BY)[keyof typeof ADMIN_USER_SORT_BY];

export interface AdminUserQuery {
  page?: number;
  limit?: number;
  q?: string;
  permission?: StaffPermission;
  roleId?: string;
  organizationUnitId?: string;
  isActive?: boolean;
  verified?: boolean;
  kind?: UserKind;
  sortBy?: AdminUserSortBy;
  sortDirection?: SortDirection;
}

export interface CreateAdminUserInput {
  email: string;
  fullName: string;
  phone?: string | null;
  password: string;
  organizationUnitId: string;
  roleIds: string[];
  reason: string;
}

export interface UpdateAdminUserStaffAccessInput {
  roleIds: string[];
  organizationUnitId: string | null;
  isActive?: boolean;
  reason: string;
}

export interface UpdateAdminUserProfileInput {
  fullName?: string;
  phone?: string | null;
  reason: string;
}

export interface UpdateAdminUserStatusInput {
  isActive: boolean;
  reason: string;
}

export interface ResetAdminUserPasswordInput {
  password: string;
  reason: string;
}

export interface LocalityRecord {
  id: string;
  code: string;
  eventName: string;
  name: string;
  provinceName: string;
  effectiveFrom: string | null;
  effectiveTo: string | null;
  registrationFrom: string | null;
  registrationTo: string | null;
  isActive: boolean;
}

export const LOCALITY_SORT_BY = {
  CODE: "code",
  EVENT_NAME: "eventName",
  NAME: "name",
  PROVINCE_NAME: "provinceName",
  EFFECTIVE_RANGE: "effectiveRange",
  REGISTRATION_RANGE: "registrationRange",
  IS_ACTIVE: "isActive",
} as const;
export type LocalitySortBy =
  (typeof LOCALITY_SORT_BY)[keyof typeof LOCALITY_SORT_BY];

export interface LocalityQuery {
  page?: number;
  limit?: number;
  q?: string;
  provinceName?: string;
  isActive?: boolean;
  sortBy?: LocalitySortBy;
  sortDirection?: SortDirection;
}

export type PublicLocalityQuery = Omit<LocalityQuery, "isActive">;

export interface CreateLocalityInput {
  code?: string;
  eventName?: string;
  name: string;
  provinceName: string;
  effectiveFrom: string;
  effectiveTo: string;
  registrationFrom?: string | null;
  registrationTo?: string | null;
  isActive: boolean;
  reason: string;
}

export interface UpdateLocalityInput {
  eventName?: string;
  name?: string;
  provinceName?: string;
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  registrationFrom?: string | null;
  registrationTo?: string | null;
  isActive?: boolean;
  reason: string;
}

export interface AdminCriteriaSetSummary {
  id: string;
  name: string | null;
  source: string | null;
  version: string;
  sourceHash: string | null;
  isActive: boolean;
  maxScore: number;
  criterionCount: number;
}

export interface CatalogSubCriterion extends SubCriterion {
  code: string;
}

export interface CatalogCriterion extends Omit<Criterion, "subCriteria"> {
  sectionCode: string;
  sectionName: string;
  subCriteria: CatalogSubCriterion[];
}

export interface AdminCategoryRecord {
  id: string;
  name: string;
  groupName: string | null;
  subGroupName: string | null;
  description: string | null;
  order: number;
  isActive: boolean;
  referenceCount: number;
  submittedReferenceCount: number;
  criteriaSet: AdminCriteriaSetSummary | null;
  managingAgencies?: ManagingAgencySummary[];
}

export interface AdminCategoryDetail extends Omit<
  AdminCategoryRecord,
  "criteriaSet"
> {
  criteriaSet:
    | (AdminCriteriaSetSummary & { criteria: CatalogCriterion[] })
    | null;
  managingAgencies?: ManagingAgencySummary[];
}

export const ADMIN_CATEGORY_SORT_BY = {
  ORDER: "order",
  NAME: "name",
  CRITERIA_SET: "criteriaSet",
  REFERENCE_COUNT: "referenceCount",
  IS_ACTIVE: "isActive",
} as const;
export type AdminCategorySortBy =
  (typeof ADMIN_CATEGORY_SORT_BY)[keyof typeof ADMIN_CATEGORY_SORT_BY];

export interface AdminCategoryQuery {
  page?: number;
  limit?: number;
  q?: string;
  isActive?: boolean;
  managingAgencyId?: string;
  sortBy?: AdminCategorySortBy;
  sortDirection?: SortDirection;
}

export interface CreateAdminCategoryInput {
  name: string;
  groupName?: string | null;
  subGroupName?: string | null;
  description?: string | null;
  order?: number;
  managingAgencyIds?: string[];
  reason: string;
}

export interface UpdateAdminCategoryInput {
  name?: string;
  groupName?: string | null;
  subGroupName?: string | null;
  description?: string | null;
  order?: number;
  isActive?: boolean;
  managingAgencyIds?: string[];
  reason: string;
}

export const PRODUCT_CODE_PREFIX = "OCOP-";
export const PRODUCT_CODE_MIN_DIGITS = 6;
export const DATE_FORMAT = "dd/MM/yyyy";
export const DATE_TIME_FORMAT = "dd/MM/yyyy HH:mm:ss";

const VN_OFFSET_MS = 7 * 60 * 60 * 1000;
const DATE_ONLY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function formatUtcDatePattern(utcDate: Date, pattern: string): string {
  const tokens: Record<string, string> = {
    yyyy: String(utcDate.getUTCFullYear()),
    MM: String(utcDate.getUTCMonth() + 1).padStart(2, "0"),
    dd: String(utcDate.getUTCDate()).padStart(2, "0"),
    HH: String(utcDate.getUTCHours()).padStart(2, "0"),
    mm: String(utcDate.getUTCMinutes()).padStart(2, "0"),
    ss: String(utcDate.getUTCSeconds()).padStart(2, "0"),
  };
  return pattern.replace(/yyyy|MM|dd|HH|mm|ss/g, (token) => tokens[token]);
}

/**
 * Format a calendar date or ISO timestamp in Asia/Ho_Chi_Minh (+07:00).
 */
export function formatDate(
  value: string | Date | null | undefined,
  pattern: string = DATE_FORMAT,
): string {
  if (!value) return "";
  if (typeof value === "string") {
    const dayMatch = DATE_ONLY_RE.exec(value);
    if (dayMatch) {
      const year = Number(dayMatch[1]);
      const month = Number(dayMatch[2]);
      const day = Number(dayMatch[3]);
      const dt = new Date(Date.UTC(year, month - 1, day));
      if (
        dt.getUTCFullYear() !== year ||
        dt.getUTCMonth() !== month - 1 ||
        dt.getUTCDate() !== day
      ) {
        return "";
      }
      return formatUtcDatePattern(dt, pattern);
    }
  }
  const ms = value instanceof Date ? value.getTime() : Date.parse(value);
  if (!Number.isFinite(ms)) return "";
  return formatUtcDatePattern(new Date(ms + VN_OFFSET_MS), pattern);
}

/**
 * Format a timestamp with time in Asia/Ho_Chi_Minh (+07:00).
 */
export function formatDateTime(
  value: string | Date | null | undefined,
  pattern: string = DATE_TIME_FORMAT,
): string {
  return formatDate(value, pattern);
}

export function formatProductCode(
  codeNumber: number | null | undefined,
): string {
  if (
    typeof codeNumber !== "number" ||
    !Number.isInteger(codeNumber) ||
    codeNumber < 1
  ) {
    return "";
  }
  return `${PRODUCT_CODE_PREFIX}${String(codeNumber).padStart(PRODUCT_CODE_MIN_DIGITS, "0")}`;
}

export const PRODUCT_STATUS = {
  DRAFT: "DRAFT",
  SUBMITTED: "SUBMITTED",
  RETURNED: "RETURNED",
  APPROVED: "APPROVED",
  SCORING: "SCORING",
  COMPLETED: "COMPLETED",
} as const;
export type ProductStatus =
  (typeof PRODUCT_STATUS)[keyof typeof PRODUCT_STATUS];

export const SEO_ELIGIBLE_PRODUCT_STATUSES = [
  PRODUCT_STATUS.APPROVED,
  PRODUCT_STATUS.SCORING,
  PRODUCT_STATUS.COMPLETED,
] as const;
export type SeoEligibleProductStatus =
  (typeof SEO_ELIGIBLE_PRODUCT_STATUSES)[number];

export function isSeoEligibleProduct(
  product:
    | {
        status?: string | null;
        approvedAt?: string | Date | null;
      }
    | null
    | undefined,
): boolean {
  if (!product) return false;
  const hasApprovedAt =
    product.approvedAt !== null &&
    product.approvedAt !== undefined &&
    String(product.approvedAt).trim().length > 0;
  return (
    hasApprovedAt &&
    (SEO_ELIGIBLE_PRODUCT_STATUSES as readonly string[]).includes(
      product.status ?? "",
    )
  );
}

export const PRODUCT_PUBLICATION_STATE = {
  UNPUBLISHED: "UNPUBLISHED",
  PUBLISHED: "PUBLISHED",
  UPDATING: "UPDATING",
} as const;
export type ProductPublicationState =
  (typeof PRODUCT_PUBLICATION_STATE)[keyof typeof PRODUCT_PUBLICATION_STATE];

export const PRODUCT_REGISTRATION_TYPE = {
  FIRST: "FIRST",
  UPGRADE: "UPGRADE",
  REASSESSMENT: "REASSESSMENT",
} as const;

export const productRegistrationTypes = [
  PRODUCT_REGISTRATION_TYPE.FIRST,
  PRODUCT_REGISTRATION_TYPE.UPGRADE,
  PRODUCT_REGISTRATION_TYPE.REASSESSMENT,
] as const;
export type ProductRegistrationType = (typeof productRegistrationTypes)[number];

export const ATTACHMENT_TYPE = {
  IMAGE: "IMAGE",
  EVIDENCE: "EVIDENCE",
} as const;
export type AttachmentType =
  (typeof ATTACHMENT_TYPE)[keyof typeof ATTACHMENT_TYPE];

export const PRODUCT_DATE_BASIS = {
  SUBMITTED_AT: "submittedAt",
  COMPLETED_AT: "completedAt",
} as const;
export type ProductDateBasis =
  (typeof PRODUCT_DATE_BASIS)[keyof typeof PRODUCT_DATE_BASIS];

export const PRODUCT_SORT_BY = {
  SUBMITTED_AT: "submittedAt",
  NAME: "name",
  FINAL_SCORE: "finalScore",
} as const;
export type ProductSortBy =
  (typeof PRODUCT_SORT_BY)[keyof typeof PRODUCT_SORT_BY];

export const SORT_DIRECTION = {
  ASC: "asc",
  DESC: "desc",
} as const;
export type SortDirection =
  (typeof SORT_DIRECTION)[keyof typeof SORT_DIRECTION];

export interface ProductApplicationForm {
  entityName: string;
  representativeName: string;
  representativeTitle: string;
  contactAddress: string;
  provinceName: string;
  localityName?: string;
  localityCode?: string;
  phone?: string;
  email?: string;
  registrationType: ProductRegistrationType;
  sampleQuantity: number;
  assessmentYear: number;
  declarationAccepted: boolean;
}

export interface RegistrationSnapshotV1 {
  version: 1;
  submittedAt: string;
  product: { id: string; name: string; description: string | null };
  registrant: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  category: {
    id: string;
    name: string;
    classificationGroup: string;
    classificationSubgroup: string | null;
    group: { id: string; code: string; name: string };
  };
  locality: {
    id: string;
    code: string;
    name: string;
    provinceName: string;
  };
  formData: ProductApplicationForm;
}

export interface RegistrationSnapshotV2 extends Omit<
  RegistrationSnapshotV1,
  "version" | "category" | "product"
> {
  version: 2;
  product: {
    id: string;
    codeNumber?: number;
    code?: string;
    name: string;
    description: string | null;
  };
  category: {
    id: string;
    name: string;
    groupName?: string | null;
    subGroupName?: string | null;
  };
}

export type RegistrationSnapshot =
  | RegistrationSnapshotV1
  | RegistrationSnapshotV2;

export interface ProductCategory {
  id: string;
  name: string;
  groupName?: string | null;
  subGroupName?: string | null;
  managingAgencies?: ManagingAgencySummary[];
}

export interface ApprovalJudgeCandidate {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  organizationUnitId: string | null;
  organizationUnit: OrganizationUnitSummary | null;
  isRecommended: boolean;
}

export interface ProductAttachment {
  id: string;
  fileName: string;
  type?: "IMAGE" | "EVIDENCE";
  createdAt?: string;
}

export interface Product {
  id: string;
  codeNumber?: number;
  code?: string;
  name: string;
  description: string | null;
  status: ProductStatus;
  finalScore?: number | null;
  starRating?: number | null;
  publicationState?: ProductPublicationState;
  publishedFinalScore?: number | null;
  publishedStarRating?: number | null;
  publishedAt?: string | null;
  returnReason?: string | null;
  returnedAt?: string | null;
  approvedAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  submittedAt?: string | null;
  formData?: Record<string, unknown>;
  category: ProductCategory;
  attachments: ProductAttachment[];
}

export interface AdminProductQuery {
  page?: number;
  limit?: number;
  q?: string;
  categoryId?: string;
  registrantId?: string;
  registrantQ?: string;
  localityId?: string;
  unmappedLocality?: boolean;
  status?: ProductStatus;
  registrationType?: ProductRegistrationType;
  assessmentYear?: number;
  dateBasis?: "submittedAt" | "completedAt";
  from?: string;
  toExclusive?: string;
  starRating?: 1 | 2 | 3 | 4 | 5;
  sortBy?: "submittedAt" | "name" | "finalScore";
  sortDirection?: "asc" | "desc";
}

export type MyProductQuery = Omit<
  AdminProductQuery,
  "registrantId" | "registrantQ" | "localityId" | "unmappedLocality"
>;

export interface PaginatedMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export type MyProductStatusCounts = Record<ProductStatus, number> & {
  total: number;
};

export interface MyProductsPaginatedMeta extends PaginatedMeta {
  statusCounts: MyProductStatusCounts;
}

export type AdminProductCategory = ProductCategory;

export interface ProductJudgeAssignmentRecord {
  id: string;
  productId: string;
  judgeId: string;
  managingAgencyId: string | null;
  managingAgency: ManagingAgencySummary | null;
  organizationUnitId: string | null;
  organizationUnitName: string | null;
  isManual: boolean;
  mustSubmitToComplete: boolean;
  isActive: boolean;
  assignedAt: string;
  assignedBy: { id: string; fullName: string } | null;
  removedAt: string | null;
  removedBy: { id: string; fullName: string } | null;
  removeReason: string | null;
  judge: {
    id: string;
    fullName: string;
    email: string;
    isActive: boolean;
    organizationUnit: OrganizationUnitSummary | null;
  };
  evaluation: {
    id: string;
    status: EvaluationRecordStatus;
    previousStatus: EvaluationRecordStatus | null;
    total: number | null;
    submittedAt: string | null;
    reopenedAt: string | null;
  } | null;
}

export interface ProductAgencyCoverageItem {
  agency: ManagingAgencySummary;
  activeJudgeCount: number;
  submittedCount: number;
  hasMissingJudges: boolean;
}

export interface ProductResultHistoryItem {
  id: string;
  action: string;
  finalScore: number | null;
  starRating: number | null;
  isCurrent: boolean;
  actor: { id: string; fullName: string } | null;
  reason: string | null;
  createdAt: string;
}

export interface AdminProductListItem {
  id: string;
  codeNumber?: number;
  code?: string;
  name: string;
  description: string | null;
  status: ProductStatus;
  finalScore: number | null;
  starRating: number | null;
  publicationState?: ProductPublicationState;
  publishedFinalScore?: number | null;
  publishedStarRating?: number | null;
  publishedAt?: string | null;
  returnReason?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  submittedAt: string | null;
  completedAt: string | null;
  localityId: string | null;
  formData: Partial<ProductApplicationForm>;
  category: AdminProductCategory;
  registrant: { id: string; fullName: string; email: string };
  locality: Pick<
    LocalityRecord,
    "id" | "code" | "name" | "provinceName"
  > | null;
  attachments: ProductAttachment[];
  assignedJudgeCount?: number;
  missingAgencyNames?: string[];
}

export interface AdminProductDetail extends Omit<
  AdminProductListItem,
  "registrant"
> {
  registrationSnapshot: RegistrationSnapshot | null;
  registrant: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  createdBy: { id: string; fullName: string } | null;
  approvedBy?: { id: string; fullName: string } | null;
  returnedBy?: { id: string; fullName: string } | null;
  publishedBy?: { id: string; fullName: string } | null;
  judgeAssignments?: ProductJudgeAssignmentRecord[];
  agencyCoverage?: ProductAgencyCoverageItem[];
  missingAgencyNames?: string[];
  resultHistory?: ProductResultHistoryItem[];
  hasReopenedCurrentResult?: boolean;
  historyHasMore?: { status: boolean; result: boolean };
  statusEvents: {
    fromStatus: ProductStatus | null;
    toStatus: ProductStatus;
    sequence: number;
    actorId: string | null;
    actor?: { id: string; fullName: string } | null;
    reason: string | null;
    createdAt: string;
  }[];
}

export interface ScoreOption {
  id: string;
  label: string;
  points: number;
}

export interface SubCriterion {
  id: string;
  code?: string;
  content: string;
  order: number;
  options: ScoreOption[];
}

export interface Criterion {
  id: string;
  code: string;
  name: string;
  sectionCode?: string;
  sectionName?: string;
  maxScore: number;
  order: number;
  subCriteria: SubCriterion[];
}

export interface EvaluationScore {
  subCriterionId: string;
  optionId: string;
  note?: string | null;
}

export interface Evaluation {
  id: string | null;
  status: string;
  total: number | null;
  scores: EvaluationScore[];
  versionToken?: string;
  isAssignmentRemoved?: boolean;
}

export const ADMIN_CRITERIA_SET_SORT_BY = {
  CATEGORY_NAME: "categoryName",
  SOURCE: "source",
  CRITERION_COUNT: "criterionCount",
  MAX_SCORE: "maxScore",
} as const;
export type AdminCriteriaSetSortBy =
  (typeof ADMIN_CRITERIA_SET_SORT_BY)[keyof typeof ADMIN_CRITERIA_SET_SORT_BY];

export interface AdminCriteriaSetQuery {
  page?: number;
  limit?: number;
  q?: string;
  categoryId?: string;
  isActive?: boolean;
  sortBy?: AdminCriteriaSetSortBy;
  sortDirection?: SortDirection;
}

export interface AdminCriteriaSetRecord {
  id: string;
  categoryId: string;
  categoryName: string;
  name: string | null;
  source: string | null;
  version: string;
  sourceHash: string | null;
  isActive: boolean;
  criterionCount: number;
  maxScore: number;
}

export interface AdminCriteriaSetDetail extends AdminCriteriaSetRecord {
  criteria: CatalogCriterion[];
}

export const EVALUATION_STATUS = {
  IN_PROGRESS: "IN_PROGRESS",
  SUBMITTED: "SUBMITTED",
  EXCLUDED: "EXCLUDED",
} as const;
export type EvaluationRecordStatus =
  (typeof EVALUATION_STATUS)[keyof typeof EVALUATION_STATUS];

export const ADMIN_EVALUATION_SORT_BY = {
  PRODUCT: "product",
  JUDGE: "judge",
  SCOPE: "scope",
  STATUS: "status",
  SUBMITTED_AT: "submittedAt",
  TOTAL: "total",
} as const;
export type AdminEvaluationSortBy =
  (typeof ADMIN_EVALUATION_SORT_BY)[keyof typeof ADMIN_EVALUATION_SORT_BY];

export interface AdminEvaluationQuery {
  page?: number;
  limit?: number;
  q?: string;
  productId?: string;
  categoryId?: string;
  judgeId?: string;
  status?: EvaluationRecordStatus;
  sortBy?: AdminEvaluationSortBy;
  sortDirection?: SortDirection;
}

export const JUDGE_QUEUE_SORT_BY = {
  UPDATED_AT: "updatedAt",
  NAME: "name",
  CATEGORY: "category",
  STATUS: "status",
  EVAL_STATUS: "evalStatus",
  TOTAL_SCORE: "totalScore",
  ATTACHMENTS: "attachments",
} as const;
export type JudgeQueueSortBy =
  (typeof JUDGE_QUEUE_SORT_BY)[keyof typeof JUDGE_QUEUE_SORT_BY];

export interface JudgeQueueQuery {
  page?: number;
  limit?: number;
  q?: string;
  categoryId?: string;
  evaluationStatus?: EvaluationRecordStatus;
  sortBy?: JudgeQueueSortBy;
  sortDirection?: SortDirection;
}

export interface JudgeQueueCounts {
  total: number;
  open: number;
  submitted: number;
  excluded: number;
}

export interface JudgeQueueMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  counts?: JudgeQueueCounts;
}

export interface AdminEvaluationRecord {
  id: string;
  status: EvaluationRecordStatus;
  total: number | null;
  scopeMaxScore: number;
  assignedCriterionCount: number;
  totalCriterionCount: number;
  isPartialScope: boolean;
  submittedAt: string | null;
  updatedAt: string;
  product: {
    id: string;
    codeNumber?: number;
    code?: string;
    name: string;
    status: ProductStatus;
    categoryId: string;
    categoryName: string;
  };
  judge: {
    id: string;
    fullName: string;
    email: string;
    organizationUnitName: string | null;
  };
}

export interface CriteriaPrintProductHeader {
  id: string;
  codeNumber?: number;
  code?: string;
  codeFromCurrentProduct?: boolean;
  name: string;
  categoryId?: string;
  categoryName: string;
  entityName: string | null;
  phone?: string | null;
  contactAddress?: string | null;
  provinceName?: string | null;
  localityName?: string | null;
  localityCode?: string | null;
  assessmentYear?: number | null;
}

export interface BlankCriteriaPrintData {
  kind: "BLANK_CRITERIA";
  generatedAt: string;
  criteriaSet: AdminCriteriaSetDetail;
  product?: CriteriaPrintProductHeader;
}

export interface EvaluationPrintSubCriterionRow {
  subCriterionId: string;
  code: string;
  content: string;
  maxPoints: number;
  selectedOptionId: string | null;
  selectedLabel: string | null;
  points: number | null;
  note: string | null;
  options: ScoreOption[];
}

export interface EvaluationPrintCriterionRow {
  criterionId: string;
  code: string;
  name: string;
  sectionCode: string;
  sectionName: string;
  maxScore: number;
  inScope: boolean;
  subCriteria: EvaluationPrintSubCriterionRow[];
}

export interface EvaluationPrintData {
  kind: "EVALUATION";
  generatedAt: string;
  evaluationId: string | null;
  status: EvaluationRecordStatus;
  isDraft: boolean;
  provenance: "SNAPSHOT_V1" | "SNAPSHOT_V2" | "PRE_UPGRADE" | "LIVE_DRAFT";
  historicalValuesVerified: boolean;
  submittedAt: string | null;
  product: CriteriaPrintProductHeader;
  judge: {
    id: string;
    fullName: string;
    organizationUnitName: string | null;
  };
  criteriaSet: {
    id: string;
    categoryId?: string;
    name: string | null;
    source: string | null;
    version: string | null;
    sourceHash: string | null;
  };
  isPartialScope: boolean;
  total: number;
  scopeMaxScore: number;
  criteria: EvaluationPrintCriterionRow[];
}

export interface ProductResultsPrintEvaluationRow {
  id: string;
  judgeId: string;
  judgeName: string;
  organizationUnitName: string | null;
  status: EvaluationRecordStatus;
  submittedAt: string | null;
  isPartialScope: boolean;
  total: number | null;
  scopeMaxScore: number;
  criterionScores: Record<string, number | null>;
}

export interface ProductResultsPrintCriterionSummary {
  criterionId: string;
  code: string;
  name: string;
  maxScore: number;
  averageScore: number | null;
}

export interface ProductResultsPrintData {
  kind: "PRODUCT_RESULTS";
  generatedAt: string;
  product: {
    id: string;
    codeNumber?: number;
    code?: string;
    codeFromCurrentProduct?: boolean;
    name: string;
    status: ProductStatus;
    submittedAt: string | null;
    completedAt: string | null;
    entityName: string | null;
    localityName: string | null;
    provinceName: string | null;
    categoryName: string;
    finalScore: number | null;
    starRating: number | null;
    starLabel: string | null;
    publicationState?: ProductPublicationState;
  };
  criteriaSet: {
    id: string;
    name: string | null;
    source: string | null;
    version: string;
  } | null;
  evaluations: ProductResultsPrintEvaluationRow[];
  criteriaSummary: ProductResultsPrintCriterionSummary[];
}

export interface RegistrationPrintData {
  kind: "REGISTRATION";
  generatedAt: string;
  isDraft: boolean;
  hasSubmissionSnapshot: boolean;
  product: {
    id: string;
    codeNumber?: number;
    code?: string;
    codeFromCurrentProduct?: boolean;
    name: string;
    description: string | null;
    status: ProductStatus;
    submittedAt: string | null;
    createdAt: string;
  };
  registrant: {
    id: string;
    fullName: string;
    email: string;
    phone: string | null;
  };
  category: {
    id: string;
    name: string;
    classification: string[];
  };
  locality: {
    id: string;
    code: string;
    name: string;
    provinceName: string;
  } | null;
  formData: Partial<ProductApplicationForm>;
  attachments: ProductAttachment[];
}

export const REPORT_GROUP_BY = {
  MONTH: "month",
  YEAR: "year",
  LOCALITY: "locality",
  CATEGORY: "category",
} as const;

export const reportGroupByValues = [
  REPORT_GROUP_BY.MONTH,
  REPORT_GROUP_BY.YEAR,
  REPORT_GROUP_BY.LOCALITY,
  REPORT_GROUP_BY.CATEGORY,
] as const;
export type ReportGroupBy = (typeof reportGroupByValues)[number];

export const COMPARISON_NOTE = {
  OK: "OK",
  NO_PRIOR_DATA: "NO_PRIOR_DATA",
  INSUFFICIENT_HISTORY: "INSUFFICIENT_HISTORY",
} as const;
export type ComparisonNote =
  (typeof COMPARISON_NOTE)[keyof typeof COMPARISON_NOTE];

export const KPI_AVAILABILITY = {
  AVAILABLE: "AVAILABLE",
  NO_PRIOR_DATA: "NO_PRIOR_DATA",
  INSUFFICIENT_HISTORY: "INSUFFICIENT_HISTORY",
} as const;
export type KpiAvailability =
  (typeof KPI_AVAILABILITY)[keyof typeof KPI_AVAILABILITY];

export const KPI_UNIT = {
  COUNT: "COUNT",
  PERCENT: "PERCENT",
} as const;
export type KpiUnit = (typeof KPI_UNIT)[keyof typeof KPI_UNIT];

export const DASHBOARD_KPI_ID = {
  REGISTERED_IN_PERIOD: "registeredInPeriod",
  COMPLETED_IN_PERIOD: "completedInPeriod",
  PASSED_IN_PERIOD: "passedInPeriod",
  FAILED_IN_PERIOD: "failedInPeriod",
  PASS_RATE_IN_PERIOD: "passRateInPeriod",
  FIVE_STAR_IN_PERIOD: "fiveStarInPeriod",
  OPEN_BACKLOG_AT_AS_OF: "openBacklogAtAsOf",
  UNDER_ASSIGNED_BACKLOG_AT_AS_OF: "underAssignedBacklogAtAsOf",
} as const;

export interface AdminReportFilterQuery {
  year?: number;
  month?: number;
  localityId?: string;
  categoryId?: string;
  registrationType?: ProductRegistrationType;
  assessmentYear?: number;
}

export interface AdminDashboardQuery extends AdminReportFilterQuery {
  queuePage?: number;
  queueSearch?: string;
  judgePage?: number;
  judgeSearch?: string;
}

export interface AdminReportQuery extends AdminReportFilterQuery {
  groupBy?: ReportGroupBy;
}

export interface ReportPeriodMetadata {
  timezone: "Asia/Ho_Chi_Minh";
  year: number;
  month: number | null;
  label: string;
  from: string;
  toExclusive: string;
  asOf: string;
  generatedAt: string;
  isPartialPeriod: boolean;
  previousPeriod: {
    label: string;
    from: string;
    toExclusive: string;
    comparisonToExclusive: string;
    asOf: string;
  };
  historyAvailableFrom: string | null;
}

export interface ReportDataQuality {
  unmappedLocalityCount: number;
  missingSubmittedAtCount: number;
  missingCompletedAtCount: number;
  missingStatusHistoryCount: number;
  invalidResultCount: number;
  assignmentHistoryAvailable: boolean;
}

export interface StarBreakdown {
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

export interface PeriodComparisonDelta {
  current: number | null;
  previous: number | null;
  deltaAbsolute: number | null;
  deltaPercent: number | null;
  comparisonNote: "OK" | "NO_PRIOR_DATA" | "INSUFFICIENT_HISTORY";
}

export interface RegistrationReportRow {
  key: string;
  label: string;
  drillDown: Partial<AdminProductQuery>;
  registeredCount: number;
  waitingCount: number;
  scoringCount: number;
  completedCount: number;
  completedValidCount: number;
  passedCount: number;
  failedCount: number;
  passRate: number | null;
  averageScore: number | null;
  starCounts: StarBreakdown;
  distinctRegistrantCount: number;
  unmappedLocalityCount: number;
  missingDataCount: number;
}

export interface RegistrationReportResponse {
  kind: "REGISTRATIONS";
  period: ReportPeriodMetadata;
  filtersApplied: AdminReportQuery;
  groupBy: ReportGroupBy;
  totals: RegistrationReportRow;
  previousTotals: RegistrationReportRow;
  comparison: {
    registeredCount: PeriodComparisonDelta;
    completedCount: PeriodComparisonDelta;
    passedCount: PeriodComparisonDelta;
    failedCount: PeriodComparisonDelta;
  };
  rows: RegistrationReportRow[];
  dataQuality: ReportDataQuality;
}

export interface ResultsReportRow {
  key: string;
  label: string;
  drillDown: Partial<AdminProductQuery>;
  completedCount: number;
  completedValidCount: number;
  passedCount: number;
  failedCount: number;
  passRate: number | null;
  averageScore: number | null;
  starCounts: StarBreakdown;
  distinctRegistrantCount: number;
  unmappedLocalityCount: number;
  invalidResultCount: number;
}

export interface ResultsReportResponse {
  kind: "RESULTS";
  period: ReportPeriodMetadata;
  filtersApplied: AdminReportQuery;
  groupBy: ReportGroupBy;
  totals: ResultsReportRow;
  previousTotals: ResultsReportRow;
  comparison: {
    completedCount: PeriodComparisonDelta;
    passedCount: PeriodComparisonDelta;
    failedCount: PeriodComparisonDelta;
    star5Count: PeriodComparisonDelta;
  };
  rows: ResultsReportRow[];
  dataQuality: ReportDataQuality;
}

export type DashboardKpiId =
  | "registeredInPeriod"
  | "completedInPeriod"
  | "passedInPeriod"
  | "failedInPeriod"
  | "passRateInPeriod"
  | "fiveStarInPeriod"
  | "openBacklogAtAsOf"
  | "underAssignedBacklogAtAsOf";

export interface DashboardKpiItem {
  id: DashboardKpiId;
  label: string;
  basisLabel: string;
  unit: "COUNT" | "PERCENT";
  value: number | null;
  previousValue: number | null;
  deltaAbsolute: number | null;
  deltaPercent: number | null;
  availability: "AVAILABLE" | "NO_PRIOR_DATA" | "INSUFFICIENT_HISTORY";
  drillDown: Partial<AdminProductQuery>;
}

export interface AdminAnalyticsDashboardResponse {
  period: ReportPeriodMetadata;
  filtersApplied: AdminReportFilterQuery;
  dataQuality: ReportDataQuality;
  kpis: DashboardKpiItem[];
  charts: {
    monthlyTrend: Array<{
      month: number;
      label: string;
      registeredCount: number;
      completedCount: number;
      from: string;
      toExclusive: string;
    }>;
    byCategory: Array<{
      categoryId: string;
      categoryName: string;
      registeredCount: number;
      completedCount: number;
    }>;
    cohortProgress: {
      registeredCount: number;
      waitingCount: number;
      scoringCount: number;
      completedCount: number;
      missingStatusHistoryCount: number;
    };
    starDistribution: Array<{
      stars: 1 | 2 | 3 | 4 | 5;
      label: string;
      count: number;
      percentage: number | null;
    }>;
  };
  comparisonTable: DashboardKpiItem[];
  productsByStatus: Record<ProductStatus, number>;
  judgesTotal?: number;
  judges: Array<{
    judgeId: string;
    fullName: string;
    assigned: number;
    submitted: number;
    pending: number;
  }>;
  needsAttentionTotal?: number;
  needsAttention: Array<{
    id: string;
    codeNumber?: number;
    code?: string;
    name: string;
    status: "SUBMITTED" | "APPROVED" | "SCORING";
    submittedAt: string | null;
    category: { id: string; name: string };
    assignedJudgeCount: number;
    submittedEvaluationCount: number;
    pendingEvaluationCount: number;
    missingCriteriaCount: number;
    missingAgencyNames?: string[];
  }>;
}

export interface ApiSuccess<T> {
  statusCode: number;
  data: T;
  message?: string;
  meta?: { page: number; limit: number; total: number; totalPages: number };
}

export interface ApiError {
  statusCode: number;
  message: string;
  requestId?: string;
}

export type ApiResult<T> = ApiSuccess<T> | ApiError;

export interface RegistrationUnitQuery {
  page?: number;
  limit?: number;
}

export interface RegistrationUnitRecord {
  id: string;
  entityName: string;
  representativeName: string;
  representativeTitle: string;
  contactAddress: string;
  provinceName: string;
  localityName: string;
  localityCode: string | null;
  phone: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface RegistrationUnitWriteInput {
  entityName: string;
  representativeName: string;
  representativeTitle: string;
  contactAddress: string;
  provinceName: string;
  localityName: string;
  localityCode?: string | null;
  phone?: string | null;
}
