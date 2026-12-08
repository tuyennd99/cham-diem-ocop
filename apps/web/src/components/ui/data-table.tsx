'use client';

import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import {
  columnFilteringFeature,
  columnVisibilityFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  flexRender,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type CellData,
  type ColumnDef,
  type RowData,
  type SortingState,
  type TableFeatures,
} from '@tanstack/react-table';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsUpDown,
  ChevronUp,
  Loader2,
} from 'lucide-react';
import { DEFAULT_PAGE_SIZE, LIST_PAGE_SIZES } from '@/constants/consts';
import { buildPaginationItems, getPageCount, type DataTableParams } from '@/lib/data-table-utils';
import { cn } from '@/lib/utils';
import { DebouncedInput } from '@/components/debounced-input';
import {
  Pagination,
  PaginationButton,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from '@/components/ui/pagination';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';

// Cột chia theo phần trăm: TanStack `size` chỉ nhận số (px) nên bề rộng % đi
// qua meta.width. Có ít nhất một cột khai báo width thì bảng chuyển table-fixed,
// nhờ vậy truncate trong cell mới có chỗ để cắt.
declare module '@tanstack/react-table' {
  interface ColumnMeta<
    in out TFeatures extends TableFeatures,
    in out TData extends RowData,
    TValue extends CellData = CellData,
  > {
    width?: string;
    align?: 'left' | 'center' | 'right';
    headerClassName?: string;
    cellClassName?: string;
    cellStyle?: CSSProperties;
    isRowHeader?: boolean;
  }
}

export const dataTableFeatures = tableFeatures({
  columnFilteringFeature,
  columnVisibilityFeature,
  globalFilteringFeature,
  rowSortingFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

export type DataTableFeatures = typeof dataTableFeatures;
export type DataTableColumnDef<
  TData extends RowData,
  TValue extends CellData = CellData,
> = ColumnDef<DataTableFeatures, TData, TValue>;

interface DataTableProps<T extends RowData> {
  columns: ColumnDef<DataTableFeatures, T, any>[];
  data: T[];
  /** Total rows across all pages. Required in server mode; ignored client-side. */
  total?: number;
  loading?: boolean;
  /** True while refetching a new page/filter with previous rows still visible. */
  fetching?: boolean;
  /** Controlled 1-based page index for URL-synced server pagination. */
  page?: number;
  /** Requested page and filter scope, separate from placeholder data's page. */
  requestedPage?: number;
  paginationScope?: string;
  /** Controlled page size for URL-synced server pagination. */
  pageSize?: number;
  onPageChange?: (page: number) => void | Promise<void>;
  onPageSizeChange?: (pageSize: number) => void;
  /** Controlled sorting state for URL/server-synced sorting. */
  sorting?: SortingState;
  onSortingChange?: (sorting: SortingState) => void;
  /** Emitted on every page/size/sort/search change in server mode. */
  onParamsChange?: (params: DataTableParams) => void;
  /** true (default) = server-side (manual) pagination; false = client-side over `data`. */
  manual?: boolean;
  /** Keep manual pagination while sorting current data on client. */
  manualSorting?: boolean;
  /** Enable column sorting headers (default false when not needed). */
  enableSorting?: boolean;
  /** Show pagination footer (default true). */
  paginated?: boolean;
  searchable?: boolean;
  searchPlaceholder?: string;
  defaultPageSize?: number;
  pageSizeOptions?: number[];
  getRowId?: (originalRow: T, index: number) => string;
  emptyMessage?: ReactNode;
  footer?: ReactNode;
  className?: string;
  tableClassName?: string;
}

export function DataTable<T extends RowData>({
  columns,
  data,
  total = 0,
  loading = false,
  fetching = false,
  page: controlledPage,
  requestedPage,
  paginationScope,
  pageSize: controlledPageSize,
  onPageChange,
  onPageSizeChange,
  sorting: controlledSorting,
  onSortingChange,
  onParamsChange,
  manual = true,
  manualSorting,
  enableSorting = false,
  paginated = true,
  searchable = false,
  searchPlaceholder = 'Tìm kiếm...',
  defaultPageSize = DEFAULT_PAGE_SIZE,
  pageSizeOptions = LIST_PAGE_SIZES,
  getRowId,
  emptyMessage = 'Không có dữ liệu',
  footer,
  className,
  tableClassName,
}: DataTableProps<T>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const sorting = controlledSorting ?? internalSorting;
  const [globalFilter, setGlobalFilter] = useState('');
  const [internalPagination, setInternalPagination] = useState({
    pageIndex: (controlledPage ?? 1) - 1,
    pageSize: controlledPageSize ?? defaultPageSize,
  });
  const [pageAction, setPageAction] = useState<{
    control: 'previous' | 'next' | number;
    page: number;
    scope: string;
    navigationComplete: boolean;
  } | null>(null);

  const pagination = {
    pageIndex:
      controlledPage !== undefined ? Math.max(0, controlledPage - 1) : internalPagination.pageIndex,
    pageSize: controlledPageSize !== undefined ? controlledPageSize : internalPagination.pageSize,
  };

  const handlePaginationChange = useCallback(
    (updater: typeof pagination | ((prev: typeof pagination) => typeof pagination)) => {
      const next = typeof updater === 'function' ? updater(pagination) : updater;
      setInternalPagination(next);
      if (next.pageSize !== pagination.pageSize) {
        // onPageSizeChange resets to page 1 atomically in URL-controlled parents;
        // firing onPageChange(1) immediately after would clobber the new limit with a stale closure.
        onPageSizeChange?.(next.pageSize);
        return;
      }
      if (next.pageIndex !== pagination.pageIndex) {
        return onPageChange?.(next.pageIndex + 1);
      }
    },
    [pagination, onPageChange, onPageSizeChange],
  );

  // Reset to first page when the (debounced) search changes.
  const handleSearch = useCallback(
    (value: string) => {
      handlePaginationChange((p) => ({ ...p, pageIndex: 0 }));
      setGlobalFilter(value);
    },
    [handlePaginationChange],
  );

  const effectiveManualPagination = manual || !paginated;
  const effectiveManualSorting = manualSorting ?? (manual && Boolean(onSortingChange));

  const table = useTable({
    features: dataTableFeatures,
    data,
    columns,
    getRowId,
    enableSorting,
    state: { sorting, globalFilter, pagination },
    onSortingChange: (updater) => {
      const next = typeof updater === 'function' ? updater(sorting) : updater;
      setInternalSorting(next);
      if (onSortingChange) {
        onSortingChange(next);
      } else {
        handlePaginationChange((p) => ({ ...p, pageIndex: 0 }));
      }
    },
    onPaginationChange: handlePaginationChange,
    onGlobalFilterChange: setGlobalFilter,
    manualPagination: effectiveManualPagination,
    manualSorting: effectiveManualSorting,
    manualFiltering: manual,
    pageCount: manual ? getPageCount(total, pagination.pageSize) : undefined,
  });

  // In server mode, report state changes so the parent can refetch.
  useEffect(() => {
    if (!manual || !onParamsChange) return;
    const sort = sorting[0] ?? null;
    onParamsChange({
      page: pagination.pageIndex + 1,
      limit: pagination.pageSize,
      sort: sort ? { id: sort.id, desc: sort.desc } : null,
      search: globalFilter,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manual, pagination.pageIndex, pagination.pageSize, sorting, globalFilter]);

  const rows = table.getRowModel().rows;
  const leafColumns = table.getVisibleLeafColumns();
  const fixed = leafColumns.some((column) => column.columnDef.meta?.width);
  const pageCount = Math.max(1, table.getPageCount());
  const currentPage = table.state.pagination.pageIndex + 1;
  const paginationItems =
    paginated && pageCount > 1 ? buildPaginationItems(currentPage, pageCount) : [];
  const controlsDisabled = loading || fetching || Boolean(pageAction);
  const pageActionLoading = Boolean(
    pageAction?.navigationComplete &&
    requestedPage === pageAction.page &&
    paginationScope === pageAction.scope &&
    fetching,
  );
  useEffect(() => {
    if (!pageAction?.navigationComplete) return;
    if (requestedPage !== pageAction.page || paginationScope !== pageAction.scope || !fetching) {
      setPageAction(null);
    }
  }, [pageAction, requestedPage, paginationScope, fetching]);

  function changePage(page: number, control: 'previous' | 'next' | number) {
    if (controlsDisabled || page === currentPage) return;
    const navigation = handlePaginationChange({ ...pagination, pageIndex: page - 1 });
    if (!manual || requestedPage === undefined || paginationScope === undefined || !navigation) {
      return;
    }
    const action = { control, page, scope: paginationScope, navigationComplete: false };
    setPageAction(action);
    void Promise.resolve(navigation).then(
      () =>
        setPageAction((current) =>
          current === action ? { ...action, navigationComplete: true } : current,
        ),
      () => setPageAction((current) => (current === action ? null : current)),
    );
  }
  const effectiveTotal = manual ? total : data.length;
  const startRow = effectiveTotal > 0 ? (currentPage - 1) * pagination.pageSize + 1 : 0;
  const endRow = effectiveTotal > 0 ? Math.min(effectiveTotal, startRow + rows.length - 1) : 0;

  return (
    <div className={cn(searchable && 'space-y-3', className)}>
      {searchable && (
        <DebouncedInput
          value={globalFilter}
          onValueChange={handleSearch}
          delay={300}
          placeholder={searchPlaceholder}
          className='max-w-xs'
        />
      )}

      {/* TableCell/TableHead mặc định p-2 nên ô đầu (thường là checkbox) chỉ
       * cách viền 8px, nhìn như dính viền. Nới ô đầu và ô cuối của mọi hàng. */}
      <div className='relative'>
        {fetching && !loading && (
          <div
            role='status'
            aria-label='Đang tải dữ liệu'
            className='bg-background/40 pointer-events-none absolute inset-0 z-10 flex items-center justify-center rounded-[inherit]'
          >
            <Loader2 className='text-primary size-6 animate-spin' aria-hidden='true' />
          </div>
        )}
        <Table
          aria-busy={controlsDisabled || undefined}
          className={cn(
            'admin-data-table [&_tr>*:first-child]:pl-4 [&_tr>*:last-child]:pr-4',
            fixed && 'table-fixed',
            tableClassName,
          )}
        >
          <TableHeader>
            {table.getHeaderGroups().map((hg) => (
              <TableRow key={hg.id}>
                {hg.headers.map((header) => {
                  if (header.rowSpan === 0) return null;
                  const meta = header.column.columnDef.meta;
                  const canSort = !header.isPlaceholder && header.column.getCanSort();
                  const dir = header.column.getIsSorted();
                  return (
                    <TableHead
                      key={header.id}
                      scope={header.colSpan > 1 ? 'colgroup' : 'col'}
                      colSpan={header.colSpan > 1 ? header.colSpan : undefined}
                      rowSpan={header.rowSpan > 1 ? header.rowSpan : undefined}
                      className={meta?.headerClassName}
                      style={{
                        width: meta?.width,
                        textAlign: meta?.align,
                      }}
                    >
                      {canSort ? (
                        <button
                          type='button'
                          className={cn(
                            'hover:text-foreground flex cursor-pointer items-center gap-1 transition-colors select-none',
                            meta?.align === 'right' && 'ml-auto',
                          )}
                          onClick={header.column.getToggleSortingHandler()}
                        >
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {dir === 'asc' ? (
                            <ChevronUp className='size-4' />
                          ) : dir === 'desc' ? (
                            <ChevronDown className='size-4' />
                          ) : (
                            <ChevronsUpDown className='size-4 opacity-50' />
                          )}
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </TableHead>
                  );
                })}
              </TableRow>
            ))}
          </TableHeader>

          <TableBody className={cn(fetching && !loading && 'opacity-60 transition-opacity')}>
            {loading ? (
              Array.from({ length: pagination.pageSize }).map((_, r) => (
                <TableRow key={`sk-${r}`}>
                  {leafColumns.map((col) => (
                    <TableCell key={col.id}>
                      <Skeleton className='h-4 w-full' />
                    </TableCell>
                  ))}
                </TableRow>
              ))
            ) : rows.length === 0 ? (
              <TableRow>
                <TableCell
                  colSpan={Math.max(1, leafColumns.length)}
                  className='text-muted-foreground h-24 text-center'
                >
                  {emptyMessage}
                </TableCell>
              </TableRow>
            ) : (
              rows.map((row) => (
                <TableRow key={row.id}>
                  {row.getVisibleCells().map((cell) => {
                    const meta = cell.column.columnDef.meta;
                    const cellContent = flexRender(cell.column.columnDef.cell, cell.getContext());
                    const cellStyle: CSSProperties = {
                      textAlign: meta?.align,
                      ...meta?.cellStyle,
                    };
                    // if (meta?.isRowHeader) {
                    //   return (
                    //     <th
                    //       key={cell.id}
                    //       scope='row'
                    //       className={cn(
                    //         'p-3 align-middle font-semibold',
                    //         meta.cellClassName,
                    //       )}
                    //       style={cellStyle}
                    //     >
                    //       {cellContent}
                    //     </th>
                    //   );
                    // }
                    return (
                      <TableCell key={cell.id} className={meta?.cellClassName} style={cellStyle}>
                        {cellContent}
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))
            )}
          </TableBody>

          {footer && <TableFooter>{footer}</TableFooter>}
        </Table>
      </div>

      {paginated && (
        <div className='table-footer flex flex-wrap items-center justify-between gap-3'>
          <div className='min-w-fit flex-1'>
            {effectiveTotal > 0 && (
              <p
                aria-live='polite'
                className='text-muted-foreground m-0 text-xs whitespace-nowrap tabular-nums'
              >
                {rows.length > 0
                  ? `Hiển thị ${startRow}–${Math.max(startRow, endRow)} / ${effectiveTotal}`
                  : `Tổng ${effectiveTotal}`}
              </p>
            )}
          </div>

          {pageCount > 1 && (
            <Pagination className='shrink-0'>
              <PaginationContent>
                <PaginationItem>
                  <PaginationButton
                    aria-label='Trang trước'
                    disabled={
                      loading ||
                      (!table.getCanPreviousPage() &&
                        !(pageActionLoading && pageAction?.control === 'previous'))
                    }
                    aria-disabled={controlsDisabled || undefined}
                    loading={pageActionLoading && pageAction?.control === 'previous'}
                    onClick={() => changePage(currentPage - 1, 'previous')}
                    className='px-2'
                  >
                    <ChevronLeft className='size-4' aria-hidden='true' />
                  </PaginationButton>
                </PaginationItem>

                {paginationItems.map((item, index) =>
                  item === 'ellipsis' ? (
                    <PaginationItem key={`ellipsis-${index}`} className='hidden sm:block'>
                      <PaginationEllipsis />
                    </PaginationItem>
                  ) : (
                    <PaginationItem key={item} className='hidden sm:block'>
                      <PaginationButton
                        isActive={item === currentPage}
                        aria-label={`Trang ${item}`}
                        disabled={loading}
                        aria-disabled={controlsDisabled || undefined}
                        loading={pageActionLoading && pageAction?.control === item}
                        onClick={() => changePage(item, item)}
                      >
                        {item}
                      </PaginationButton>
                    </PaginationItem>
                  ),
                )}

                <PaginationItem className='sm:hidden'>
                  <span className='text-muted-foreground px-2 text-xs whitespace-nowrap tabular-nums'>
                    Trang {currentPage} / {pageCount}
                  </span>
                </PaginationItem>

                <PaginationItem>
                  <PaginationButton
                    aria-label='Trang sau'
                    disabled={
                      loading ||
                      (!table.getCanNextPage() &&
                        !(pageActionLoading && pageAction?.control === 'next'))
                    }
                    aria-disabled={controlsDisabled || undefined}
                    loading={pageActionLoading && pageAction?.control === 'next'}
                    onClick={() => changePage(currentPage + 1, 'next')}
                    className='px-2'
                  >
                    <ChevronRight className='size-4' aria-hidden='true' />
                  </PaginationButton>
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          )}

          <div className='flex min-w-fit flex-1 justify-end'>
            <div className='w-32 shrink-0'>
              <Select
                value={String(table.state.pagination.pageSize)}
                disabled={loading}
                onValueChange={(v) => {
                  if (controlsDisabled) return;
                  const nextSize = Number(v);
                  if (Number.isFinite(nextSize) && nextSize > 0) {
                    handlePaginationChange({ pageIndex: 0, pageSize: nextSize });
                  }
                }}
              >
                <SelectTrigger
                  aria-label='Số dòng mỗi trang'
                  aria-disabled={fetching || undefined}
                  className={cn('whitespace-nowrap', fetching && 'pointer-events-none opacity-50')}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {pageSizeOptions.map((opt) => (
                    <SelectItem key={opt} value={String(opt)}>
                      {opt} / trang
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
