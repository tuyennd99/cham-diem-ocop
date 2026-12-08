import { useEffect, useMemo, useState } from 'react';
import type {
  AdminCriteriaSetRecord,
  AdminEvaluationRecord,
  EvaluationRecordStatus,
} from '@ocop/shared';
import { Link } from '@tanstack/react-router';
import { Filter, RotateCcw } from 'lucide-react';
import { useRetry } from '@/hooks/use-retry';
import { useSearchAction } from '@/hooks/use-search-action';
import { SearchSubmitButton } from '@/components/search-submit-button';
import AlertError from '@/components/alert-error';
import { CategoryCombobox } from '@/components/category-combobox';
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
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ADMIN_SCORING_TAB,
  ALL,
  DEFAULT_PAGE_SIZE,
  EVALUATION_STATUS,
  STAFF_PERMISSION,
} from '../../constants/consts';
import {
  useClampPage,
  usePaginatedList,
  type SearchUpdateOptions,
} from '../../hooks/use-paginated-list';
import { formatDateTime } from '../../lib/admin-date';
import {
  parseAdminScoringSearch,
  toAdminCriteriaSetsApiQuery,
  toAdminEvaluationsApiQuery,
  type AdminScoringSearch,
  type AdminScoringTab,
} from '../../lib/admin-search';
import { errorText } from '../../lib/api-error';
import { useSession } from '../../lib/auth';
import { displayProductCode, formatExactScore } from '../../lib/print-format';
import { hasStaffPermission } from '../../lib/session-contract';
import { useAdminCategories } from '../../queries/admin-catalogs';
import {
  useAdminCriteriaSetDetail,
  useAdminCriteriaSets,
  useAdminEvaluations,
} from '../../queries/scoring-print';
import { CriteriaSetDetailView } from './CriteriaSetDetailView';

interface AdminScoringFormsPageProps {
  search?: AdminScoringSearch;
  onSearchChange?: (
    next: AdminScoringSearch,
    options?: SearchUpdateOptions,
  ) => void | Promise<void>;
}

export function AdminScoringFormsPage({
  search: controlledSearch,
  onSearchChange,
}: AdminScoringFormsPageProps) {
  const session = useSession();
  const canView = hasStaffPermission(session?.user, STAFF_PERMISSION.ADMIN_VIEW);
  const canManage = hasStaffPermission(session?.user, STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);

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
  } = usePaginatedList<AdminScoringSearch>({
    search: controlledSearch,
    onSearchChange,
    parseSearch: parseAdminScoringSearch,
    defaultSearch: {
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
    },
  });
  const selectedTab: AdminScoringTab = appliedSearch.tab ?? ADMIN_SCORING_TAB.EVALUATIONS;

  const [draftFilters, setDraftFilters] = useState<AdminScoringSearch>(appliedSearch);
  const [showEvalAdvanced, setShowEvalAdvanced] = useState(
    Boolean(appliedSearch.productId || appliedSearch.judgeId),
  );
  const [selectedSetId, setSelectedSetId] = useState<string | null>(null);

  useEffect(() => {
    setDraftFilters(appliedSearch);
  }, [appliedSearch]);

  const criteriaDialogOpen = selectedSetId !== null;
  function changeCriteriaDialogOpen(open: boolean) {
    if (!open) setSelectedSetId(null);
  }

  const setsApiQuery = toAdminCriteriaSetsApiQuery(appliedSearch);
  const evalsApiQuery = toAdminEvaluationsApiQuery(appliedSearch);

  const isSetsTab = selectedTab === ADMIN_SCORING_TAB.SETS;
  const isEvaluationsTab = selectedTab === ADMIN_SCORING_TAB.EVALUATIONS;

  const categoriesQuery = useAdminCategories();
  const setsQuery = useAdminCriteriaSets(setsApiQuery, isSetsTab);
  const setDetailQuery = useAdminCriteriaSetDetail(selectedSetId);
  const evaluationsQuery = useAdminEvaluations(evalsApiQuery, isEvaluationsTab);

  const categories = categoriesQuery.data?.data ?? [];
  const sets = setsQuery.data?.data ?? [];
  const setsMeta = setsQuery.data?.meta;
  const selectedSet = setDetailQuery.data?.data ?? null;
  const evaluations = evaluationsQuery.data?.data ?? [];
  const evalsMeta = evaluationsQuery.data?.meta;

  const setsError = errorText(setsQuery.error);
  const setDetailError = errorText(setDetailQuery.error);
  const setDetailRetry = useRetry(setDetailError, setDetailQuery.refetch);
  const searchAction = useSearchAction(appliedSearch, isSetsTab ? setsQuery.isFetching : evaluationsQuery.isFetching, applySearch, parseAdminScoringSearch);
  const evaluationsError = errorText(evaluationsQuery.error);

  const activeMeta = isEvaluationsTab ? evalsMeta : setsMeta;
  const activePending = isEvaluationsTab ? evaluationsQuery.isPending : setsQuery.isPending;
  const isClampingPage = useClampPage(
    requestedPage,
    activeMeta?.totalPages,
    activePending,
    setPage,
  );

  const setColumns = useMemo<DataTableColumnDef<AdminCriteriaSetRecord>[]>(
    () => [
      {
        accessorKey: 'categoryName',
        header: 'Loại sản phẩm',
        meta: { isRowHeader: true, cellClassName: 'font-normal' },
        cell: ({ row }) => {
          const set = row.original;
          return (
            <>
              <div className='text-fg font-semibold'>{set.categoryName}</div>
              <div className='text-muted mt-0.5 text-xs'>
                <span>{set.categoryId}</span>
              </div>
            </>
          );
        },
      },
      {
        id: 'source',
        accessorFn: (row) => `${row.source ?? ''} v${row.version}`,
        header: 'Nguồn / Phiên bản',
        cell: ({ row }) => {
          const set = row.original;
          return (
            <div>
              <div>
                {set.source ?? 'Quyết định 26/2026/QĐ-TTg'} · v{set.version}
              </div>
              <div className='text-muted text-xs'>
                Mã bộ: <span>{set.id}</span>
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'criterionCount',
        header: 'Số tiêu chí',
        meta: {
          align: 'right',
          cellStyle: { fontVariantNumeric: 'tabular-nums' },
        },
        cell: ({ row }) => `${row.original.criterionCount} tiêu chí`,
      },
      {
        accessorKey: 'maxScore',
        header: 'Tổng điểm tối đa',
        meta: {
          align: 'right',
          cellStyle: { fontVariantNumeric: 'tabular-nums' },
        },
        cell: ({ row }) => <strong>{row.original.maxScore} điểm</strong>,
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => {
          const set = row.original;
          return (
            <div className='admin-table-actions'>
              <Button
                type='button'
                variant='secondary'
                size='sm'
                onClick={() => setSelectedSetId(set.id)}
              >
                Xem cấu trúc
              </Button>
              <Button asChild variant='secondary' size='sm'>
                <Link to='/print/criteria-sets/$id' params={{ id: set.id }}>
                  In mẫu trắng
                </Link>
              </Button>
            </div>
          );
        },
      },
    ],
    [],
  );

  const evaluationColumns = useMemo<DataTableColumnDef<AdminEvaluationRecord>[]>(
    () => [
      {
        id: 'product',
        accessorFn: (row) => row.product.name,
        header: 'Sản phẩm / Nhóm',
        meta: { isRowHeader: true, cellClassName: 'font-normal' },
        cell: ({ row }) => {
          const ev = row.original;
          return (
            <>
              <div className='text-fg font-semibold'>{ev.product.name}</div>
              <div className='text-muted mt-0.5 text-xs'>
                <span title={ev.product.id}>{displayProductCode(ev.product)}</span> ·{' '}
                {ev.product.categoryName}
              </div>
            </>
          );
        },
      },
      {
        id: 'judge',
        accessorFn: (row) => row.judge.fullName,
        header: 'Người chấm & Đơn vị (khi nộp)',
        cell: ({ row }) => {
          const ev = row.original;
          return (
            <div>
              <div className='font-semibold'>{ev.judge.fullName}</div>
              <div className='text-muted text-xs'>
                {ev.judge.organizationUnitName ?? 'Chưa gán đơn vị'} · {ev.judge.email}
              </div>
            </div>
          );
        },
      },
      {
        id: 'scope',
        accessorFn: (row) => row.assignedCriterionCount,
        header: 'Phạm vi phân công',
        cell: ({ row }) => {
          const ev = row.original;
          return ev.isPartialScope
            ? `${ev.assignedCriterionCount}/${ev.totalCriterionCount} tiêu chí (Tối đa ${ev.scopeMaxScore} điểm)`
            : `Toàn bộ (${ev.totalCriterionCount} tiêu chí · ${ev.scopeMaxScore} điểm)`;
        },
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        cell: ({ row }) => (
          <Badge
            variant='outline'
            className={
              row.original.status === EVALUATION_STATUS.SUBMITTED
                ? 'status-badge status-completed'
                : 'status-badge status-draft'
            }
          >
            {row.original.status === EVALUATION_STATUS.SUBMITTED
              ? 'Đã nộp'
              : row.original.status === EVALUATION_STATUS.EXCLUDED
                ? 'Đã loại (đã gỡ)'
                : 'Bản nháp'}
          </Badge>
        ),
      },
      {
        accessorKey: 'submittedAt',
        header: 'Ngày nộp',
        cell: ({ row }) =>
          row.original.submittedAt ? formatDateTime(row.original.submittedAt) : 'Chưa nộp',
      },
      {
        accessorKey: 'total',
        header: 'Tổng điểm trong phạm vi',
        meta: {
          align: 'right',
          cellStyle: { fontVariantNumeric: 'tabular-nums' },
        },
        cell: ({ row }) => {
          const ev = row.original;
          return (
            <div>
              <strong>
                {ev.total !== null
                  ? `${formatExactScore(ev.total)} / ${ev.scopeMaxScore} điểm`
                  : '—'}
              </strong>
              {ev.isPartialScope && <div className='text-muted text-xs'>Phạm vi một phần</div>}
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => {
          const ev = row.original;
          return (
            <div className='admin-table-actions'>
              <Button asChild variant='secondary' size='sm'>
                <Link to='/print/evaluations/$id' params={{ id: ev.id }}>
                  In phiếu chấm
                </Link>
              </Button>
              {canView && (
                <Button asChild variant='secondary' size='sm'>
                  <Link
                    to='/print/products/$id/results'
                    params={{ id: ev.product.id }}
                    search={{ returnMode: 'scoring-forms' }}
                  >
                    In tổng hợp
                  </Link>
                </Button>
              )}
            </div>
          );
        },
      },
    ],
    [canView],
  );

  function changeTab(value: string) {
    const nextTab: AdminScoringTab =
      value === ADMIN_SCORING_TAB.EVALUATIONS
        ? ADMIN_SCORING_TAB.EVALUATIONS
        : ADMIN_SCORING_TAB.SETS;
    applySearch({
      page: 1,
      limit: DEFAULT_PAGE_SIZE,
      tab: nextTab,
    });
  }

  return (
    <section className='admin-page'>
      <div className='admin-page-heading'>
        <div>
          <h1>Danh sách phiếu đã đánh giá</h1>
          <p className='route-intro'>
            Tra cứu phiếu chấm thực tế của giám khảo, danh mục bộ phiếu tiêu chí theo Quyết định
            26/2026/QĐ-TTg và in biểu mẫu A4.
          </p>
        </div>
      </div>

      <Tabs value={selectedTab} onValueChange={changeTab}>
        <TabsList aria-label='Các tab phân hệ danh sách phiếu đã đánh giá'>
          <TabsTrigger value={ADMIN_SCORING_TAB.EVALUATIONS}>Phiếu chấm thực tế</TabsTrigger>
          <TabsTrigger value={ADMIN_SCORING_TAB.SETS}>Bộ phiếu</TabsTrigger>
        </TabsList>

        <TabsContent value={ADMIN_SCORING_TAB.SETS}>
          <div className='admin-page'>
            <form
              className='admin-form filter-card admin-filter-panel'
              onSubmit={(event) => {
                event.preventDefault();
                searchAction.submit({
                  tab: ADMIN_SCORING_TAB.SETS,
                  page: 1,
                  limit: appliedSearch.limit ?? DEFAULT_PAGE_SIZE,
                  q: draftFilters.q,
                  categoryId: draftFilters.categoryId,
                  isActive: draftFilters.isActive,
                });
              }}
            >
              <div className='admin-filters'>
                <FormField
                  label='Tìm theo tên loại sản phẩm, mã bộ hoặc nguồn'
                  htmlFor='scoring-sets-q'
                  className='admin-filter-field'
                  data-filter-width='search'
                >
                  <Input
                    id='scoring-sets-q'
                    value={draftFilters.q ?? ''}
                    placeholder='Nhập tên loại sản phẩm, mã bộ phiếu hoặc nguồn…'
                    onChange={(event) =>
                      setDraftFilters((old) => ({
                        ...old,
                        q: event.target.value || undefined,
                      }))
                    }
                  />
                </FormField>
                <FormField
                  label='Loại sản phẩm'
                  htmlFor='scoring-sets-category'
                  className='admin-filter-field'
                  data-filter-width='group'
                >
                  <CategoryCombobox
                    id='scoring-sets-category'
                    value={draftFilters.categoryId ?? ''}
                    categories={categories}
                    onValueChange={(value) =>
                      setDraftFilters((old) => ({
                        ...old,
                        categoryId: value || undefined,
                      }))
                    }
                  />
                </FormField>
                <FormField
                  label='Trạng thái'
                  htmlFor='scoring-sets-status'
                  className='admin-filter-field'
                  data-filter-width='status'
                >
                  <Combobox
                    value={
                      draftFilters.isActive === undefined ? ALL : String(draftFilters.isActive)
                    }
                    onValueChange={(value) =>
                      setDraftFilters((old) => ({
                        ...old,
                        isActive: value === ALL ? undefined : value === 'true',
                      }))
                    }
                  >
                    <ComboboxAnchor>
                      <ComboboxInput id='scoring-sets-status' placeholder='Tất cả' />
                      <ComboboxTrigger aria-label='Mở danh sách trạng thái bộ phiếu' />
                    </ComboboxAnchor>
                    <ComboboxContent>
                      <ComboboxEmpty>Không tìm thấy trạng thái.</ComboboxEmpty>
                      <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
                      <ComboboxItem value='true'>Đang áp dụng</ComboboxItem>
                      <ComboboxItem value='false'>Ngừng áp dụng</ComboboxItem>
                    </ComboboxContent>
                  </Combobox>
                </FormField>

                <div className='admin-actions admin-filter-actions'>
            <SearchSubmitButton pending={searchAction.pending} loading={searchAction.loading} />
                  {(appliedSearch.q !== undefined ||
                    appliedSearch.categoryId !== undefined ||
                    appliedSearch.isActive !== undefined) && (
                    <Button
                      type='button'
                      variant='secondary'
                      onClick={() =>
                        applySearch({
                          tab: 'sets',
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
                    loading={setsQuery.isFetching}
                    disabled={setsQuery.isFetching}
                    onClick={() => void setsQuery.refetch()}
                  >
                    Tải lại
                  </Button>
                </div>
              </div>
            </form>

            {setsError && <AlertError title='Không thể tải bộ phiếu' errors={[setsError]} />}
            {(setsQuery.isPending || isClampingPage) && <PageSpin />}
            {!setsQuery.isPending && !isClampingPage && !setsError && sets.length === 0 && (
              <Card className='admin-table-region empty-card'>
                <h2>Không có bộ phiếu phù hợp</h2>
                <p className='text-muted text-sm'>
                  Kiểm tra bộ lọc hoặc phạm vi phân công hiện tại.
                </p>
              </Card>
            )}

            {!setsQuery.isPending && !isClampingPage && !setsError && sets.length > 0 && (
              <div
                className='admin-table-region'
                role='region'
                aria-label='Bảng danh mục bộ phiếu tiêu chí'
                tabIndex={0}
              >
                <DataTable
                  columns={setColumns}
                  data={sets}
                  total={setsMeta?.total ?? sets.length}
                  page={setsMeta?.page ?? requestedPage}
                  pageSize={pageSize}
                  fetching={setsQuery.isFetching}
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
        </TabsContent>

        <TabsContent value={ADMIN_SCORING_TAB.EVALUATIONS}>
          <div className='admin-page'>
            <form
              className='admin-form filter-card admin-filter-panel'
              onSubmit={(event) => {
                event.preventDefault();
                searchAction.submit({
                  tab: ADMIN_SCORING_TAB.EVALUATIONS,
                  page: 1,
                  limit: appliedSearch.limit ?? DEFAULT_PAGE_SIZE,
                  q: draftFilters.q,
                  categoryId: draftFilters.categoryId,
                  status: draftFilters.status,
                  productId: draftFilters.productId,
                  judgeId: draftFilters.judgeId,
                });
              }}
            >
              <div className='admin-filters'>
                <FormField
                  label='Từ khóa (sản phẩm, người chấm, mã phiếu)'
                  htmlFor='scoring-evals-q'
                  className='admin-filter-field'
                  data-filter-width='search'
                >
                  <Input
                    id='scoring-evals-q'
                    value={draftFilters.q ?? ''}
                    placeholder='Nhập tên sản phẩm, tên giám khảo hoặc mã phiếu…'
                    onChange={(event) =>
                      setDraftFilters((old) => ({
                        ...old,
                        q: event.target.value || undefined,
                      }))
                    }
                  />
                </FormField>

                <FormField
                  label='Loại sản phẩm'
                  htmlFor='scoring-evals-category'
                  className='admin-filter-field'
                  data-filter-width='group'
                >
                  <CategoryCombobox
                    id='scoring-evals-category'
                    value={draftFilters.categoryId ?? ''}
                    categories={categories}
                    onValueChange={(value) =>
                      setDraftFilters((old) => ({
                        ...old,
                        categoryId: value || undefined,
                      }))
                    }
                  />
                </FormField>

                <FormField
                  label='Trạng thái phiếu'
                  htmlFor='scoring-evals-status'
                  className='admin-filter-field'
                  data-filter-width='status'
                >
                  <Combobox
                    value={draftFilters.status ?? ALL}
                    onValueChange={(value) =>
                      setDraftFilters((old) => ({
                        ...old,
                        status: value === ALL ? undefined : (value as EvaluationRecordStatus),
                      }))
                    }
                  >
                    <ComboboxAnchor>
                      <ComboboxInput id='scoring-evals-status' placeholder='Tất cả' />
                      <ComboboxTrigger aria-label='Mở danh sách trạng thái phiếu' />
                    </ComboboxAnchor>
                    <ComboboxContent>
                      <ComboboxEmpty>Không tìm thấy trạng thái phiếu.</ComboboxEmpty>
                      <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
                      <ComboboxItem value={EVALUATION_STATUS.SUBMITTED}>Đã nộp</ComboboxItem>
                      <ComboboxItem value={EVALUATION_STATUS.EXCLUDED}>
                        Đã loại (đã gỡ)
                      </ComboboxItem>
                      {canManage && (
                        <ComboboxItem value={EVALUATION_STATUS.IN_PROGRESS}>
                          Đang chấm nháp
                        </ComboboxItem>
                      )}
                    </ComboboxContent>
                  </Combobox>
                </FormField>

                <div className='admin-actions admin-filter-actions'>
                  <SearchSubmitButton pending={searchAction.pending} loading={searchAction.loading} />
                  <Button
                    type='button'
                    variant='secondary'
                    aria-expanded={showEvalAdvanced}
                    aria-controls='admin-evaluations-advanced'
                    onClick={() => setShowEvalAdvanced((open) => !open)}
                  >
                    <Filter className='size-4' aria-hidden='true' />
                    <span>Bộ lọc khác</span>
                  </Button>
                  {(appliedSearch.q !== undefined ||
                    appliedSearch.categoryId !== undefined ||
                    appliedSearch.status !== undefined ||
                    appliedSearch.productId !== undefined ||
                    appliedSearch.judgeId !== undefined) && (
                    <Button
                      type='button'
                      variant='secondary'
                      onClick={() =>
                        applySearch({
                          tab: 'evaluations',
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
                    loading={evaluationsQuery.isFetching}
                    disabled={evaluationsQuery.isFetching}
                    onClick={() => void evaluationsQuery.refetch()}
                  >
                    Tải lại
                  </Button>
                </div>
              </div>

              <div
                id='admin-evaluations-advanced'
                hidden={!showEvalAdvanced}
                className='advanced-filter-grid'
              >
                <FormField label='Mã sản phẩm' htmlFor='scoring-evals-product-id'>
                  <Input
                    id='scoring-evals-product-id'
                    value={draftFilters.productId ?? ''}
                    placeholder='Nhập mã sản phẩm…'
                    onChange={(event) =>
                      setDraftFilters((old) => ({
                        ...old,
                        productId: event.target.value || undefined,
                      }))
                    }
                  />
                </FormField>
                <FormField label='Mã người chấm' htmlFor='scoring-evals-judge-id'>
                  <Input
                    id='scoring-evals-judge-id'
                    value={draftFilters.judgeId ?? ''}
                    placeholder='Nhập mã giám khảo…'
                    onChange={(event) =>
                      setDraftFilters((old) => ({
                        ...old,
                        judgeId: event.target.value || undefined,
                      }))
                    }
                  />
                </FormField>
              </div>
            </form>

            {evaluationsError && (
              <AlertError title='Không thể tải phiếu chấm' errors={[evaluationsError]} />
            )}
            {(evaluationsQuery.isPending || isClampingPage) && <PageSpin />}
            {!evaluationsQuery.isPending &&
              !isClampingPage &&
              !evaluationsError &&
              evaluations.length === 0 && (
                <Card className='admin-table-region empty-card'>
                  <h2>Chưa có phiếu chấm phù hợp</h2>
                  <p className='text-muted text-sm'>
                    Chưa có phiếu chấm nào khớp với điều kiện lọc hiện tại.
                  </p>
                </Card>
              )}

            {!evaluationsQuery.isPending &&
              !isClampingPage &&
              !evaluationsError &&
              evaluations.length > 0 && (
                <div
                  className='admin-table-region'
                  role='region'
                  aria-label='Bảng danh sách phiếu chấm thực tế'
                  tabIndex={0}
                >
                  <DataTable
                    columns={evaluationColumns}
                    data={evaluations}
                    total={evalsMeta?.total ?? evaluations.length}
                    page={evalsMeta?.page ?? requestedPage}
                    pageSize={pageSize}
                    fetching={evaluationsQuery.isFetching}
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
        </TabsContent>
      </Tabs>

      <Sheet open={criteriaDialogOpen} onOpenChange={changeCriteriaDialogOpen}>
        <SheetContent side='right' className='admin-dialog sm:max-w-3xl' data-admin-ui='true'>
          <SheetHeader>
            <SheetTitle>Cấu trúc bộ phiếu</SheetTitle>
            <SheetDescription>
              {selectedSet
                ? selectedSet.categoryName
                : 'Đang tải cấu trúc chi tiết bộ phiếu tiêu chí.'}
            </SheetDescription>
          </SheetHeader>

          <SheetBody>
            {setDetailQuery.isPending && <PageSpin />}
            {setDetailRetry.error && (
              <div className='space-y-2'>
                <AlertError
                  title='Không thể tải cấu trúc bộ phiếu'
                  errors={[setDetailRetry.error]}
                />
                <Button
                  type='button'
                  variant='secondary'
                  size='sm'
                  loading={setDetailRetry.retrying}
                  onClick={() => void setDetailRetry.retry()}
                >
                  Thử lại
                </Button>
              </div>
            )}

            {selectedSet && (
              <div className='grid gap-4'>
                <div className='admin-actions justify-between'>
                  <p className='text-muted text-sm'>
                    {selectedSet.source ?? 'Quyết định 26/2026/QĐ-TTg'} · Phiên bản v
                    {selectedSet.version} · {selectedSet.criterionCount} tiêu chí · Tổng tối đa{' '}
                    {selectedSet.maxScore} điểm
                  </p>
                  <Button asChild size='sm'>
                    <Link to='/print/criteria-sets/$id' params={{ id: selectedSet.id }}>
                      In mẫu trắng A4
                    </Link>
                  </Button>
                </div>
                <CriteriaSetDetailView key={selectedSet.id} criteria={selectedSet.criteria} />
              </div>
            )}
          </SheetBody>
        </SheetContent>
      </Sheet>
    </section>
  );
}
