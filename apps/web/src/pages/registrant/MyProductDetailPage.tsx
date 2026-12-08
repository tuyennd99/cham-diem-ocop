import { useState } from 'react';
import { PageContainer, PageHeader, PageSection } from '@/layouts/PageLayout';
import { Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { useRetry } from '@/hooks/use-retry';
import AlertError from '@/components/alert-error';
import { ConfirmDialog } from '@/components/confirm-dialog';
import PageSpin from '@/components/page-spin';
import { RegistrationPrintMenu } from '@/components/print/OcopPrintSheets';
import {
  partitionProductAttachments,
  PRODUCT_DETAIL_TABS,
} from '@/components/products/product-display';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  ADMIN_MODAL_ACTION,
  ADMIN_PRODUCT_DETAIL_TAB,
  PRODUCT_PUBLICATION_STATE,
  PRODUCT_STATUS,
  PRODUCT_WORKSPACE_MODE,
} from '../../constants/consts';
import { PRODUCT_STATUS_TONE } from '../../constants/product-status';
import { formatDateTime } from '../../lib/admin-date';
import type { AdminProductDetailTab } from '../../lib/admin-search';
import { errorText, messageOf } from '../../lib/api-error';
import { useSession } from '../../lib/auth';
import {
  displayProductCode,
  formatExactScore,
  formatStarRatingLabel,
} from '../../lib/print-format';
import { getSavedProductSubmitIssues } from '../../lib/save-product-draft';
import { formatFormEntries } from '../../lib/utils';
import { useMyProduct, useMyProductMutations } from '../../queries/registrant';
import { ProductFilesTab } from '../admin/product-detail/ProductFilesTab';
import { ProductInformationTab } from '../admin/product-detail/ProductInformationTab';
import { ProductProgressTab } from '../admin/product-detail/ProductProgressTab';
import { ProductRegistrationTab } from '../admin/product-detail/ProductRegistrationTab';
import { formatStatusLabel } from '../admin/product-detail/shared';

function getOwnerPendingResultMessage(flags: {
  isDraft: boolean;
  isReturned: boolean;
  isUpdatingResult: boolean;
  isCompleted: boolean;
  returnReason?: string | null;
}): string {
  if (flags.isDraft) return 'Hồ sơ chưa được nộp để đánh giá.';
  if (flags.isReturned) {
    return `Hồ sơ bị trả lại: ${flags.returnReason ?? 'Vui lòng chỉnh sửa và nộp lại.'}`;
  }
  if (flags.isUpdatingResult) {
    return 'Kết quả đánh giá đang được cập nhật do có phiếu chấm bổ sung và chờ Chủ trì/Quản trị công bố lại.';
  }
  if (flags.isCompleted) {
    return 'Hồ sơ đã hoàn tất chấm điểm và đang chờ Chủ trì/Quản trị công bố kết quả.';
  }
  return 'Hồ sơ đang chờ hội đồng hoàn tất đánh giá. Kết quả sẽ hiển thị tại đây sau khi được công bố.';
}

type OwnerModalAction = typeof ADMIN_MODAL_ACTION.SUBMIT | typeof ADMIN_MODAL_ACTION.DELETE;

export function MyProductDetailPage({ productId }: { productId: string }) {
  const navigate = useNavigate();
  const session = useSession();
  const [selectedTab, setSelectedTab] = useState<AdminProductDetailTab>(
    ADMIN_PRODUCT_DETAIL_TAB.INFORMATION,
  );
  const ownerQuery = useMyProduct(productId);
  const ownerActions = useMyProductMutations();

  const [confirmAction, setConfirmAction] = useState<OwnerModalAction | null>(null);
  const [removingAttachment, setRemovingAttachment] = useState<{
    id: string;
    fileName: string;
  } | null>(null);
  const [previewImageIndex, setPreviewImageIndex] = useState<number | null>(null);
  const [imageDimensions, setImageDimensions] = useState<
    Record<string, { width: number; height: number }>
  >({});
  const [error, setError] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [busy, setBusy] = useState(false);

  const product = ownerQuery.data;
  const visibleError = error || errorText(ownerQuery.error);
  const retryLoad = useRetry(
    visibleError || 'Không tìm thấy hồ sơ hoặc bạn không có quyền xem.',
    ownerQuery.refetch,
  );

  function changeDetailTab(value: string) {
    setSelectedTab(
      PRODUCT_DETAIL_TABS.includes(value as AdminProductDetailTab)
        ? (value as AdminProductDetailTab)
        : ADMIN_PRODUCT_DETAIL_TAB.INFORMATION,
    );
  }

  async function submitOwner() {
    if (busy || !product) return;
    const issues = getSavedProductSubmitIssues(product);
    if (issues.length > 0) {
      setError(issues[0]);
      return;
    }
    setBusy(true);
    setError('');
    setStatusNote('');
    try {
      await ownerActions.submit(productId);
      setConfirmAction(null);
      setStatusNote('Đã nộp hồ sơ tới hội đồng đánh giá.');
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function removeOwner() {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatusNote('');
    try {
      await ownerActions.remove(productId);
      await navigate({ to: '/my/products' });
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  async function removeOwnerAttachment(attachmentId: string) {
    if (busy) return;
    setBusy(true);
    setError('');
    setStatusNote('');
    try {
      await ownerActions.removeAttachment({ productId, attachmentId });
      setRemovingAttachment(null);
      setStatusNote('Đã xóa tệp đính kèm.');
    } catch (cause) {
      setError(messageOf(cause));
    } finally {
      setBusy(false);
    }
  }

  if (ownerQuery.isPending && !product && !retryLoad.retrying) {
    return (
      <PageContainer aria-busy='true'>
        <PageSpin />
      </PageContainer>
    );
  }

  if (!product) {
    return (
      <PageContainer>
        <AlertError title='Không thể tải hồ sơ' errors={[retryLoad.error]} />
        <div className='admin-actions'>
          <Button
            type='button'
            variant='secondary'
            loading={retryLoad.retrying}
            onClick={() => void retryLoad.retry()}
          >
            Thử lại
          </Button>
          <Button asChild variant='secondary'>
            <Link to='/my/products'>Quay lại danh sách</Link>
          </Button>
        </div>
      </PageContainer>
    );
  }

  const isDraft = product.status === PRODUCT_STATUS.DRAFT;
  const isReturned = product.status === PRODUCT_STATUS.RETURNED;
  const isEditable = isDraft || isReturned;
  const savedSubmitIssues = isEditable ? getSavedProductSubmitIssues(product) : [];
  const isSubmitted = product.status === PRODUCT_STATUS.SUBMITTED;
  const isCompleted = product.status === PRODUCT_STATUS.COMPLETED;
  const isPublished = product.publicationState === PRODUCT_PUBLICATION_STATE.PUBLISHED;
  const isUpdatingResult = product.publicationState === PRODUCT_PUBLICATION_STATE.UPDATING;
  const resultReady = isCompleted && typeof product.finalScore === 'number' && isPublished;

  const formEntries = formatFormEntries(product.formData);
  const { imageAttachments, documentAttachments } = partitionProductAttachments(
    product.attachments,
  );
  const statusTone = PRODUCT_STATUS_TONE[product.status] ?? 'status-badge';
  const registrantName = session?.user.fullName ?? 'Chủ thể đăng ký';
  const registrantEmail = session?.user.email ?? '';
  const registrantPhone = session?.user.phone ?? null;

  return (
    <PageContainer>
      <PageHeader
        backLink={
          <Link className='text-link text-sm' to='/my/products'>
            <ArrowLeft size={16} aria-hidden='true' /> Quay lại danh sách
          </Link>
        }
        title={product.name}
        badge={
          <Badge variant='outline' className={statusTone}>
            {formatStatusLabel(product.status, true)}
          </Badge>
        }
        description={
          <>
            Mã hồ sơ: {displayProductCode(product)} · Người đăng ký:{' '}
            <strong>{registrantName}</strong>
            {registrantEmail ? ` (${registrantEmail})` : ''} · Phân loại: {product.category.name}
            {product.submittedAt ? ` · Ngày nộp: ${formatDateTime(product.submittedAt)}` : ''}
          </>
        }
        actions={
          <>
            <RegistrationPrintMenu productId={product.id} />
            {resultReady && (
              <Button asChild variant='outline'>
                <Link to='/print/products/$id/results' params={{ id: product.id }}>
                  In kết quả đánh giá
                </Link>
              </Button>
            )}
            {isEditable && (
              <>
                <Button asChild variant='secondary'>
                  <Link to='/my/products/$id/edit' params={{ id: product.id }}>
                    {isReturned ? 'Chỉnh sửa hồ sơ' : 'Sửa bản nháp'}
                  </Link>
                </Button>
                <Button
                  type='button'
                  variant='primary'
                  disabled={busy}
                  onClick={() => {
                    setError('');
                    setConfirmAction(ADMIN_MODAL_ACTION.SUBMIT);
                  }}
                >
                  {isReturned ? 'Nộp lại hồ sơ' : 'Nộp hồ sơ'}
                </Button>
                {isDraft && (
                  <Button
                    type='button'
                    variant='destructive-outline'
                    disabled={busy}
                    onClick={() => {
                      setError('');
                      setConfirmAction(ADMIN_MODAL_ACTION.DELETE);
                    }}
                  >
                    Xóa bản nháp
                  </Button>
                )}
              </>
            )}
          </>
        }
      />

      {product.returnReason && (
        <div
          role='alert'
          className='border-destructive/40 bg-destructive/10 mb-4 rounded-lg border p-4 text-sm'
        >
          <p className='text-destructive font-semibold'>Lý do trả lại hồ sơ:</p>
          <p className='mt-1'>{product.returnReason}</p>
        </div>
      )}

      {statusNote && (
        <p className='form-message' role='status'>
          {statusNote}
        </p>
      )}

      {visibleError && <AlertError title='Không thể thực hiện thao tác' errors={[visibleError]} />}

      {isEditable && savedSubmitIssues.length > 0 && (
        <AlertError
          title='Hồ sơ chưa đủ điều kiện nộp (cần bổ sung và lưu trước khi nộp)'
          errors={savedSubmitIssues}
        />
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setConfirmAction(null);
        }}
        title={
          confirmAction === ADMIN_MODAL_ACTION.SUBMIT
            ? `${isReturned ? 'Nộp lại hồ sơ' : 'Nộp hồ sơ'}: ${product.name}`
            : `Xóa bản nháp: ${product.name}`
        }
        description={
          confirmAction === ADMIN_MODAL_ACTION.SUBMIT
            ? savedSubmitIssues.length > 0
              ? 'Hồ sơ hiện chưa đủ các trường bắt buộc đã lưu. Hãy mở trang chỉnh sửa để bổ sung và lưu lại trước khi nộp.'
              : 'Sau khi nộp, hồ sơ được chuyển tới Chủ trì / Quản trị xét duyệt trước khi phân công chấm điểm.'
            : 'Bản nháp sẽ bị xóa vĩnh viễn và không thể khôi phục.'
        }
        confirmLabel={
          confirmAction === ADMIN_MODAL_ACTION.SUBMIT
            ? isReturned
              ? 'Nộp lại hồ sơ'
              : 'Nộp hồ sơ'
            : 'Xóa bản nháp'
        }
        destructive={confirmAction === ADMIN_MODAL_ACTION.DELETE}
        pending={busy}
        confirmDisabled={
          confirmAction === ADMIN_MODAL_ACTION.SUBMIT && savedSubmitIssues.length > 0
        }
        error={
          confirmAction === ADMIN_MODAL_ACTION.SUBMIT && savedSubmitIssues.length > 0
            ? savedSubmitIssues
            : error
        }
        onConfirm={() => {
          if (confirmAction === ADMIN_MODAL_ACTION.SUBMIT) void submitOwner();
          else if (confirmAction === ADMIN_MODAL_ACTION.DELETE) void removeOwner();
        }}
      />

      <ConfirmDialog
        open={removingAttachment !== null}
        onOpenChange={(open) => {
          if (!open && !busy) setRemovingAttachment(null);
        }}
        title={`Xóa tệp đính kèm: ${removingAttachment?.fileName ?? ''}`}
        description='Tệp sẽ bị xóa khỏi hồ sơ sản phẩm.'
        confirmLabel='Xóa tệp'
        destructive
        pending={busy}
        onConfirm={() => {
          if (removingAttachment) void removeOwnerAttachment(removingAttachment.id);
        }}
      />

      <Tabs value={selectedTab} onValueChange={changeDetailTab}>
        <TabsList aria-label='Nội dung hồ sơ'>
          <TabsTrigger value={ADMIN_PRODUCT_DETAIL_TAB.INFORMATION}>Thông tin</TabsTrigger>
          <TabsTrigger value={ADMIN_PRODUCT_DETAIL_TAB.REGISTRATION}>
            Phiếu đăng ký sản phẩm
          </TabsTrigger>
          <TabsTrigger value={ADMIN_PRODUCT_DETAIL_TAB.FILES}>Tệp</TabsTrigger>
          <TabsTrigger value={ADMIN_PRODUCT_DETAIL_TAB.PROGRESS}>Tiến độ</TabsTrigger>
          <TabsTrigger value={ADMIN_PRODUCT_DETAIL_TAB.RESULTS}>Kết quả</TabsTrigger>
        </TabsList>

        <TabsContent value={ADMIN_PRODUCT_DETAIL_TAB.INFORMATION}>
          <ProductInformationTab
            product={product}
            adminProduct={undefined}
            isOwner
            registrantName={registrantName}
            registrantEmail={registrantEmail}
            registrantPhone={registrantPhone}
            isPublished={isPublished}
            isUpdatingResult={isUpdatingResult}
            isCompleted={isCompleted}
            resultReady={resultReady}
          />
        </TabsContent>

        <TabsContent value={ADMIN_PRODUCT_DETAIL_TAB.REGISTRATION}>
          <ProductRegistrationTab product={product} isDraft={isDraft} formEntries={formEntries} />
        </TabsContent>

        <TabsContent value={ADMIN_PRODUCT_DETAIL_TAB.FILES}>
          <ProductFilesTab
            productId={product.id}
            productName={product.name}
            attachments={product.attachments}
            imageAttachments={imageAttachments}
            documentAttachments={documentAttachments}
            imageDimensions={imageDimensions}
            onSetImageDimensions={setImageDimensions}
            previewImageIndex={previewImageIndex}
            onPreviewImageIndexChange={setPreviewImageIndex}
            attachmentMode={PRODUCT_WORKSPACE_MODE.OWNER}
            canDelete={isEditable}
            busy={busy}
            onRequestRemoveAttachment={(attachment) => {
              setError('');
              setRemovingAttachment(attachment);
            }}
          />
        </TabsContent>

        <TabsContent value={ADMIN_PRODUCT_DETAIL_TAB.PROGRESS}>
          <ProductProgressTab
            product={product}
            adminProduct={undefined}
            ownerProduct={product}
            isOwner
            isSubmitted={isSubmitted}
            canView={false}
            canAssignJudges={false}
            isScoringOrApproved={false}
            busy={busy}
            addingJudge={false}
            restoreConfirmPromptOpen={false}
            selectedAddJudgeId=''
            onSelectedAddJudgeIdChange={() => {}}
            addJudgeReason=''
            onAddJudgeReasonChange={() => {}}
            eligibleManualJudges={[]}
            onAddJudge={() => {}}
            onRequestReopenEvaluation={() => {}}
            onRequestRemoveAssignment={() => {}}
          />
        </TabsContent>

        <TabsContent value={ADMIN_PRODUCT_DETAIL_TAB.RESULTS}>
          <PageSection>
            <h2 className='mb-3'>Kết quả đánh giá</h2>
            {resultReady ? (
              <div className='space-y-4'>
                <dl className='detail-facts'>
                  <div>
                    <dt>Điểm tổng hợp</dt>
                    <dd className='font-semibold'>{formatExactScore(product.finalScore)} điểm</dd>
                  </div>
                  <div>
                    <dt>Phân hạng OCOP</dt>
                    <dd className='font-semibold'>{formatStarRatingLabel(product.starRating)}</dd>
                  </div>
                </dl>
                <div className='admin-actions'>
                  <Button asChild variant='secondary'>
                    <Link to='/print/products/$id/results' params={{ id: product.id }}>
                      In kết quả đánh giá
                    </Link>
                  </Button>
                </div>
              </div>
            ) : (
              <p className='text-muted text-sm' role='status'>
                {getOwnerPendingResultMessage({
                  isDraft,
                  isReturned,
                  isUpdatingResult,
                  isCompleted,
                  returnReason: product.returnReason,
                })}
              </p>
            )}
          </PageSection>
        </TabsContent>
      </Tabs>
    </PageContainer>
  );
}
