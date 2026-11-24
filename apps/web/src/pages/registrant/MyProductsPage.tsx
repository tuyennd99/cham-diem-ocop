import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import type { AdminProductQuery, ProductStatus } from '@ocop/shared';
import { Link } from '@tanstack/react-router';
import { Eye, Filter, Inbox, Pencil, Plus, RotateCcw, Send, Tag, Trash2 } from 'lucide-react';
import AlertError from '@/components/alert-error';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { FormField } from '@/components/form-field';
import { ImagePreviewDialog, type ImagePreviewItem } from '@/components/image-preview-dialog';
import PageSpin from '@/components/page-spin';
import {
  DEFAULT_PRODUCT_LIST_SEARCH,
  deriveProductListDateInputs,
  formatDateBasisLabel,
  formatProductStatusBadge,
  formatRegistrationType,
} from '@/components/products/product-display';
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
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import {
  ADMIN_MODAL_ACTION,
  ALL,
  ATTACHMENT_TYPE,
  PRODUCT_DATE_BASIS,
  PRODUCT_PUBLICATION_STATE,
  PRODUCT_REGISTRATION_TYPE,
  PRODUCT_SORT_BY,
  PRODUCT_STATUS,
  PRODUCT_WORKSPACE_MODE,
  SORT_DIRECTION,
} from '../../constants/consts';
import { REGISTRANT_PRODUCT_STATUS_LABEL } from '../../constants/product-status';
import { useClampPage, usePaginatedList } from '../../hooks/use-paginated-list';
import { PageContainer, PageHeader } from '../../layouts';
import {
  formatDate,
  nextVietnameseDayIso,
  vietnameseDayRange,
  vietnameseDayStartIso,
} from '../../lib/admin-date';
import {
  parseAdminProductSearch,
  toMyProductApiQuery,
  type AdminProductSearch,
} from '../../lib/admin-search';
import { errorText, messageOf } from '../../lib/api-error';
import {
  displayProductCode,
  formatExactScore,
  formatStarRatingLabel,
} from '../../lib/print-format';
import { getSavedProductSubmitIssues } from '../../lib/save-product-draft';
import { useCategories } from '../../queries/common';
import { useMyProductMutations, useMyProducts } from '../../queries/registrant';
import type { RegistrantProduct } from '../../types/registrant';
import { PrivateAttachmentThumbnail } from './AttachmentLink';

interface MyProductsPageProps {
  search?: AdminProductSearch;
  onSearchChange?: (next: AdminProductSearch) => void;
}

export function MyProductsPage({
  search: controlledSearch,
  onSearchChange,
}: MyProductsPageProps = {}) {
  const ownerMutations = useMyProductMutations();
  const {
    appliedSearch,
    applySearch,
    page: requestedPage,
    pageSize,
    setPage: changePage,
    setPageSize,
    sorting,
    setSorting,
  } = usePaginatedList<AdminProductSearch>({
    search: controlledSearch,
    onSearchChange,
    parseSearch: parseAdminProductSearch,
    defaultSearch: DEFAULT_PRODUCT_LIST_SEARCH,
    defaultSortBy: PRODUCT_SORT_BY.SUBMITTED_AT,
    defaultSortDirection: SORT_DIRECTION.DESC,
  });

  const [draftFilters, setDraftFilters] = useState<AdminProductSearch>(appliedSearch);
  const [dateRange, setDateRange] = useState(() => deriveProductListDateInputs(appliedSearch));
  const [filterError, setFilterError] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmState, setConfirmState] = useState<{
    mode: typeof ADMIN_MODAL_ACTION.SUBMIT | typeof ADMIN_MODAL_ACTION.DELETE;
    product: RegistrantProduct;
  } | null>(null);
  const [previewGallery, setPreviewGallery] = useState<{
    items: ImagePreviewItem[];
    index: number;
    label: string;
  } | null>(null);

  useEffect(() => {
    setDraftFilters(appliedSearch);
    setDateRange(deriveProductListDateInputs(appliedSearch));
    setFilterError('');
  }, [appliedSearch]);

  const publicCategoriesQuery = useCategories(true);
  const ownerApiQuery = toMyProductApiQuery(appliedSearch);
  const ownerListQuery = useMyProducts(ownerApiQuery, true);

  const loadError = ownerListQuery.error;
  const loading = ownerListQuery.isPending;
  const isFetching = ownerListQuery.isFetching;
  const refetch = ownerListQuery.refetch;
  const error = errorText(loadError);

  const categories = publicCategoriesQuery.data ?? [];
  const ownerStatusCounts = ownerListQuery.data?.meta?.statusCounts ?? {
    total: 0,
    DRAFT: 0,
    SUBMITTED: 0,
    RETURNED: 0,
    APPROVED: 0,
    SCORING: 0,
    COMPLETED: 0,
  };

  const data = ownerListQuery.data?.data ?? [];
  const totalCount = ownerListQuery.data?.meta?.total ?? data.length;
  const currentPage = ownerListQuery.data?.meta?.page ?? requestedPage;

  useClampPage(requestedPage, Math.max(1, Math.ceil(totalCount / pageSize)), loading, changePage);

  async function executeOwnerConfirm() {
    if (!confirmState || busy) return;
    const { mode: confirmMode, product } = confirmState;
    setBusy(true);
    setActionError('');
    try {
      if (confirmMode === ADMIN_MODAL_ACTION.DELETE) {
        await ownerMutations.remove(product.id);
      } else {
        const issues = getSavedProductSubmitIssues(product);
        if (issues.length > 0) {
          setActionError(issues[0]);
          return;
        }
        await ownerMutations.submit(product.id);
      }
      setConfirmState(null);
    } catch (cause) {
      setActionError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  const statusOptions: Array<{ value: ProductStatus | undefined; label: string }> = [
    { value: undefined, label: 'Tất cả hồ sơ' },
    { value: PRODUCT_STATUS.DRAFT, label: REGISTRANT_PRODUCT_STATUS_LABEL.DRAFT },
    { value: PRODUCT_STATUS.SUBMITTED, label: REGISTRANT_PRODUCT_STATUS_LABEL.SUBMITTED },
    { value: PRODUCT_STATUS.RETURNED, label: REGISTRANT_PRODUCT_STATUS_LABEL.RETURNED },
    { value: PRODUCT_STATUS.APPROVED, label: REGISTRANT_PRODUCT_STATUS_LABEL.APPROVED },
    { value: PRODUCT_STATUS.SCORING, label: REGISTRANT_PRODUCT_STATUS_LABEL.SCORING },
    { value: PRODUCT_STATUS.COMPLETED, label: REGISTRANT_PRODUCT_STATUS_LABEL.COMPLETED },
  ];

  const productColumns = useMemo<DataTableColumnDef<RegistrantProduct>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Sản phẩm / Mã hồ sơ',
        cell: ({ row }) => {
          const product = row.original;
          const imageAttachments = product.attachments.filter(
            (file) => file.type === ATTACHMENT_TYPE.IMAGE,
          );
          const image = imageAttachments[0];
          return (
            <div className='product-cell'>
              {image ? (
                <button
                  type='button'
                  className='product-thumb cursor-zoom-in overflow-hidden p-0'
                  aria-label={`Xem phóng to ảnh ${product.name}`}
                  onClick={() =>
                    setPreviewGallery({
                      items: imageAttachments.map((file, idx) => ({
                        kind: 'private',
                        id: file.id,
                        name:
                          'fileName' in file && typeof file.fileName === 'string' && file.fileName
                            ? file.fileName
                            : `${product.name} — Ảnh ${idx + 1}`,
                        mode: PRODUCT_WORKSPACE_MODE.OWNER,
                        productId: product.id,
                      })),
                      index: 0,
                      label: `Hồ sơ: ${product.name}`,
                    })
                  }
                >
                  <PrivateAttachmentThumbnail
                    mode={PRODUCT_WORKSPACE_MODE.OWNER}
                    productId={product.id}
                    attachmentId={image.id}
                    name={product.name}
                    className='size-full object-cover'
                  />
                </button>
              ) : (
                <div
                  className='product-thumb text-muted flex items-center justify-center'
                  aria-hidden='true'
                >
                  <Tag className='size-5 opacity-40' />
                </div>
              )}
              <div>
                <div className='product-title'>{product.name}</div>
                <div className='product-code'>
                  <span title={product.id}>{displayProductCode(product)}</span>
                </div>
                <Badge variant='secondary' className='mt-1'>
                  {product.category.name}
                </Badge>
              </div>
            </div>
          );
        },
      },
      {
        id: PRODUCT_SORT_BY.SUBMITTED_AT,
        accessorFn: (row) => row.submittedAt ?? row.updatedAt ?? '',
        header: 'Địa bàn / Cập nhật',
        cell: ({ row }) => {
          const product = row.original;
          const year = product.formData?.assessmentYear as string | number | undefined;
          const registrationType = product.formData?.registrationType;
          return (
            <div>
              <div className='text-fg font-medium'>
                {product.locality?.name ?? 'Chưa gắn địa bàn'}
                {product.locality ? ` · ${product.locality.provinceName}` : ''}
              </div>
              <div className='text-muted mt-0.5 text-xs'>
                Năm {year ?? '—'} · {formatRegistrationType(registrationType)} ·{' '}
                {product.submittedAt
                  ? `Đã nộp ${formatDate(product.submittedAt)}`
                  : `Cập nhật ${formatDate(product.updatedAt)}`}
              </div>
            </div>
          );
        },
      },
      {
        accessorKey: 'status',
        header: 'Trạng thái',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => formatProductStatusBadge(row.original.status, true),
      },
      {
        id: PRODUCT_SORT_BY.FINAL_SCORE,
        accessorFn: (row) => row.finalScore ?? -1,
        header: 'Kết quả',
        meta: {
          align: 'right',
          cellStyle: { fontVariantNumeric: 'tabular-nums' },
        },
        cell: ({ row }) => {
          const product = row.original;
          if (product.publicationState === PRODUCT_PUBLICATION_STATE.UPDATING) {
            return <span className='text-muted text-xs'>Đang cập nhật kết quả</span>;
          }
          if (
            product.status === PRODUCT_STATUS.COMPLETED &&
            product.publicationState !== PRODUCT_PUBLICATION_STATE.PUBLISHED
          ) {
            return <span className='text-muted text-xs'>Chờ công bố kết quả</span>;
          }
          return product.status === PRODUCT_STATUS.COMPLETED && product.finalScore !== null ? (
            <div>
              <div className='score-val'>{formatExactScore(product.finalScore)} điểm</div>
              <div className='text-muted mt-0.5 text-xs'>
                {formatStarRatingLabel(product.starRating)}
              </div>
            </div>
          ) : (
            <span className='text-muted text-xs'>Chưa có kết quả</span>
          );
        },
      },
      {
        id: 'actions',
        header: 'Thao tác',
        enableSorting: false,
        meta: { align: 'center' },
        cell: ({ row }) => {
          const ownerProduct = row.original;
          return (
            <div className='admin-table-actions admin-table-actions--icons min-w-24'>
              <Tooltip>
                <TooltipTrigger asChild>
                  <Button asChild variant='secondary' size='icon-sm'>
                    <Link
                      to='/my/products/$id'
                      params={{ id: ownerProduct.id }}
                      aria-label={`Mở hồ sơ ${ownerProduct.name}`}
                    >
                      <Eye className='size-4' aria-hidden='true' />
                    </Link>
                  </Button>
                </TooltipTrigger>
                <TooltipContent>Mở hồ sơ</TooltipContent>
              </Tooltip>
              {(ownerProduct.status === PRODUCT_STATUS.DRAFT ||
                ownerProduct.status === PRODUCT_STATUS.RETURNED) && (
                <>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button asChild variant='secondary' size='icon-sm'>
                        <Link
                          to='/my/products/$id/edit'
                          params={{ id: ownerProduct.id }}
                          aria-label={
                            ownerProduct.status === PRODUCT_STATUS.RETURNED
                              ? `Chỉnh sửa hồ sơ bị trả lại ${ownerProduct.name}`
                              : `Sửa bản nháp ${ownerProduct.name}`
                          }
                        >
                          <Pencil className='size-4' aria-hidden='true' />
                        </Link>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {ownerProduct.status === PRODUCT_STATUS.RETURNED
                        ? 'Chỉnh sửa hồ sơ'
                        : 'Sửa bản nháp'}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type='button'
                        variant='primary'
                        size='icon-sm'
                        disabled={busy}
                        aria-label={
                          ownerProduct.status === PRODUCT_STATUS.RETURNED
                            ? `Nộp lại hồ sơ ${ownerProduct.name}`
                            : `Nộp hồ sơ ${ownerProduct.name}`
                        }
                        onClick={() =>
                          setConfirmState({
                            mode: ADMIN_MODAL_ACTION.SUBMIT,
                            product: ownerProduct,
                          })
                        }
                      >
                        <Send className='size-4' aria-hidden='true' />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {ownerProduct.status === PRODUCT_STATUS.RETURNED
                        ? 'Nộp lại hồ sơ'
                        : 'Nộp hồ sơ'}
                    </TooltipContent>
                  </Tooltip>
                </>
              )}
              {ownerProduct.status === PRODUCT_STATUS.DRAFT && (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <Button
                      type='button'
                      variant='destructive'
                      size='icon-sm'
                      disabled={busy}
                      aria-label={`Xóa bản nháp ${ownerProduct.name}`}
                      onClick={() =>
                        setConfirmState({
                          mode: ADMIN_MODAL_ACTION.DELETE,
                          product: ownerProduct,
                        })
                      }
                    >
                      <Trash2 className='size-4' aria-hidden='true' />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>Xóa bản nháp</TooltipContent>
                </Tooltip>
              )}
            </div>
          );
        },
      },
    ],
    [busy],
  );

  function handleStatusSelect(status: ProductStatus | undefined) {
    applySearch({
      ...appliedSearch,
      page: 1,
      status,
    });
  }

  function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFilterError('');

    let nextFrom = draftFilters.from;
    let nextToExclusive = draftFilters.toExclusive;

    try {
      if (dateRange.fromTouched || dateRange.toTouched) {
        if (dateRange.from && dateRange.to) {
          const range = vietnameseDayRange(dateRange.from, dateRange.to);
          nextFrom = dateRange.fromTouched ? range.from : (draftFilters.from ?? range.from);
          nextToExclusive = dateRange.toTouched
            ? range.toExclusive
            : (draftFilters.toExclusive ?? range.toExclusive);
        } else if (dateRange.from) {
          nextFrom = dateRange.fromTouched
            ? vietnameseDayStartIso(dateRange.from)
            : draftFilters.from;
          if (dateRange.toTouched) nextToExclusive = undefined;
        } else if (dateRange.to) {
          if (dateRange.fromTouched) nextFrom = undefined;
          nextToExclusive = dateRange.toTouched
            ? nextVietnameseDayIso(dateRange.to)
            : draftFilters.toExclusive;
        } else {
          nextFrom = undefined;
          nextToExclusive = undefined;
        }
      }

      if (nextFrom && nextToExclusive && Date.parse(nextFrom) >= Date.parse(nextToExclusive)) {
        setFilterError('Từ ngày không được lớn hơn Đến ngày.');
        return;
      }

      applySearch({
        ...draftFilters,
        page: 1,
        from: nextFrom,
        toExclusive: nextToExclusive,
      });
    } catch (cause) {
      setFilterError(cause instanceof Error ? cause.message : 'Bộ lọc ngày không hợp lệ.');
    }
  }

  function resetFilters() {
    setFilterError('');
    applySearch({ page: 1, limit: pageSize });
  }

  const appliedChips: Array<{ key: string; label: string }> = [];
  if (appliedSearch.q) {
    appliedChips.push({ key: 'q', label: `Từ khóa: ${appliedSearch.q}` });
  }
  if (appliedSearch.categoryId) {
    const catLabel =
      categories.find((item) => item.id === appliedSearch.categoryId)?.name ??
      appliedSearch.categoryId;
    appliedChips.push({ key: 'categoryId', label: `Phân loại: ${catLabel}` });
  }
  if (appliedSearch.registrationType) {
    appliedChips.push({
      key: 'registrationType',
      label: `Loại đăng ký: ${formatRegistrationType(appliedSearch.registrationType)}`,
    });
  }
  if (appliedSearch.assessmentYear) {
    appliedChips.push({
      key: 'assessmentYear',
      label: `Năm đánh giá: ${appliedSearch.assessmentYear}`,
    });
  }
  if (appliedSearch.starRating) {
    appliedChips.push({
      key: 'starRating',
      label: formatStarRatingLabel(appliedSearch.starRating),
    });
  }
  if (appliedSearch.from || appliedSearch.toExclusive) {
    const basisText = formatDateBasisLabel(appliedSearch.dateBasis);
    const boundsText = [
      appliedSearch.from ? `từ ${appliedSearch.from}` : null,
      appliedSearch.toExclusive ? `đến trước ${appliedSearch.toExclusive}` : null,
    ]
      .filter(Boolean)
      .join(' ');
    appliedChips.push({
      key: 'dateRange',
      label: `${basisText}: ${boundsText}`,
    });
  }

  const hasActiveFilters = appliedChips.length > 0 || Boolean(appliedSearch.status);
  const currentCategoryOptionMissing =
    Boolean(draftFilters.categoryId) &&
    !categories.some((item) => item.id === draftFilters.categoryId);

  const confirmSubmitIssues =
    confirmState?.mode === ADMIN_MODAL_ACTION.SUBMIT
      ? getSavedProductSubmitIssues(confirmState.product)
      : [];

  return (
    <PageContainer>
      <PageHeader
        title='Hồ sơ của tôi'
        description='Theo dõi hồ sơ sản phẩm, tiến độ chấm điểm và mức sao đạt được.'
        actions={
          <Button asChild>
            <Link to='/my/products/new'>
              <Plus className='size-4' aria-hidden='true' />
              <span>Tạo hồ sơ</span>
            </Link>
          </Button>
        }
      />

      {!loading && !error && ownerStatusCounts.RETURNED > 0 && (
        <div className='registrant-returned-banner' role='status'>
          <div>
            <strong>
              Có {ownerStatusCounts.RETURNED} hồ sơ bị trả lại cần bổ sung hoặc chỉnh sửa
            </strong>
            <p>
              Vui lòng mở hồ sơ để xem lý do trả lại, cập nhật thông tin minh chứng và nộp lại cho
              hội đồng.
            </p>
          </div>
          {appliedSearch.status !== PRODUCT_STATUS.RETURNED && (
            <Button
              type='button'
              variant='secondary'
              size='sm'
              onClick={() => handleStatusSelect(PRODUCT_STATUS.RETURNED)}
            >
              Xem hồ sơ bị trả lại ({ownerStatusCounts.RETURNED})
            </Button>
          )}
        </div>
      )}

      {!loading && !error && ownerStatusCounts.total > 0 && (
        <div
          className='registrant-summary-strip'
          role='group'
          aria-label='Tóm tắt số lượng hồ sơ theo trạng thái'
        >
          <button
            type='button'
            className='registrant-summary-card'
            aria-pressed={!appliedSearch.status}
            onClick={() => handleStatusSelect(undefined)}
          >
            <span>Tất cả hồ sơ</span>
            <strong>{ownerStatusCounts.total}</strong>
          </button>
          <button
            type='button'
            className='registrant-summary-card'
            aria-pressed={appliedSearch.status === PRODUCT_STATUS.DRAFT}
            onClick={() => handleStatusSelect(PRODUCT_STATUS.DRAFT)}
          >
            <span>{REGISTRANT_PRODUCT_STATUS_LABEL.DRAFT}</span>
            <strong>{ownerStatusCounts.DRAFT}</strong>
          </button>
          <button
            type='button'
            className='registrant-summary-card'
            aria-pressed={appliedSearch.status === PRODUCT_STATUS.SUBMITTED}
            onClick={() => handleStatusSelect(PRODUCT_STATUS.SUBMITTED)}
          >
            <span>{REGISTRANT_PRODUCT_STATUS_LABEL.SUBMITTED}</span>
            <strong>{ownerStatusCounts.SUBMITTED}</strong>
          </button>
        </div>
      )}

      <div className='status-tabs' role='group' aria-label='Lọc nhanh theo trạng thái hồ sơ'>
        {statusOptions.map((option) => {
          const pressed = (appliedSearch.status ?? undefined) === option.value;
          const count = option.value ? ownerStatusCounts[option.value] : ownerStatusCounts.total;
          return (
            <button
              key={option.value ?? ALL}
              type='button'
              aria-pressed={pressed}
              className={`tab-item ${pressed ? 'active' : ''}`}
              onClick={() => handleStatusSelect(option.value)}
            >
              {option.label}
              {!loading ? ` (${count})` : ''}
            </button>
          );
        })}
      </div>

      <form className='admin-form filter-card admin-filter-panel' onSubmit={submitFilters}>
        <div className='admin-filters'>
          <FormField
            label='Tìm sản phẩm hoặc mã hồ sơ'
            htmlFor='my-product-q'
            className='admin-filter-field'
            data-filter-width='search'
          >
            <Input
              id='my-product-q'
              placeholder='Nhập tên sản phẩm hoặc mã hồ sơ…'
              value={draftFilters.q ?? ''}
              maxLength={100}
              onChange={(event) =>
                setDraftFilters((old) => ({ ...old, q: event.target.value || undefined }))
              }
            />
          </FormField>

          <FormField
            label='Danh mục sản phẩm'
            htmlFor='my-product-category'
            className='admin-filter-field'
            data-filter-width='group'
          >
            <Combobox
              value={draftFilters.categoryId ?? ALL}
              onValueChange={(value) =>
                setDraftFilters((old) => ({
                  ...old,
                  categoryId: value === ALL ? undefined : value,
                }))
              }
            >
              <ComboboxAnchor>
                <ComboboxInput id='my-product-category' placeholder='Tất cả danh mục' />
                <ComboboxTrigger aria-label='Mở danh sách danh mục' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy danh mục phù hợp.</ComboboxEmpty>
                <ComboboxItem value={ALL}>Tất cả danh mục</ComboboxItem>
                {currentCategoryOptionMissing && draftFilters.categoryId && (
                  <ComboboxItem value={draftFilters.categoryId}>
                    {`Mã danh mục: ${draftFilters.categoryId}`}
                  </ComboboxItem>
                )}
                {categories.map((category) => (
                  <ComboboxItem key={category.id} value={category.id}>
                    {category.name}
                  </ComboboxItem>
                ))}
              </ComboboxContent>
            </Combobox>
          </FormField>

          <div className='admin-actions admin-filter-actions'>
            <Button type='submit'>Áp dụng</Button>
            <Button
              type='button'
              variant='secondary'
              aria-expanded={showAdvanced}
              aria-controls='my-product-advanced'
              onClick={() => setShowAdvanced((open) => !open)}
            >
              <Filter className='size-4' aria-hidden='true' />
              <span>Bộ lọc khác</span>
              {appliedChips.length > 0 && (
                <span className='admin-filter-count'>{appliedChips.length}</span>
              )}
            </Button>
            {appliedChips.length > 0 && (
              <Button type='button' variant='secondary' onClick={resetFilters}>
                <RotateCcw className='size-4' aria-hidden='true' />
                <span>Xóa bộ lọc</span>
              </Button>
            )}
          </div>
        </div>

        <div id='my-product-advanced' hidden={!showAdvanced} className='advanced-filter-grid'>
          <FormField label='Loại đăng ký' htmlFor='my-product-registration-type'>
            <Combobox
              value={draftFilters.registrationType ?? ALL}
              onValueChange={(value) =>
                setDraftFilters((old) => ({
                  ...old,
                  registrationType: (value === ALL
                    ? undefined
                    : value) as AdminProductQuery['registrationType'],
                }))
              }
            >
              <ComboboxAnchor>
                <ComboboxInput
                  id='my-product-registration-type'
                  placeholder='Tất cả loại đăng ký'
                />
                <ComboboxTrigger aria-label='Mở danh sách loại đăng ký' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy loại đăng ký.</ComboboxEmpty>
                <ComboboxItem value={ALL}>Tất cả loại đăng ký</ComboboxItem>
                <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.FIRST}>Lần đầu</ComboboxItem>
                <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.UPGRADE}>Nâng hạng</ComboboxItem>
                <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.REASSESSMENT}>
                  Đánh giá lại
                </ComboboxItem>
              </ComboboxContent>
            </Combobox>
          </FormField>

          <FormField label='Năm đánh giá' htmlFor='my-product-assessment-year'>
            <Input
              id='my-product-assessment-year'
              type='number'
              min={2020}
              max={2100}
              placeholder='2026'
              value={draftFilters.assessmentYear ?? ''}
              onChange={(event) =>
                setDraftFilters((old) => ({
                  ...old,
                  assessmentYear: event.target.value ? Number(event.target.value) : undefined,
                }))
              }
            />
          </FormField>

          <FormField label='Mức sao theo điểm' htmlFor='my-product-star-rating'>
            <Combobox
              value={draftFilters.starRating ? String(draftFilters.starRating) : ALL}
              onValueChange={(value) =>
                setDraftFilters((old) => ({
                  ...old,
                  starRating: (value === ALL
                    ? undefined
                    : Number(value)) as AdminProductQuery['starRating'],
                }))
              }
            >
              <ComboboxAnchor>
                <ComboboxInput id='my-product-star-rating' placeholder='Tất cả mức sao' />
                <ComboboxTrigger aria-label='Mở danh sách mức sao' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy mức sao.</ComboboxEmpty>
                <ComboboxItem value={ALL}>Tất cả mức sao</ComboboxItem>
                <ComboboxItem value='1'>Mức điểm 1 sao</ComboboxItem>
                <ComboboxItem value='2'>Mức điểm 2 sao</ComboboxItem>
                <ComboboxItem value='3'>Mức điểm 3 sao</ComboboxItem>
                <ComboboxItem value='4'>Mức điểm 4 sao</ComboboxItem>
                <ComboboxItem value='5'>Mức điểm 5 sao / Đề nghị xem xét 5 sao</ComboboxItem>
              </ComboboxContent>
            </Combobox>
          </FormField>

          <FormField label='Căn cứ lọc ngày' htmlFor='my-product-date-basis'>
            <Combobox
              value={draftFilters.dateBasis ?? PRODUCT_DATE_BASIS.SUBMITTED_AT}
              onValueChange={(value) =>
                setDraftFilters((old) => ({
                  ...old,
                  dateBasis: value as
                    typeof PRODUCT_DATE_BASIS.SUBMITTED_AT | typeof PRODUCT_DATE_BASIS.COMPLETED_AT,
                }))
              }
            >
              <ComboboxAnchor>
                <ComboboxInput id='my-product-date-basis' />
                <ComboboxTrigger aria-label='Mở danh sách căn cứ lọc ngày' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy căn cứ lọc ngày.</ComboboxEmpty>
                <ComboboxItem value={PRODUCT_DATE_BASIS.SUBMITTED_AT}>Ngày nộp</ComboboxItem>
                <ComboboxItem value={PRODUCT_DATE_BASIS.COMPLETED_AT}>Ngày hoàn tất</ComboboxItem>
              </ComboboxContent>
            </Combobox>
          </FormField>

          <FormField
            label={<>Từ ngày ({formatDateBasisLabel(draftFilters.dateBasis)})</>}
            htmlFor='my-product-from'
          >
            <Input
              id='my-product-from'
              type='date'
              value={dateRange.from}
              onChange={(event) =>
                setDateRange((old) => ({
                  ...old,
                  from: event.target.value,
                  fromTouched: true,
                }))
              }
            />
          </FormField>

          <FormField
            label={<>Đến ngày ({formatDateBasisLabel(draftFilters.dateBasis)})</>}
            htmlFor='my-product-to'
          >
            <Input
              id='my-product-to'
              type='date'
              value={dateRange.to}
              onChange={(event) =>
                setDateRange((old) => ({
                  ...old,
                  to: event.target.value,
                  toTouched: true,
                }))
              }
            />
          </FormField>

          <FormField label='Sắp xếp theo' htmlFor='my-product-sort-by'>
            <Combobox
              value={draftFilters.sortBy ?? PRODUCT_SORT_BY.SUBMITTED_AT}
              onValueChange={(value) =>
                setDraftFilters((old) => ({
                  ...old,
                  sortBy: value as AdminProductQuery['sortBy'],
                }))
              }
            >
              <ComboboxAnchor>
                <ComboboxInput id='my-product-sort-by' />
                <ComboboxTrigger aria-label='Mở danh sách tiêu chí sắp xếp' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy tiêu chí sắp xếp.</ComboboxEmpty>
                <ComboboxItem value={PRODUCT_SORT_BY.SUBMITTED_AT}>Ngày nộp</ComboboxItem>
                <ComboboxItem value={PRODUCT_SORT_BY.NAME}>Tên sản phẩm</ComboboxItem>
                <ComboboxItem value={PRODUCT_SORT_BY.FINAL_SCORE}>Điểm số</ComboboxItem>
              </ComboboxContent>
            </Combobox>
          </FormField>

          <FormField label='Thứ tự sắp xếp' htmlFor='my-product-sort-direction'>
            <Combobox
              value={draftFilters.sortDirection ?? SORT_DIRECTION.DESC}
              onValueChange={(value) =>
                setDraftFilters((old) => ({
                  ...old,
                  sortDirection: value as AdminProductQuery['sortDirection'],
                }))
              }
            >
              <ComboboxAnchor>
                <ComboboxInput id='my-product-sort-direction' />
                <ComboboxTrigger aria-label='Mở danh sách thứ tự sắp xếp' />
              </ComboboxAnchor>
              <ComboboxContent>
                <ComboboxEmpty>Không tìm thấy thứ tự sắp xếp.</ComboboxEmpty>
                <ComboboxItem value={SORT_DIRECTION.DESC}>Giảm dần</ComboboxItem>
                <ComboboxItem value={SORT_DIRECTION.ASC}>Tăng dần</ComboboxItem>
              </ComboboxContent>
            </Combobox>
          </FormField>
        </div>

        {filterError && <AlertError title='Bộ lọc chưa hợp lệ' errors={[filterError]} />}

        {appliedChips.length > 0 && (
          <div className='admin-applied-filters' aria-label='Điều kiện đang áp dụng'>
            <span className='text-muted text-xs font-semibold'>Đang lọc:</span>
            {appliedChips.map((chip) => (
              <Badge key={chip.key} variant='secondary'>
                {chip.label}
              </Badge>
            ))}
          </div>
        )}
      </form>

      {isFetching && !loading && (
        <p className='form-note' role='status' aria-live='polite'>
          Đang cập nhật danh sách theo điều kiện mới…
        </p>
      )}

      {error && (
        <div className='space-y-2'>
          <AlertError title='Không thể tải hồ sơ' errors={[error]} />
          <Button
            type='button'
            variant='secondary'
            size='sm'
            disabled={loading || busy}
            onClick={() => void refetch()}
          >
            <RotateCcw className='size-4' aria-hidden='true' />
            <span>Thử lại</span>
          </Button>
        </div>
      )}

      {loading && <PageSpin />}

      {!loading && !error && (
        <>
          {data.length > 0 ? (
            <div
              className='admin-table-region'
              role='region'
              aria-label='Bảng hồ sơ của tôi'
              tabIndex={0}
              aria-busy={isFetching}
            >
              <p className='admin-table-scroll-hint'>
                Vuốt hoặc dùng phím mũi tên ngang để xem đầy đủ các cột.
              </p>
              <DataTable
                columns={productColumns}
                data={data}
                total={totalCount}
                page={currentPage}
                pageSize={pageSize}
                enableSorting
                sorting={sorting}
                onSortingChange={setSorting}
                getRowId={(row) => row.id}
                onPageChange={(nextPage) => changePage(nextPage)}
                onPageSizeChange={(nextLimit) => setPageSize(nextLimit)}
              />
            </div>
          ) : (
            <Card className='admin-table-region empty-card'>
              <Inbox className='empty-icon mx-auto' aria-hidden='true' />
              {hasActiveFilters ? (
                <>
                  <h2 className='text-fg mb-1 text-lg font-semibold'>
                    Không có kết quả phù hợp bộ lọc
                  </h2>
                  <p className='text-muted text-sm'>
                    Thử điều chỉnh từ khóa, danh mục sản phẩm, khoảng ngày hoặc xóa bộ lọc để xem
                    toàn bộ danh sách.
                  </p>
                  <div className='admin-actions mt-4 justify-center'>
                    <Button type='button' variant='secondary' onClick={resetFilters}>
                      <RotateCcw className='size-4' aria-hidden='true' />
                      <span>Xóa bộ lọc</span>
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <h2 className='text-fg mb-1 text-lg font-semibold'>Chưa có hồ sơ</h2>
                  <p className='text-muted text-sm'>
                    Tạo bản nháp để bắt đầu đăng ký sản phẩm OCOP.
                  </p>
                  <div className='admin-actions mt-4 justify-center'>
                    <Button asChild>
                      <Link to='/my/products/new'>
                        <Plus className='size-4' aria-hidden='true' />
                        <span>Tạo hồ sơ</span>
                      </Link>
                    </Button>
                  </div>
                </>
              )}
            </Card>
          )}
        </>
      )}

      <ConfirmDialog
        open={confirmState !== null}
        onOpenChange={(open) => {
          if (!open && !busy) {
            setConfirmState(null);
            setActionError('');
          }
        }}
        title={
          confirmState?.mode === ADMIN_MODAL_ACTION.DELETE
            ? `Xóa bản nháp: ${confirmState.product.name}`
            : `Nộp hồ sơ: ${confirmState?.product.name ?? ''}`
        }
        description={
          confirmState?.mode === ADMIN_MODAL_ACTION.DELETE
            ? 'Bản nháp sản phẩm sẽ bị xóa vĩnh viễn và không thể khôi phục.'
            : confirmSubmitIssues.length > 0
              ? 'Hồ sơ chưa đủ thông tin đã lưu. Hãy mở trang sửa bản nháp để bổ sung và lưu trước khi nộp.'
              : 'Nộp hồ sơ này để bắt đầu đánh giá? Sau khi nộp, không thể sửa bản nháp.'
        }
        confirmLabel={
          confirmState?.mode === ADMIN_MODAL_ACTION.DELETE ? 'Xóa bản nháp' : 'Nộp hồ sơ'
        }
        destructive={confirmState?.mode === ADMIN_MODAL_ACTION.DELETE}
        pending={busy}
        confirmDisabled={
          confirmState?.mode === ADMIN_MODAL_ACTION.SUBMIT && confirmSubmitIssues.length > 0
        }
        error={confirmSubmitIssues.length > 0 ? confirmSubmitIssues : actionError}
        onConfirm={() => void executeOwnerConfirm()}
      />

      <ImagePreviewDialog
        items={previewGallery?.items ?? []}
        activeIndex={previewGallery ? previewGallery.index : null}
        onIndexChange={(nextIndex) => {
          if (nextIndex === null) {
            setPreviewGallery(null);
          } else {
            setPreviewGallery((prev) => (prev ? { ...prev, index: nextIndex } : null));
          }
        }}
        contextLabel={previewGallery?.label}
      />
    </PageContainer>
  );
}
