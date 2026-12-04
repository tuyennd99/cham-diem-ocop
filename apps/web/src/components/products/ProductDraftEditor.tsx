import { useEffect, useMemo, useRef, useState } from 'react';
import type { AdminUserRecord, LocalityRecord } from '@ocop/shared';
import { useSelector } from '@tanstack/react-form';
import { useQueryClient } from '@tanstack/react-query';
import { Link, useBlocker, useNavigate } from '@tanstack/react-router';
import { toast } from 'sonner';
import AlertError from '@/components/alert-error';
import { useAppForm } from '@/components/form';
import { ImagePreviewDialog, type ImagePreviewItem } from '@/components/image-preview-dialog';
import PageSpin from '@/components/page-spin';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  ATTACHMENT_TYPE,
  DRAFT_SAVE_RESULT_KIND,
  PRODUCT_STATUS,
  PRODUCT_WORKSPACE_MODE,
  STAFF_PERMISSION,
} from '../../constants/consts';
import { queryKeys } from '../../constants/query-key';
import { PageContainer, PageHeader } from '../../layouts';
import { toAdminProductApiQuery, type AdminProductSearch } from '../../lib/admin-search';
import { useAdministrativeWards } from '../../lib/administrative-divisions';
import { ApiError, messageOf } from '../../lib/api-error';
import { isVideoFileName } from '../../lib/attachments';
import { useSession } from '../../lib/auth';
import {
  buildProductDraftWritePayload,
  createEmptyProductEditorValues,
  getProductEditorAttachmentStats,
  getProductEditorPageTitle,
  isProductEditorDirty,
  planProductEditorHydration,
  resolveSelectedLocalityDisplay,
  shouldRetainEditableProductSnapshot,
  splitRemainingUploadFiles,
  type ProductEditorBaselineSnapshot,
  type ProductEditorFormValues,
  type ProductEditorMode,
  type ProductEditorSubmitIntent,
} from '../../lib/product-draft-editor';
import {
  productEditorCategories,
  type ProductEditorCategory,
} from '../../lib/product-editor-categories';
import {
  QUICK_SAVE_UNIT_OUTCOME,
  quickSaveRegistrationUnitAfterDraft,
} from '../../lib/registration-units';
import {
  canStartProductDraftSave,
  getFirstInvalidProductDraftElementId,
  getProductDraftFieldErrors,
  getProductSubmitValidationIssues,
  getUnsavedPrefilledDraftFields,
  saveProductDraft,
} from '../../lib/save-product-draft';
import { hasStaffPermission } from '../../lib/session-contract';
import {
  invalidateProductDraftQueries,
  useAdminProductDetail,
  useProductDraftCommands,
} from '../../queries/admin-products';
import { useRegistrantOwners } from '../../queries/admin-users';
import { useCategories, useLocalities } from '../../queries/common';
import {
  useMyProduct,
  useMyRegistrationUnitMutations,
  useMyRegistrationUnits,
} from '../../queries/registrant';
import type { RegistrantProduct as Product } from '../../types/registrant';
import { DraftEvidenceSection } from './draft-editor/DraftEvidenceSection';
import { DraftProductInfoSection } from './draft-editor/DraftProductInfoSection';
import {
  DraftAdminContextPanel,
  DraftRegistrationUnitSection,
} from './draft-editor/DraftRegistrationUnitSection';
import { DraftSavedAttachmentsSection } from './draft-editor/DraftSavedAttachmentsSection';
import { DraftSummaryAside } from './draft-editor/DraftSummaryAside';

export interface ProductDraftEditorProps {
  mode: ProductEditorMode;
  productId?: string;
  returnSearch?: AdminProductSearch;
}

export function ProductDraftEditor({ mode, productId, returnSearch }: ProductDraftEditorProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const session = useSession();
  const canManage = hasStaffPermission(session?.user, STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
  const listReturnSearch = returnSearch ? toAdminProductApiQuery(returnSearch) : undefined;
  const categoryQuery = useCategories();
  const ownerProductQuery = useMyProduct(
    mode === PRODUCT_WORKSPACE_MODE.OWNER ? productId : undefined,
  );
  const registrationUnitsQuery = useMyRegistrationUnits(mode === PRODUCT_WORKSPACE_MODE.OWNER);
  const [selectedUnitId, setSelectedUnitId] = useState('');
  const [saveUnitToSettings, setSaveUnitToSettings] = useState(false);
  const [unitSaveNotice, setUnitSaveNotice] = useState('');
  const adminProductQuery = useAdminProductDetail(
    PRODUCT_WORKSPACE_MODE.REGISTRATIONS,
    canManage,
    mode === PRODUCT_WORKSPACE_MODE.ADMIN ? (productId ?? '') : '',
  );
  const queryProduct =
    mode === PRODUCT_WORKSPACE_MODE.OWNER
      ? ownerProductQuery.data
      : (adminProductQuery.data?.data as Product | undefined);
  const productError =
    mode === PRODUCT_WORKSPACE_MODE.OWNER ? ownerProductQuery.error : adminProductQuery.error;
  const productPending =
    Boolean(productId) &&
    (mode === PRODUCT_WORKSPACE_MODE.OWNER
      ? ownerProductQuery.isPending
      : adminProductQuery.isPending);
  const [selectedProvince, setSelectedProvince] = useState('');
  const localityQuery = useLocalities(
    {
      page: 1,
      limit: 100,
      provinceName: selectedProvince || undefined,
    },
    Boolean(selectedProvince),
  );
  const [categories, setCategories] = useState<ProductEditorCategory[]>([]);
  const [product, setProduct] = useState<Product | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const [videoFiles, setVideoFiles] = useState<File[]>([]);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const defaultPhone = mode === PRODUCT_WORKSPACE_MODE.OWNER ? (session?.user.phone ?? '') : '';
  const defaultEmail =
    mode === PRODUCT_WORKSPACE_MODE.OWNER
      ? (session?.user.email ?? '')
      : (adminProductQuery.data?.data.registrant.email ?? '');
  const firstCategoryId = categoryQuery.data?.[0]?.id ?? '';
  const [baselineValues, setBaselineValues] = useState<ProductEditorFormValues>(() =>
    createEmptyProductEditorValues({
      categoryId: firstCategoryId,
      phone: defaultPhone,
      email: defaultEmail,
    }),
  );
  const createStarted = useRef(false);
  const savedNavigation = useRef(false);
  const submittingRef = useRef(false);
  const [submitting, setSubmitting] = useState(false);
  const submitIntentRef = useRef<ProductEditorSubmitIntent>('draft');
  const [activeSubmitIntent, setActiveSubmitIntent] = useState<ProductEditorSubmitIntent>('draft');
  const initializedKeyRef = useRef<string | null>(null);
  const baselineRef = useRef<ProductEditorBaselineSnapshot>({
    values: baselineValues,
    registrantId: '',
    reason: '',
  });
  const [error, setError] = useState('');
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [reviewRequired, setReviewRequired] = useState(false);
  const [uploadFailureId, setUploadFailureId] = useState('');
  const [createOutcomeUnknown, setCreateOutcomeUnknown] = useState(false);
  const [reason, setReason] = useState('');
  const [registrantId, setRegistrantId] = useState('');
  const [selectedRegistrant, setSelectedRegistrant] = useState<AdminUserRecord | null>(null);
  const [registrantSearch, setRegistrantSearch] = useState('');
  const [registrantPage, setRegistrantPage] = useState(1);
  const registrantLookup = useRegistrantOwners(
    { page: registrantPage, limit: 20, q: registrantSearch || undefined },
    mode === PRODUCT_WORKSPACE_MODE.ADMIN && canManage && !productId,
  );
  const commands = useProductDraftCommands(mode, { registrantId, reason });
  const unitMutations = useMyRegistrationUnitMutations();

  const syncBaseline = (nextValues: ProductEditorFormValues) => {
    setBaselineValues(nextValues);
    baselineRef.current = {
      values: nextValues,
      registrantId,
      reason,
    };
  };

  const form = useAppForm({
    defaultValues: baselineValues,
    onSubmit: async ({ value }) => {
      if (
        submittingRef.current ||
        !canStartProductDraftSave({
          reviewRequired,
          createOutcomeUnknown,
        })
      )
        return;
      setError('');
      setValidationErrors([]);
      setUnitSaveNotice('');
      createStarted.current = false;
      setCreateOutcomeUnknown(false);
      setUploadFailureId('');
      const submitAfterSave = submitIntentRef.current === 'submit';
      const shouldSaveUnit =
        mode === PRODUCT_WORKSPACE_MODE.OWNER && saveUnitToSettings && !selectedUnitId;
      const wasReturned = product?.status === PRODUCT_STATUS.RETURNED;
      const hadExistingProduct = Boolean(product);
      let latestSavedProduct: Product | null = product;
      let uploadedCount = 0;
      submittingRef.current = true;
      setSubmitting(true);
      try {
        const selectedFiles = [...files, ...videoFiles];
        if (mode === PRODUCT_WORKSPACE_MODE.ADMIN && !product && !registrantId) {
          throw new Error('Chọn người đăng ký trước khi lưu hồ sơ.');
        }
        if (mode === PRODUCT_WORKSPACE_MODE.ADMIN && !reason.trim()) {
          throw new Error('Nhập lý do thao tác trước khi lưu hồ sơ.');
        }
        const categoryUnavailable =
          submitAfterSave &&
          categories.some((item) => item.id === value.categoryId && item.unavailable);
        const intent = submitAfterSave ? 'submit' : 'draft';
        const fieldErrors = getProductDraftFieldErrors(
          { ...value, categoryUnavailable },
          { intent },
        );
        const submitIssues = getProductSubmitValidationIssues(
          { ...value, categoryUnavailable },
          { intent },
        );
        if (submitIssues.length > 0) {
          setHasAttemptedSubmit(true);
          setValidationErrors(submitIssues);
          setError(submitIssues[0]);
          toast.error(submitIssues[0]);
          const firstInvalidId = getFirstInvalidProductDraftElementId(fieldErrors);
          if (firstInvalidId && typeof document !== 'undefined') {
            requestAnimationFrame(() => {
              const targetEl = document.getElementById(firstInvalidId);
              if (targetEl) {
                targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
                targetEl.focus({ preventScroll: true });
              }
            });
          }
          return;
        }
        setHasAttemptedSubmit(false);
        const payload = buildProductDraftWritePayload(value);
        const saveCommands = {
          ...commands,
          create: (data: typeof payload) => {
            createStarted.current = true;
            return commands.create(data);
          },
          upload: async (id: string, file: File) => {
            const uploaded = await commands.upload(id, file);
            uploadedCount += 1;
            return uploaded;
          },
        };
        const result = await saveProductDraft({
          existingProduct: product ?? undefined,
          payload,
          files: selectedFiles,
          commands: saveCommands,
          submitAfterSave,
          onDraftSaved: (saved) => {
            latestSavedProduct = saved;
            if (shouldRetainEditableProductSnapshot(saved)) {
              setProduct(saved);
            }
          },
        });
        if (result.kind === DRAFT_SAVE_RESULT_KIND.UPLOAD_FAILED) {
          const split = splitRemainingUploadFiles(result.remainingFiles);
          setProduct(result.product);
          setReviewRequired(result.requiresReview);
          setUploadFailureId(result.product.id);
          setFiles(split.files);
          setVideoFiles(split.videoFiles);
          syncBaseline(value);
          invalidateProductDraftQueries(queryClient, mode);
          setError(result.message);
          toast.error(result.message);
          return;
        }

        const unitSaveResult = await quickSaveRegistrationUnitAfterDraft({
          enabled: shouldSaveUnit,
          values: value,
          createUnit: (unitPayload) => unitMutations.create(unitPayload),
        });

        const isSubmittedResult = result.kind === DRAFT_SAVE_RESULT_KIND.SUBMITTED;

        if (unitSaveResult.kind === QUICK_SAVE_UNIT_OUTCOME.SAVED) {
          setSelectedUnitId(unitSaveResult.nextSelectedUnitId);
          setSaveUnitToSettings(false);
          toast.success(
            isSubmittedResult
              ? wasReturned
                ? 'Đã nộp lại hồ sơ sản phẩm và lưu đơn vị vào Cấu hình chung.'
                : 'Đã lưu, nộp hồ sơ sản phẩm và lưu đơn vị vào Cấu hình chung.'
              : hadExistingProduct
                ? 'Đã cập nhật hồ sơ sản phẩm và lưu đơn vị vào Cấu hình chung.'
                : 'Đã tạo hồ sơ sản phẩm mới và lưu đơn vị vào Cấu hình chung.',
          );
        } else if (unitSaveResult.kind !== QUICK_SAVE_UNIT_OUTCOME.SKIPPED) {
          setSaveUnitToSettings(unitSaveResult.nextSaveUnitToSettings);
          setUnitSaveNotice(unitSaveResult.message);
          if (unitSaveResult.kind === QUICK_SAVE_UNIT_OUTCOME.UNKNOWN) {
            void unitMutations.invalidate();
          }
          if (isSubmittedResult) {
            toast.warning(
              unitSaveResult.message.replace(
                /^Đã lưu hồ sơ sản phẩm nháp/,
                wasReturned ? 'Đã nộp lại hồ sơ sản phẩm' : 'Đã nộp hồ sơ sản phẩm',
              ),
            );
          } else {
            setProduct(result.product);
            setReviewRequired(false);
            setFiles([]);
            setVideoFiles([]);
            syncBaseline(value);
            invalidateProductDraftQueries(queryClient, mode);
            setError(unitSaveResult.message);
            toast.error(unitSaveResult.message);
            return;
          }
        } else {
          toast.success(
            isSubmittedResult
              ? mode === PRODUCT_WORKSPACE_MODE.ADMIN
                ? 'Đã lưu và nộp hồ sơ thay người đăng ký.'
                : wasReturned
                  ? 'Đã lưu và nộp lại hồ sơ sản phẩm.'
                  : 'Đã lưu và nộp hồ sơ sản phẩm.'
              : hadExistingProduct
                ? 'Đã cập nhật hồ sơ sản phẩm.'
                : 'Đã tạo hồ sơ sản phẩm mới.',
          );
        }

        if (mode === PRODUCT_WORKSPACE_MODE.OWNER) {
          queryClient.setQueryData(queryKeys.myProducts.detail(result.product.id), result.product);
        }
        invalidateProductDraftQueries(queryClient, mode, { submitted: isSubmittedResult });

        savedNavigation.current = true;
        try {
          if (mode === PRODUCT_WORKSPACE_MODE.OWNER) {
            await navigate({ to: '/my/products/$id', params: { id: result.product.id } });
          } else {
            await navigate({
              to: '/admin/registrations/$id',
              params: { id: result.product.id },
              search: listReturnSearch,
            });
          }
        } finally {
          savedNavigation.current = false;
        }
      } catch (cause) {
        if (latestSavedProduct) {
          if (shouldRetainEditableProductSnapshot(latestSavedProduct)) {
            setProduct(latestSavedProduct);
          }
          if (uploadedCount > 0) {
            const split = splitRemainingUploadFiles([...files, ...videoFiles].slice(uploadedCount));
            setFiles(split.files);
            setVideoFiles(split.videoFiles);
          }
          syncBaseline(value);
          invalidateProductDraftQueries(queryClient, mode);
        }
        const unknownCreate =
          createStarted.current &&
          !latestSavedProduct &&
          !(cause instanceof ApiError && cause.status < 500);
        setCreateOutcomeUnknown(unknownCreate);
        const errMsg = unknownCreate
          ? `${messageOf(cause)} Chưa rõ hồ sơ đã được tạo chưa; kiểm tra danh sách trước khi tạo lại.`
          : messageOf(cause);
        setError(errMsg);
        toast.error(errMsg);
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
  });

  const isFormSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const busy = isFormSubmitting || submitting;
  const currentValues = useSelector(form.store, (state) => state.values);
  const { wards: staticWardsInProvince, isLoading: wardsLoading } = useAdministrativeWards(
    currentValues.provinceName,
  );
  const dirty = isProductEditorDirty({
    loaded,
    mode,
    currentValues,
    baseline: {
      values: baselineValues,
      registrantId: baselineRef.current.registrantId,
      reason: baselineRef.current.reason,
    },
    filesCount: files.length,
    videoFilesCount: videoFiles.length,
    registrantId,
    reason,
  });

  useBlocker({
    shouldBlockFn: () =>
      !savedNavigation.current &&
      !submittingRef.current &&
      dirty &&
      !window.confirm('Hồ sơ có thay đổi chưa lưu. Rời trang và bỏ thay đổi?'),
    enableBeforeUnload: () => dirty && !savedNavigation.current && !submittingRef.current,
  });

  useEffect(() => {
    if (submittingRef.current || savedNavigation.current) {
      return;
    }
    if (categoryQuery.isPending || productPending) {
      setLoaded(false);
      return;
    }
    setLoaded(true);
    setError('');
    const loadError = productError ?? categoryQuery.error;
    if (loadError) {
      setError(messageOf(loadError));
      return;
    }
    const activeCategories = categoryQuery.data ?? [];
    const current = queryProduct ?? null;
    if (productId) {
      setProduct(current);
    }
    setCategories(productEditorCategories(activeCategories, current ?? product));

    const plan = planProductEditorHydration({
      productId,
      queryProduct: current,
      initializedKey: initializedKeyRef.current,
      currentValues: form.state.values,
      isTouched: form.state.isTouched,
      firstCategoryId: activeCategories[0]?.id ?? '',
      defaultPhone,
      defaultEmail,
      submitting: submittingRef.current,
      savedNavigation: savedNavigation.current,
    });

    if (plan.kind === 'patch-defaults') {
      if (plan.patch.categoryId) {
        form.setFieldValue('categoryId', plan.patch.categoryId, { dontUpdateMeta: true });
      }
      if (plan.patch.phone) {
        form.setFieldValue('phone', plan.patch.phone, { dontUpdateMeta: true });
      }
      if (plan.patch.email) {
        form.setFieldValue('email', plan.patch.email, { dontUpdateMeta: true });
      }
      if (plan.updateBaseline) {
        setBaselineValues((prev) => {
          const nextBaseline = { ...prev, ...plan.patch };
          baselineRef.current = { ...baselineRef.current, values: nextBaseline };
          return nextBaseline;
        });
      }
      return;
    }

    if (plan.kind === 'reset') {
      initializedKeyRef.current = plan.sourceKey;
      setSelectedUnitId('');
      setSaveUnitToSettings(false);
      setUnitSaveNotice('');
      setBaselineValues(plan.values);
      baselineRef.current = {
        values: plan.values,
        registrantId: '',
        reason: '',
      };
      form.reset(plan.values);
      setSelectedProvince(plan.selectedProvince);
    }
  }, [
    categoryQuery.data,
    categoryQuery.error,
    categoryQuery.isPending,
    defaultEmail,
    defaultPhone,
    form,
    product,
    productError,
    productId,
    productPending,
    queryProduct,
  ]);

  const previewItems = useMemo<ImagePreviewItem[]>(() => {
    const list: ImagePreviewItem[] = [];
    if (product) {
      for (const att of product.attachments) {
        if (att.type === ATTACHMENT_TYPE.IMAGE && !isVideoFileName(att.fileName)) {
          list.push({
            kind: 'private',
            id: att.id,
            name: att.fileName,
            mode,
            productId: product.id,
          });
        }
      }
    }
    files.forEach((f, idx) => {
      if (f.type.startsWith('image/') || /\.(png|jpe?g|gif|webp)$/i.test(f.name)) {
        list.push({
          kind: 'file',
          id: `local-file-${idx}-${f.name}-${f.size}`,
          name: f.name,
          file: f,
        });
      }
    });
    return list;
  }, [files, mode, product]);

  if (productId && !loaded && !error) {
    return (
      <PageContainer className='admin-draft-editor' aria-busy='true'>
        <PageSpin />
      </PageContainer>
    );
  }
  if (productId && loaded && !product) {
    return (
      <PageContainer className='admin-draft-editor'>
        <h1>Không tìm thấy hồ sơ</h1>
        <AlertError
          title='Không tìm thấy hồ sơ'
          errors={[error || 'Hồ sơ không tồn tại hoặc bạn không có quyền truy cập.']}
        />
        {mode === PRODUCT_WORKSPACE_MODE.OWNER ? (
          <Button asChild variant='secondary' className='mt-3'>
            <Link to='/my/products'>Quay lại danh sách</Link>
          </Button>
        ) : (
          <Button asChild variant='secondary' className='mt-3'>
            <Link to='/admin/registrations' search={listReturnSearch}>
              Quay lại danh sách phiếu đăng ký
            </Link>
          </Button>
        )}
      </PageContainer>
    );
  }
  if (product && !shouldRetainEditableProductSnapshot(product)) {
    return (
      <PageContainer className='admin-draft-editor'>
        <h1>Hồ sơ đã nộp</h1>
        <p>Hồ sơ không còn ở trạng thái bản nháp hoặc bị trả lại nên không thể sửa.</p>
        {mode === PRODUCT_WORKSPACE_MODE.OWNER ? (
          <Button asChild variant='secondary' className='mt-3'>
            <Link to='/my/products/$id' params={{ id: product.id }}>
              Quay lại hồ sơ
            </Link>
          </Button>
        ) : (
          <Button asChild variant='secondary' className='mt-3'>
            <Link to='/admin/registrations/$id' params={{ id: product.id }} search={returnSearch}>
              Quay lại hồ sơ
            </Link>
          </Button>
        )}
      </PageContainer>
    );
  }

  const localityOptions: LocalityRecord[] = localityQuery.data?.data ?? [];
  const registrantTotalPages = registrantLookup.data?.meta?.totalPages ?? 0;

  const backLink =
    mode === PRODUCT_WORKSPACE_MODE.ADMIN ? (
      <Link
        className='text-link text-sm'
        to={product ? '/admin/registrations/$id' : '/admin/registrations'}
        params={product ? { id: product.id } : undefined}
        search={product ? returnSearch : listReturnSearch}
      >
        ← {product ? 'Quay lại chi tiết phiếu' : 'Quay lại danh sách phiếu đăng ký'}
      </Link>
    ) : (
      <Link
        className='text-link text-sm'
        to={product ? '/my/products/$id' : '/my/products'}
        params={product ? { id: product.id } : undefined}
      >
        ← {product ? 'Quay lại chi tiết hồ sơ' : 'Quay lại danh sách hồ sơ'}
      </Link>
    );

  const selectedLocalityDisplay = resolveSelectedLocalityDisplay(
    currentValues,
    localityOptions,
    product?.locality,
    product?.localityId,
  );
  const selectedCategoryObj = categories.find(({ id }) => id === currentValues.categoryId);
  const liveFieldErrors = hasAttemptedSubmit
    ? getProductDraftFieldErrors(
        {
          ...currentValues,
          categoryUnavailable:
            activeSubmitIntent === 'submit' && Boolean(selectedCategoryObj?.unavailable),
        },
        { intent: activeSubmitIntent },
      )
    : {};
  const unsavedPrefilledFields = product
    ? getUnsavedPrefilledDraftFields(product.formData, currentValues, product.localityId)
    : [];
  const hasCompleteLocality =
    Boolean(currentValues.provinceName.trim()) &&
    Boolean(currentValues.localityId || currentValues.localityName.trim());
  const attachmentStats = getProductEditorAttachmentStats(
    product?.attachments ?? [],
    files.length,
    videoFiles.length,
  );
  const pageTitle = getProductEditorPageTitle({
    mode,
    productId,
    currentName: currentValues.name,
    product,
  });

  return (
    <PageContainer className='admin-draft-editor'>
      <PageHeader
        backLink={backLink}
        title={pageTitle}
        badge={
          <Badge
            variant={product?.status === PRODUCT_STATUS.RETURNED ? 'destructive' : 'secondary'}
          >
            {product?.status === PRODUCT_STATUS.RETURNED ? 'Bị trả lại' : 'Bản nháp'}
          </Badge>
        }
      />

      {product?.status === PRODUCT_STATUS.RETURNED && product.returnReason && (
        <div
          role='alert'
          className='border-destructive/40 bg-destructive/10 mb-4 rounded-lg border p-4 text-sm'
        >
          <p className='text-destructive font-semibold'>Lý do trả lại từ Chủ trì / Quản trị:</p>
          <p className='mt-1'>{product.returnReason}</p>
        </div>
      )}

      {mode === PRODUCT_WORKSPACE_MODE.ADMIN && (
        <DraftAdminContextPanel
          product={product}
          existingRegistrant={adminProductQuery.data?.data.registrant}
          busy={busy}
          registrantId={registrantId}
          selectedRegistrant={selectedRegistrant}
          registrantSearch={registrantSearch}
          registrantPage={registrantPage}
          registrantTotalPages={registrantTotalPages}
          registrantItems={registrantLookup.data?.data ?? []}
          registrantPending={registrantLookup.isPending}
          registrantError={registrantLookup.error}
          reason={reason}
          onRegistrantSearchChange={(nextSearch) => {
            setRegistrantSearch(nextSearch);
            setRegistrantPage(1);
          }}
          onRegistrantPageChange={setRegistrantPage}
          onSelectRegistrant={(nextId, selected) => {
            setRegistrantId(nextId);
            setSelectedRegistrant(selected);
            if (selected) {
              form.setFieldValue('phone', selected.phone ?? '');
              form.setFieldValue('email', selected.email ?? '');
            }
          }}
          onReasonChange={setReason}
        />
      )}

      <div className='draft-editor-layout'>
        <div className='draft-editor-main'>
          <form
            id='product-draft-form'
            noValidate
            className='admin-form filter-card draft-form-card'
            onSubmit={(event) => {
              event.preventDefault();
              const submitter = (event.nativeEvent as SubmitEvent)
                .submitter as HTMLButtonElement | null;
              const nextIntent = submitter?.dataset.submitIntent === 'submit' ? 'submit' : 'draft';
              submitIntentRef.current = nextIntent;
              setActiveSubmitIntent(nextIntent);
              void form.handleSubmit();
            }}
          >
            <div className='draft-unified-sections'>
              <DraftRegistrationUnitSection
                form={form}
                mode={mode}
                busy={busy}
                product={product}
                currentValues={currentValues}
                defaultPhone={defaultPhone}
                liveFieldErrors={liveFieldErrors}
                registrationUnits={registrationUnitsQuery.data ?? []}
                registrationUnitsLoading={registrationUnitsQuery.isLoading}
                registrationUnitsFetching={registrationUnitsQuery.isFetching}
                registrationUnitsError={registrationUnitsQuery.error}
                onRefetchRegistrationUnits={() => void registrationUnitsQuery.refetch()}
                selectedUnitId={selectedUnitId}
                saveUnitToSettings={saveUnitToSettings}
                unitSaveNotice={unitSaveNotice}
                onSelectedUnitIdChange={setSelectedUnitId}
                onSaveUnitToSettingsChange={setSaveUnitToSettings}
                onClearUnitSaveNotice={() => setUnitSaveNotice('')}
                onProvinceChange={setSelectedProvince}
                localityOptions={localityOptions}
                localityError={localityQuery.error}
                staticWardsInProvince={staticWardsInProvince}
                wardsLoading={wardsLoading}
              />

              <DraftProductInfoSection
                form={form}
                busy={busy}
                categories={categories}
                liveFieldErrors={liveFieldErrors}
              />

              <DraftEvidenceSection
                form={form}
                busy={busy}
                reviewRequired={reviewRequired}
                files={files}
                videoFiles={videoFiles}
                totalRegularFilesCount={attachmentStats.totalRegularFilesCount}
                totalVideoFilesCount={attachmentStats.totalVideoFilesCount}
                remainingFileSlots={attachmentStats.remainingFileSlots}
                remainingVideoSlots={attachmentStats.remainingVideoSlots}
                previewItems={previewItems}
                liveFieldErrors={liveFieldErrors}
                onFilesChange={setFiles}
                onVideoFilesChange={setVideoFiles}
                onFileReject={setError}
                onPreviewImage={setPreviewImageIndex}
              />
            </div>

            {(validationErrors.length > 0 || error) && (
              <AlertError
                title={
                  validationErrors.length > 0
                    ? activeSubmitIntent === 'submit'
                      ? 'Chưa đủ thông tin để nộp hồ sơ'
                      : 'Chưa đủ thông tin để lưu bản nháp'
                    : 'Không thể lưu bản nháp'
                }
                className='mt-4'
                errors={validationErrors.length > 0 ? validationErrors : [error]}
              />
            )}
          </form>

          {product && (
            <DraftSavedAttachmentsSection
              mode={mode}
              productId={product.id}
              attachments={product.attachments}
              previewItems={previewItems}
              onPreviewImage={setPreviewImageIndex}
            />
          )}
        </div>

        <DraftSummaryAside
          currentValues={currentValues}
          product={product}
          selectedCategoryObj={selectedCategoryObj}
          hasCompleteLocality={hasCompleteLocality}
          selectedLocalityDisplay={selectedLocalityDisplay}
          unsavedPrefilledFields={unsavedPrefilledFields}
          totalRegularFilesCount={attachmentStats.totalRegularFilesCount}
          totalVideoFilesCount={attachmentStats.totalVideoFilesCount}
          busy={busy}
          activeSubmitIntent={activeSubmitIntent}
          reviewRequired={reviewRequired}
          createOutcomeUnknown={createOutcomeUnknown}
          onSelectSubmitIntent={(intent) => {
            submitIntentRef.current = intent;
            setActiveSubmitIntent(intent);
          }}
        />
      </div>
      {uploadFailureId && (
        <p className='form-note'>
          {reviewRequired
            ? 'Hãy kiểm tra tệp đã nhận trước khi chọn lại.'
            : 'Có thể thử lại các tệp còn lại hoặc kiểm tra hồ sơ.'}{' '}
          {mode === PRODUCT_WORKSPACE_MODE.OWNER ? (
            <Link className='text-link' to='/my/products/$id' params={{ id: uploadFailureId }}>
              Mở hồ sơ và danh sách tệp
            </Link>
          ) : (
            <Link
              className='text-link'
              to='/admin/registrations/$id'
              params={{ id: uploadFailureId }}
              search={returnSearch}
            >
              Mở hồ sơ và danh sách tệp
            </Link>
          )}
        </p>
      )}
      {createOutcomeUnknown && (
        <p className='form-note'>
          {mode === PRODUCT_WORKSPACE_MODE.OWNER ? (
            <Link className='text-link' to='/my/products'>
              Mở danh sách nháp trước khi tạo lại
            </Link>
          ) : (
            <Link className='text-link' to='/admin/registrations' search={listReturnSearch}>
              Mở danh sách hồ sơ trước khi tạo lại
            </Link>
          )}
        </p>
      )}
      <ImagePreviewDialog
        items={previewItems}
        activeIndex={previewImageIndex}
        onIndexChange={setPreviewImageIndex}
        contextLabel={currentValues.name.trim() || product?.name || 'Hồ sơ sản phẩm'}
      />
    </PageContainer>
  );
}
