import {
  ADMIN_CATEGORY_SORT_BY,
  ADMIN_CRITERIA_SET_SORT_BY,
  ADMIN_EVALUATION_SORT_BY,
  ADMIN_USER_SORT_BY,
  EVALUATION_STATUS,
  JUDGE_QUEUE_SORT_BY,
  LOCALITY_SORT_BY,
  ORGANIZATION_UNIT_SORT_BY,
  parseEnum,
  PRODUCT_DATE_BASIS,
  PRODUCT_REGISTRATION_TYPE,
  PRODUCT_SORT_BY,
  PRODUCT_STATUS,
  REPORT_GROUP_BY,
  SORT_DIRECTION,
  STAFF_PERMISSION,
  STAFF_ROLE_SORT_BY,
  USER_KIND,
  type AdminCategoryQuery,
  type AdminCategorySortBy,
  type AdminCriteriaSetQuery,
  type AdminCriteriaSetSortBy,
  type AdminEvaluationQuery,
  type AdminEvaluationSortBy,
  type AdminProductQuery,
  type AdminReportFilterQuery,
  type AdminReportQuery,
  type AdminUserQuery,
  type AdminUserSortBy,
  type JudgeQueueQuery,
  type LocalityQuery,
  type LocalitySortBy,
  type MyProductQuery,
  type OrganizationUnitQuery,
  type OrganizationUnitSortBy,
  type RegistrationUnitQuery,
  type SortDirection,
  type StaffRoleQuery,
  type StaffRoleSortBy,
} from '@ocop/shared';
import {
  ADMIN_CATALOG_TAB,
  ADMIN_PRODUCT_DETAIL_TAB,
  ADMIN_REPORT_TAB,
  ADMIN_SCORING_TAB,
  ADMIN_USERS_TAB,
  DEFAULT_PAGE_SIZE,
  PRODUCT_WORKSPACE_MODE,
  REGISTRATION_PRINT_FORM,
  type RegistrationPrintForm,
} from '../constants/consts';
import { currentVietnameseYear, isValidIsoWithOffset } from './admin-date';

export type AdminProductDetailTab =
  (typeof ADMIN_PRODUCT_DETAIL_TAB)[keyof typeof ADMIN_PRODUCT_DETAIL_TAB];

const RETURN_MODES = {
  PRODUCTS: PRODUCT_WORKSPACE_MODE.PRODUCTS,
  REGISTRATIONS: PRODUCT_WORKSPACE_MODE.REGISTRATIONS,
  SCORING_FORMS: 'scoring-forms',
} as const;

export type AdminProductReturnMode = (typeof RETURN_MODES)[keyof typeof RETURN_MODES];

export type AdminProductSearch = AdminProductQuery & {
  tab?: AdminProductDetailTab;
  returnMode?: AdminProductReturnMode;
  returnProductId?: string;
};

export type RegistrationPrintSearch = AdminProductSearch & {
  form?: RegistrationPrintForm;
};

function parseScalarInt(
  value: unknown,
  min: number,
  max: number,
  fallback?: number,
): number | undefined {
  if (value === undefined || value === null || value === '' || typeof value === 'boolean') {
    return fallback;
  }
  if (typeof value !== 'number' && typeof value !== 'string') {
    return fallback;
  }
  const num = typeof value === 'number' ? value : Number(value.trim());
  if (!Number.isInteger(num) || num < min || num > max) {
    return fallback;
  }
  return num;
}

function parseScalarString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > maxLength) return undefined;
  return trimmed;
}

function parseScalarBoolean(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') return value;
  if (value === 'true') return true;
  if (value === 'false') return false;
  return undefined;
}

function parseBasePagination(
  search: Record<string, unknown>,
  defaultLimit = 20,
): { page: number; limit: number } {
  return {
    page: parseScalarInt(search.page, 1, 100000, 1) ?? 1,
    limit: parseScalarInt(search.limit, 1, 100, defaultLimit) ?? defaultLimit,
  };
}

function assignDefined<T extends object, K extends keyof T>(
  target: T,
  key: K,
  value: T[K] | undefined,
): void {
  if (value !== undefined) {
    target[key] = value;
  }
}

function pickDefined<T extends object, K extends keyof T>(
  source: T,
  keys: readonly K[],
): Partial<Pick<T, K>> {
  const result: Partial<Pick<T, K>> = {};
  for (const key of keys) {
    if (source[key] !== undefined) {
      result[key] = source[key];
    }
  }
  return result;
}

function parseIsoTimestamp(value: unknown, errorMessage: string): string | undefined {
  if (value === undefined || value === null || value === '') return undefined;
  if (typeof value !== 'string' || !isValidIsoWithOffset(value)) {
    throw new Error(errorMessage);
  }
  return value;
}

export function parseAdminProductSearch(search: Record<string, unknown>): AdminProductSearch {
  const result: AdminProductSearch = parseBasePagination(search);

  assignDefined(result, 'q', parseScalarString(search.q, 100));
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  assignDefined(result, 'registrantId', parseScalarString(search.registrantId, 100));
  assignDefined(result, 'registrantQ', parseScalarString(search.registrantQ, 100));

  const localityId = parseScalarString(search.localityId, 100);
  const unmappedLocality = parseScalarBoolean(search.unmappedLocality);
  if (localityId !== undefined && unmappedLocality === true) {
    throw new Error('Không thể lọc đồng thời mã địa bàn và chưa gắn địa bàn.');
  }
  assignDefined(result, 'localityId', localityId);
  assignDefined(result, 'unmappedLocality', unmappedLocality);

  assignDefined(result, 'status', parseEnum(PRODUCT_STATUS, search.status));
  assignDefined(
    result,
    'registrationType',
    parseEnum(PRODUCT_REGISTRATION_TYPE, search.registrationType),
  );
  assignDefined(result, 'assessmentYear', parseScalarInt(search.assessmentYear, 2020, 2100));
  assignDefined(result, 'dateBasis', parseEnum(PRODUCT_DATE_BASIS, search.dateBasis));
  assignDefined(result, 'from', parseIsoTimestamp(search.from, 'Mốc từ ngày không hợp lệ.'));
  assignDefined(
    result,
    'toExclusive',
    parseIsoTimestamp(search.toExclusive, 'Mốc đến ngày không hợp lệ.'),
  );

  if (
    result.from &&
    result.toExclusive &&
    Date.parse(result.from) >= Date.parse(result.toExclusive)
  ) {
    throw new Error('Khoảng thời gian lọc không hợp lệ.');
  }

  assignDefined(
    result,
    'starRating',
    parseScalarInt(search.starRating, 1, 5) as 1 | 2 | 3 | 4 | 5 | undefined,
  );
  assignDefined(result, 'sortBy', parseEnum(PRODUCT_SORT_BY, search.sortBy));
  assignDefined(result, 'sortDirection', parseEnum(SORT_DIRECTION, search.sortDirection));
  assignDefined(result, 'tab', parseEnum(ADMIN_PRODUCT_DETAIL_TAB, search.tab));
  assignDefined(result, 'returnMode', parseEnum(RETURN_MODES, search.returnMode));
  assignDefined(result, 'returnProductId', parseScalarString(search.returnProductId, 100));

  return result;
}

export function parseAdminProductPrintSearch(
  search: Record<string, unknown>,
): RegistrationPrintSearch {
  const result: RegistrationPrintSearch = parseAdminProductSearch(search);
  if (search.page === undefined || search.page === null || search.page === '') delete result.page;
  if (search.limit === undefined || search.limit === null || search.limit === '')
    delete result.limit;
  assignDefined(result, 'form', parseEnum(REGISTRATION_PRINT_FORM, search.form));
  return result;
}

export function toAdminProductApiQuery(search: AdminProductSearch): AdminProductQuery {
  const {
    tab: _tab,
    returnMode: _returnMode,
    returnProductId: _returnProductId,
    ...query
  } = search;
  return query;
}

export function toMyProductApiQuery(search: AdminProductSearch): MyProductQuery {
  const {
    tab: _tab,
    returnMode: _returnMode,
    returnProductId: _returnProductId,
    registrantId: _registrantId,
    registrantQ: _registrantQ,
    localityId: _localityId,
    unmappedLocality: _unmappedLocality,
    ...query
  } = search;
  return query;
}

export type AdminCatalogTab = (typeof ADMIN_CATALOG_TAB)[keyof typeof ADMIN_CATALOG_TAB];

export type AdminCatalogSearch = Omit<AdminCategoryQuery, 'sortBy'> &
  Pick<LocalityQuery, 'provinceName'> & {
    tab?: AdminCatalogTab;
    sortBy?: AdminCategorySortBy | LocalitySortBy;
    sortDirection?: SortDirection;
  };

export function parseAdminCatalogSearch(search: Record<string, unknown>): AdminCatalogSearch {
  const result: AdminCatalogSearch = parseBasePagination(search, DEFAULT_PAGE_SIZE);

  assignDefined(result, 'q', parseScalarString(search.q, 255));
  assignDefined(result, 'isActive', parseScalarBoolean(search.isActive));
  assignDefined(result, 'managingAgencyId', parseScalarString(search.managingAgencyId, 100));
  assignDefined(result, 'provinceName', parseScalarString(search.provinceName, 255));
  assignDefined(result, 'tab', parseEnum(ADMIN_CATALOG_TAB, search.tab));
  assignDefined(
    result,
    'sortBy',
    parseEnum(ADMIN_CATEGORY_SORT_BY, search.sortBy) ?? parseEnum(LOCALITY_SORT_BY, search.sortBy),
  );
  assignDefined(result, 'sortDirection', parseEnum(SORT_DIRECTION, search.sortDirection));

  return result;
}

export function toAdminCategoryApiQuery(search: AdminCatalogSearch): AdminCategoryQuery {
  const query: AdminCategoryQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? DEFAULT_PAGE_SIZE,
    ...pickDefined(search, ['q', 'isActive', 'managingAgencyId', 'sortDirection']),
  };
  assignDefined(query, 'sortBy', parseEnum(ADMIN_CATEGORY_SORT_BY, search.sortBy));
  return query;
}

export function parseAdminLocalitiesSearch(search: Record<string, unknown>): LocalityQuery {
  return toAdminLocalityApiQuery(parseAdminCatalogSearch(search));
}

export function toAdminLocalityApiQuery(search: AdminCatalogSearch): LocalityQuery {
  const query: LocalityQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? DEFAULT_PAGE_SIZE,
    ...pickDefined(search, ['q', 'isActive', 'provinceName', 'sortDirection']),
  };
  assignDefined(query, 'sortBy', parseEnum(LOCALITY_SORT_BY, search.sortBy));
  return query;
}

export type MyRegistrationUnitsSearch = RegistrationUnitQuery;

export function parseMyRegistrationUnitsSearch(
  search: Record<string, unknown>,
): MyRegistrationUnitsSearch {
  return parseBasePagination(search, DEFAULT_PAGE_SIZE);
}

export type AdminUsersTab = (typeof ADMIN_USERS_TAB)[keyof typeof ADMIN_USERS_TAB];

export type AdminUsersSearch = Omit<AdminUserQuery, 'sortBy'> & {
  tab?: AdminUsersTab;
  managingAgencyId?: string;
  sortBy?: AdminUserSortBy | OrganizationUnitSortBy | StaffRoleSortBy;
  sortDirection?: SortDirection;
};

export function parseAdminUsersSearch(search: Record<string, unknown>): AdminUsersSearch {
  const result: AdminUsersSearch = parseBasePagination(search);

  assignDefined(result, 'q', parseScalarString(search.q, 255));
  assignDefined(result, 'permission', parseEnum(STAFF_PERMISSION, search.permission));
  assignDefined(result, 'roleId', parseScalarString(search.roleId, 100));
  assignDefined(result, 'organizationUnitId', parseScalarString(search.organizationUnitId, 100));
  assignDefined(result, 'managingAgencyId', parseScalarString(search.managingAgencyId, 100));
  assignDefined(result, 'isActive', parseScalarBoolean(search.isActive));
  assignDefined(result, 'verified', parseScalarBoolean(search.verified));
  assignDefined(result, 'kind', parseEnum(USER_KIND, search.kind));
  assignDefined(result, 'tab', parseEnum(ADMIN_USERS_TAB, search.tab));
  assignDefined(
    result,
    'sortBy',
    parseEnum(ADMIN_USER_SORT_BY, search.sortBy) ??
      parseEnum(ORGANIZATION_UNIT_SORT_BY, search.sortBy) ??
      parseEnum(STAFF_ROLE_SORT_BY, search.sortBy),
  );
  assignDefined(result, 'sortDirection', parseEnum(SORT_DIRECTION, search.sortDirection));

  return result;
}

export function toAdminUsersApiQuery(search: AdminUsersSearch): AdminUserQuery {
  const query: AdminUserQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? 20,
    ...pickDefined(search, [
      'q',
      'permission',
      'roleId',
      'organizationUnitId',
      'isActive',
      'verified',
      'kind',
      'sortDirection',
    ]),
  };
  assignDefined(query, 'sortBy', parseEnum(ADMIN_USER_SORT_BY, search.sortBy));
  return query;
}

export function toAdminUnitsApiQuery(search: AdminUsersSearch): OrganizationUnitQuery {
  const query: OrganizationUnitQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? 20,
    ...pickDefined(search, ['q', 'isActive', 'managingAgencyId']),
  };
  if (search.sortBy !== ORGANIZATION_UNIT_SORT_BY.ORDER) {
    assignDefined(query, 'sortBy', parseEnum(ORGANIZATION_UNIT_SORT_BY, search.sortBy));
    assignDefined(query, 'sortDirection', search.sortDirection);
  }
  return query;
}

export function toAdminRolesApiQuery(search: AdminUsersSearch): StaffRoleQuery {
  const query: StaffRoleQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? 20,
    ...pickDefined(search, ['q', 'isActive']),
  };
  if (search.sortBy !== STAFF_ROLE_SORT_BY.ORDER) {
    assignDefined(query, 'sortBy', parseEnum(STAFF_ROLE_SORT_BY, search.sortBy));
    assignDefined(query, 'sortDirection', search.sortDirection);
  }
  return query;
}

export type AdminScoringTab = (typeof ADMIN_SCORING_TAB)[keyof typeof ADMIN_SCORING_TAB];

export type AdminScoringSearch = Omit<AdminCriteriaSetQuery, 'sortBy'> &
  Omit<AdminEvaluationQuery, 'sortBy'> & {
    tab?: AdminScoringTab;
    sortBy?: AdminCriteriaSetSortBy | AdminEvaluationSortBy;
    sortDirection?: SortDirection;
  };

export function parseAdminScoringSearch(search: Record<string, unknown>): AdminScoringSearch {
  const result: AdminScoringSearch = parseBasePagination(search);

  assignDefined(result, 'q', parseScalarString(search.q, 100));
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  assignDefined(result, 'isActive', parseScalarBoolean(search.isActive));
  assignDefined(result, 'productId', parseScalarString(search.productId, 100));
  assignDefined(result, 'judgeId', parseScalarString(search.judgeId, 100));
  assignDefined(result, 'status', parseEnum(EVALUATION_STATUS, search.status));
  assignDefined(result, 'tab', parseEnum(ADMIN_SCORING_TAB, search.tab));
  assignDefined(
    result,
    'sortBy',
    parseEnum(ADMIN_CRITERIA_SET_SORT_BY, search.sortBy) ??
      parseEnum(ADMIN_EVALUATION_SORT_BY, search.sortBy),
  );
  assignDefined(result, 'sortDirection', parseEnum(SORT_DIRECTION, search.sortDirection));

  return result;
}

export function toAdminCriteriaSetsApiQuery(search: AdminScoringSearch): AdminCriteriaSetQuery {
  const query: AdminCriteriaSetQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? 20,
    ...pickDefined(search, ['q', 'categoryId', 'isActive', 'sortDirection']),
  };
  assignDefined(query, 'sortBy', parseEnum(ADMIN_CRITERIA_SET_SORT_BY, search.sortBy));
  return query;
}

export function toAdminEvaluationsApiQuery(search: AdminScoringSearch): AdminEvaluationQuery {
  const query: AdminEvaluationQuery = {
    page: search.page ?? 1,
    limit: search.limit ?? 20,
    ...pickDefined(search, ['q', 'productId', 'categoryId', 'judgeId', 'status', 'sortDirection']),
  };
  assignDefined(query, 'sortBy', parseEnum(ADMIN_EVALUATION_SORT_BY, search.sortBy));
  return query;
}

export interface AdminAssignmentSearch {
  categoryId?: string;
  uncoveredOnly?: boolean;
}

export function parseAdminAssignmentSearch(search: Record<string, unknown>): AdminAssignmentSearch {
  const result: AdminAssignmentSearch = {};
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  assignDefined(result, 'uncoveredOnly', parseScalarBoolean(search.uncoveredOnly));
  return result;
}

export function parseAdminDashboardSearch(search: Record<string, unknown>): AdminReportFilterQuery {
  const defaultYear = currentVietnameseYear();
  const result: AdminReportFilterQuery = {
    year: parseScalarInt(search.year, 2020, 2100, defaultYear) ?? defaultYear,
  };

  assignDefined(result, 'month', parseScalarInt(search.month, 1, 12));
  assignDefined(result, 'localityId', parseScalarString(search.localityId, 100));
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  assignDefined(
    result,
    'registrationType',
    parseEnum(PRODUCT_REGISTRATION_TYPE, search.registrationType),
  );
  assignDefined(result, 'assessmentYear', parseScalarInt(search.assessmentYear, 2020, 2100));

  return result;
}

export type AdminReportTab = (typeof ADMIN_REPORT_TAB)[keyof typeof ADMIN_REPORT_TAB];

export type AdminReportsSearch = AdminReportQuery & {
  tab?: AdminReportTab;
};

export function parseAdminReportsSearch(search: Record<string, unknown>): AdminReportsSearch {
  const result: AdminReportsSearch = {
    ...parseAdminDashboardSearch(search),
    groupBy: parseEnum(REPORT_GROUP_BY, search.groupBy, REPORT_GROUP_BY.MONTH),
  };
  assignDefined(result, 'tab', parseEnum(ADMIN_REPORT_TAB, search.tab));
  return result;
}

export function toAdminReportApiQuery(search: AdminReportsSearch): AdminReportQuery {
  const { tab: _tab, ...query } = search;
  return query;
}

export interface PublicProductsSearch {
  page?: number;
  limit?: number;
  q?: string;
  categoryId?: string;
}

export function parsePublicProductsSearch(search: Record<string, unknown>): PublicProductsSearch {
  const result: PublicProductsSearch = {};
  if (search.page !== undefined && search.page !== null && search.page !== '') {
    result.page = parseScalarInt(search.page, 1, 100000, 1) ?? 1;
  }
  if (search.limit !== undefined && search.limit !== null && search.limit !== '') {
    result.limit = parseScalarInt(search.limit, 1, 100, 10) ?? 10;
  }
  assignDefined(result, 'q', parseScalarString(search.q, 100));
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  return result;
}

export function normalizePublicProductsSearch(
  search: PublicProductsSearch,
  defaultLimit = 10,
): PublicProductsSearch {
  const result: PublicProductsSearch = {};
  const page = search.page ?? 1;
  const limit = search.limit ?? defaultLimit;
  if (page > 1) result.page = page;
  if (limit !== defaultLimit) result.limit = limit;
  assignDefined(result, 'q', parseScalarString(search.q, 100));
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  return result;
}

export type JudgeQueueSearch = JudgeQueueQuery;

export function parseJudgeQueueSearch(search: Record<string, unknown>): JudgeQueueSearch {
  const result: JudgeQueueSearch = parseBasePagination(search, 10);
  assignDefined(result, 'q', parseScalarString(search.q, 100));
  assignDefined(result, 'categoryId', parseScalarString(search.categoryId, 100));
  assignDefined(result, 'evaluationStatus', parseEnum(EVALUATION_STATUS, search.evaluationStatus));
  assignDefined(result, 'sortBy', parseEnum(JUDGE_QUEUE_SORT_BY, search.sortBy));
  assignDefined(result, 'sortDirection', parseEnum(SORT_DIRECTION, search.sortDirection));
  return result;
}

export function toJudgeQueueApiQuery(search: JudgeQueueSearch): JudgeQueueQuery {
  return {
    page: search.page ?? 1,
    limit: search.limit ?? 10,
    ...pickDefined(search, ['q', 'categoryId', 'evaluationStatus', 'sortBy', 'sortDirection']),
  };
}
