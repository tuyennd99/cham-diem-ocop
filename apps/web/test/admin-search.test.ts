import assert from 'node:assert/strict';
import { it } from 'node:test';
import {
  normalizePublicProductsSearch,
  parseAdminAssignmentSearch,
  parseAdminCatalogSearch,
  parseAdminDashboardSearch,
  parseAdminProductPrintSearch,
  parseAdminProductSearch,
  parseAdminReportsSearch,
  parseAdminScoringSearch,
  parseAdminUsersSearch,
  parseJudgeQueueSearch,
  parseMyRegistrationUnitsSearch,
  parsePublicProductsSearch,
  toAdminCategoryApiQuery,
  toAdminCriteriaSetsApiQuery,
  toAdminEvaluationsApiQuery,
  toAdminLocalityApiQuery,
  toAdminProductApiQuery,
  toAdminRolesApiQuery,
  toAdminUnitsApiQuery,
  toAdminUsersApiQuery,
  toJudgeQueueApiQuery,
  toMyProductApiQuery,
} from '../src/lib/admin-search';

it('retains report filters, page and explicit boolean without carrying unknown keys', () => {
  const input = {
    page: '2',
    groupId: 'g1',
    categoryId: 'c1',
    dateBasis: 'completedAt',
    from: '2026-10-01T00:00:00+07:00',
    toExclusive: '2026-11-01T00:00:00+07:00',
    unmappedLocality: false,
    status: 'COMPLETED',
    unknown: 'ignored',
  };
  const result = parseAdminProductSearch(input);
  assert.equal(result.page, 2);
  assert.equal(Object.hasOwn(result, 'groupId'), false);
  assert.equal(result.categoryId, 'c1');
  assert.equal(result.unmappedLocality, false);
  assert.equal(result.from, input.from);
  assert.equal(result.toExclusive, input.toExclusive);
  assert.equal(Object.hasOwn(result, 'unknown'), false);
  assert.equal(parseAdminProductSearch({ page: -1 }).page, 1);
  assert.equal(parseAdminProductSearch({ status: ['DRAFT'] }).status, undefined);
  assert.equal(parseAdminProductSearch({ from: input.from }).from, input.from);
  assert.throws(() => parseAdminProductSearch({ from: 'khong-phai-ngay' }));
  assert.throws(() => parseAdminProductSearch({ localityId: 'l1', unmappedLocality: true }));
});

it('preserves detail tab in URL search and strips tab before API query', () => {
  const parsed = parseAdminProductSearch({ page: '3', status: 'SCORING', tab: 'results' });
  assert.equal(parsed.tab, 'results');
  assert.equal(parsed.page, 3);
  assert.equal(parseAdminProductSearch({ tab: 'invalid-tab' }).tab, undefined);
  const apiQuery = toAdminProductApiQuery(parsed);
  assert.equal(Object.hasOwn(apiQuery, 'tab'), false);
  assert.equal(apiQuery.page, 3);
  assert.equal(apiQuery.status, 'SCORING');
});

it('keeps scoring-forms returnMode in print search and strips it from API queries', () => {
  const parsed = parseAdminProductPrintSearch({ returnMode: 'scoring-forms' });
  assert.equal(parsed.returnMode, 'scoring-forms');
  assert.equal(Object.hasOwn(toAdminProductApiQuery(parsed), 'returnMode'), false);
  assert.equal(Object.hasOwn(toMyProductApiQuery(parsed), 'returnMode'), false);
});

it('keeps inactive locality filters and selected catalog tab', () => {
  const query = parseAdminCatalogSearch({
    tab: 'localities',
    isActive: 'false',
    provinceName: 'Hà Nội',
  });
  assert.equal(query.tab, 'localities');
  assert.equal(query.isActive, false);
  assert.equal(query.provinceName, 'Hà Nội');
});

it('preserves judge permission filter, role filter, and false user filters', () => {
  const query = parseAdminUsersSearch({
    permission: 'PRODUCT_SCORE',
    roleId: 'role-viewer',
    verified: false,
    isActive: 'false',
    page: '2',
    tab: 'roles',
  });
  assert.equal(query.permission, 'PRODUCT_SCORE');
  assert.equal(query.roleId, 'role-viewer');
  assert.equal(query.verified, false);
  assert.equal(query.isActive, false);
  assert.equal(query.page, 2);
  assert.equal(query.tab, 'roles');
  assert.equal(parseAdminUsersSearch({ permission: 'ROOT' }).permission, undefined);
});

it('keeps evaluation identifiers and ignores invalid evaluation status', () => {
  const query = parseAdminScoringSearch({
    tab: 'evaluations',
    productId: 'p1',
    judgeId: 'j1',
    status: 'SUBMITTED',
    page: 3,
  });
  assert.equal(query.tab, 'evaluations');
  assert.equal(query.productId, 'p1');
  assert.equal(query.judgeId, 'j1');
  assert.equal(query.page, 3);
  assert.equal(parseAdminScoringSearch({ status: 'COMPLETED' }).status, undefined);
});

it('parses assignment matrix filters without carrying unknown keys', () => {
  const query = parseAdminAssignmentSearch({
    groupId: 'g1',
    categoryId: 'c1',
    uncoveredOnly: 'true',
    unknown: 'x',
  });
  assert.equal(Object.hasOwn(query, 'groupId'), false);
  assert.equal(query.categoryId, 'c1');
  assert.equal(query.uncoveredOnly, true);
  assert.equal(Object.hasOwn(query, 'unknown'), false);
});

it('parses dashboard period filters with Vietnamese default year', () => {
  const query = parseAdminDashboardSearch({
    month: '10',
    registrationType: 'UPGRADE',
    assessmentYear: '2026',
  });
  assert.equal(typeof query.year, 'number');
  assert.equal(query.month, 10);
  assert.equal(query.registrationType, 'UPGRADE');
  assert.equal(query.assessmentYear, 2026);
});

it('restores result report tab and grouping after reload', () => {
  const query = parseAdminReportsSearch({
    tab: 'results',
    year: '2026',
    month: '10',
    groupBy: 'locality',
    assessmentYear: '2025',
  });
  assert.equal(query.tab, 'results');
  assert.equal(query.year, 2026);
  assert.equal(query.month, 10);
  assert.equal(query.groupBy, 'locality');
  assert.equal(query.assessmentYear, 2025);
});

it('accepts flat categories and drops legacy hierarchy across all search flows', () => {
  for (const parse of [
    parseAdminProductSearch,
    parseAdminScoringSearch,
    parseAdminDashboardSearch,
    parseAdminReportsSearch,
    parseAdminAssignmentSearch,
  ]) {
    const query = parse({ categoryId: 'tea', groupId: 'FOOD' });
    assert.equal(query.categoryId, 'tea');
    assert.equal(Object.hasOwn(query, 'groupId'), false);
  }
  const catalog = parseAdminCatalogSearch({ tab: 'groups', groupId: 'FOOD' });
  assert.equal(catalog.tab, undefined);
  assert.equal(Object.hasOwn(catalog, 'groupId'), false);
  assert.equal(parseAdminReportsSearch({ groupBy: 'group' }).groupBy, 'month');
});

it('parses and normalizes public catalog search for clean page 1 URLs and sequential pagination', () => {
  assert.deepEqual(parsePublicProductsSearch({}), {});
  assert.deepEqual(
    parsePublicProductsSearch({ page: '2', limit: '20', q: ' Trà ', categoryId: 'cat-1' }),
    {
      page: 2,
      limit: 20,
      q: 'Trà',
      categoryId: 'cat-1',
    },
  );
  assert.deepEqual(normalizePublicProductsSearch({ page: 1, limit: 10 }), {});
  assert.deepEqual(normalizePublicProductsSearch({ page: 2, limit: 10 }), { page: 2 });
  assert.deepEqual(normalizePublicProductsSearch({ page: 1, limit: 10, q: 'Trà' }), { q: 'Trà' });
  assert.deepEqual(normalizePublicProductsSearch({ page: 3, limit: 20, categoryId: 'cat-1' }), {
    page: 3,
    limit: 20,
    categoryId: 'cat-1',
  });
});

it('parses and forwards backend sortBy, sortDirection, and pagination for admin and settings lists', () => {
  const defaultCatalog = parseAdminCatalogSearch({});
  assert.deepEqual(toAdminCategoryApiQuery(defaultCatalog), { page: 1, limit: 10 });
  assert.deepEqual(toAdminLocalityApiQuery(defaultCatalog), { page: 1, limit: 10 });

  const sortedCatalog = parseAdminCatalogSearch({
    page: '2',
    limit: '20',
    q: 'Chè',
    isActive: 'true',
    managingAgencyId: 'agency-1',
    sortBy: 'referenceCount',
    sortDirection: 'desc',
  });
  assert.deepEqual(toAdminCategoryApiQuery(sortedCatalog), {
    page: 2,
    limit: 20,
    q: 'Chè',
    isActive: true,
    managingAgencyId: 'agency-1',
    sortBy: 'referenceCount',
    sortDirection: 'desc',
  });

  assert.deepEqual(parseMyRegistrationUnitsSearch({}), { page: 1, limit: 10 });
  assert.deepEqual(parseMyRegistrationUnitsSearch({ page: '3', limit: '50', unknown: 'ignored' }), {
    page: 3,
    limit: 50,
  });
  assert.deepEqual(parseMyRegistrationUnitsSearch({ page: '0', limit: '999' }), {
    page: 1,
    limit: 10,
  });

  const sortedLocality = parseAdminCatalogSearch({
    page: '2',
    limit: '20',
    provinceName: 'Hà Nội',
    sortBy: 'effectiveRange',
    sortDirection: 'asc',
  });
  assert.deepEqual(toAdminLocalityApiQuery(sortedLocality), {
    page: 2,
    limit: 20,
    provinceName: 'Hà Nội',
    sortBy: 'effectiveRange',
    sortDirection: 'asc',
  });

  const sortedUsers = parseAdminUsersSearch({
    page: '1',
    limit: '20',
    sortBy: 'fullName',
    sortDirection: 'asc',
  });
  assert.equal(toAdminUsersApiQuery(sortedUsers).sortBy, 'fullName');
  assert.equal(toAdminUsersApiQuery(sortedUsers).sortDirection, 'asc');

  const sortedUnits = parseAdminUsersSearch({
    tab: 'units',
    managingAgencyId: 'agency-1',
    sortBy: 'managingAgency',
    sortDirection: 'desc',
  });
  assert.equal(toAdminUnitsApiQuery(sortedUnits).managingAgencyId, 'agency-1');
  assert.equal(toAdminUnitsApiQuery(sortedUnits).sortBy, 'managingAgency');
  assert.equal(toAdminUnitsApiQuery(sortedUnits).sortDirection, 'desc');

  const legacyOrder = parseAdminUsersSearch({ sortBy: 'order', sortDirection: 'desc' });
  assert.equal(toAdminUnitsApiQuery(legacyOrder).sortBy, undefined);
  assert.equal(toAdminUnitsApiQuery(legacyOrder).sortDirection, undefined);
  assert.equal(toAdminRolesApiQuery(legacyOrder).sortBy, undefined);
  assert.equal(toAdminRolesApiQuery(legacyOrder).sortDirection, undefined);

  const sortedSets = parseAdminScoringSearch({
    tab: 'sets',
    sortBy: 'criterionCount',
    sortDirection: 'desc',
  });
  assert.equal(toAdminCriteriaSetsApiQuery(sortedSets).sortBy, 'criterionCount');
  assert.equal(toAdminCriteriaSetsApiQuery(sortedSets).sortDirection, 'desc');

  const sortedEvals = parseAdminScoringSearch({
    tab: 'evaluations',
    sortBy: 'total',
    sortDirection: 'desc',
  });
  assert.equal(toAdminEvaluationsApiQuery(sortedEvals).sortBy, 'total');
  assert.equal(toAdminEvaluationsApiQuery(sortedEvals).sortDirection, 'desc');

  const validJudgeQueue = parseJudgeQueueSearch({
    page: '2',
    limit: '10',
    q: 'OCOP-000001',
    categoryId: 'cat-1',
    evaluationStatus: 'IN_PROGRESS',
    sortBy: 'updatedAt',
    sortDirection: 'desc',
  });
  assert.deepEqual(toJudgeQueueApiQuery(validJudgeQueue), {
    page: 2,
    limit: 10,
    q: 'OCOP-000001',
    categoryId: 'cat-1',
    evaluationStatus: 'IN_PROGRESS',
    sortBy: 'updatedAt',
    sortDirection: 'desc',
  });
  const invalidSortJudgeQueue = parseJudgeQueueSearch({ sortBy: 'injectedField' });
  assert.equal(invalidSortJudgeQueue.sortBy, undefined);
});
