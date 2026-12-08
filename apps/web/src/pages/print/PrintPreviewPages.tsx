import { STAFF_PERMISSION } from '@ocop/shared';
import { useRetry } from '@/hooks/use-retry';
import AlertError from '@/components/alert-error';
import PageSpin from '@/components/page-spin';
import { Button } from '@/components/ui/button';
import {
  BlankCriteriaPrintSheet,
  EvaluationPrintSheet,
  Mau02PrintSheet,
  Mau03PrintSheet,
  PrintPageToolbar,
  ProductResultsPrintSheet,
  RegistrationFormSwitcher,
  RegistrationPrintSheet,
} from '../../components/print/OcopPrintSheets';
import {
  ADMIN_PRODUCT_DETAIL_TAB,
  PRODUCT_WORKSPACE_MODE,
  REGISTRATION_PRINT_FORM,
} from '../../constants/consts';
import type { AdminProductSearch, RegistrationPrintSearch } from '../../lib/admin-search';
import { errorText } from '../../lib/api-error';
import { useSession } from '../../lib/auth';
import { hasStaffPermission } from '../../lib/session-contract';
import {
  useCriteriaSetPrintData,
  useEvaluationPrintData,
  useJudgeEvaluationPrintData,
  useProductCriteriaPrintData,
  useRegistrationPrintData,
  useResultsPrintData,
} from '../../queries/scoring-print';

function resolveProductReturnMode(
  returnMode: AdminProductSearch['returnMode'],
  fallback: typeof PRODUCT_WORKSPACE_MODE.PRODUCTS | typeof PRODUCT_WORKSPACE_MODE.REGISTRATIONS,
) {
  return returnMode === PRODUCT_WORKSPACE_MODE.PRODUCTS ||
    returnMode === PRODUCT_WORKSPACE_MODE.REGISTRATIONS
    ? returnMode
    : fallback;
}

function PrintLoadError({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => Promise<unknown>;
}) {
  const retry = useRetry(message, onRetry);
  if (!retry.error) return null;
  return (
    <section className='route-panel space-y-2'>
      <AlertError title='Không tải được dữ liệu bản in' errors={[retry.error]} />
      <Button
        type='button'
        variant='secondary'
        loading={retry.retrying}
        onClick={() => void retry.retry()}
      >
        Thử lại
      </Button>
    </section>
  );
}

export function BlankCriteriaPrintPreviewPage({ criteriaSetId }: { criteriaSetId: string }) {
  const { data, error, isPending, refetch } = useCriteriaSetPrintData(criteriaSetId);
  const err = errorText(error);
  return (
    <section className='print-preview-page'>
      {data?.data ? (
        <BlankCriteriaPrintSheet
          data={data.data}
          backTo='/admin/scoring-forms'
          backLabel='Danh sách phiếu đã đánh giá'
        />
      ) : (
        <>
          <PrintPageToolbar
            backTo='/admin/scoring-forms'
            backLabel='Danh sách phiếu đã đánh giá'
            title='Xem trước Mẫu phiếu tiêu chí trắng A4'
            printAction={
              err ? (
                <span role='status' data-print-readiness='error'>
                  Không tải được dữ liệu phiếu
                </span>
              ) : (
                <span>Đang tải dữ liệu phiếu…</span>
              )
            }
          />
          {isPending && <PageSpin />}
          <PrintLoadError message={err} onRetry={refetch} />
        </>
      )}
    </section>
  );
}

export function ProductCriteriaPrintPreviewPage({
  productId,
  search,
}: {
  productId: string;
  search: RegistrationPrintSearch;
}) {
  const session = useSession();
  const isStaffViewer =
    hasStaffPermission(session?.user, STAFF_PERMISSION.ADMIN_VIEW) ||
    hasStaffPermission(session?.user, STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
  const canSwitchToRegistrationForms =
    !isStaffViewer || hasStaffPermission(session?.user, STAFF_PERMISSION.ADMIN_VIEW);
  const mode = isStaffViewer ? PRODUCT_WORKSPACE_MODE.ADMIN : PRODUCT_WORKSPACE_MODE.OWNER;
  const backTo = isStaffViewer
    ? `/admin/${resolveProductReturnMode(search.returnMode, PRODUCT_WORKSPACE_MODE.REGISTRATIONS)}/${encodeURIComponent(productId)}`
    : `/my/products/${encodeURIComponent(productId)}`;
  const { returnMode: _returnMode, form: _form, ...backSearch } = search;
  const switcherBaseSearch = isStaffViewer
    ? { ...backSearch, ...(search.returnMode ? { returnMode: search.returnMode } : {}) }
    : undefined;
  const switcher = canSwitchToRegistrationForms ? (
    <RegistrationFormSwitcher
      productId={productId}
      currentForm='criteria'
      baseSearch={switcherBaseSearch}
    />
  ) : undefined;

  const { data, error, isPending, refetch } = useProductCriteriaPrintData(mode, productId);
  const err = errorText(error);
  return (
    <section className='print-preview-page'>
      {data?.data ? (
        <BlankCriteriaPrintSheet
          key={`${data.data.criteriaSet.id}:${data.data.product?.id ?? productId}`}
          data={data.data}
          backTo={backTo}
          backSearch={isStaffViewer ? backSearch : undefined}
          backLabel='Quay lại hồ sơ'
          toolbarChildren={switcher}
        />
      ) : (
        <>
          <PrintPageToolbar
            backTo={backTo}
            backSearch={isStaffViewer ? backSearch : undefined}
            backLabel='Quay lại hồ sơ'
            title='Xem trước Phiếu tiêu chí trắng gắn hồ sơ (A4)'
            printAction={
              err ? (
                <span role='status' data-print-readiness='error'>
                  Không tải được dữ liệu phiếu
                </span>
              ) : (
                <span>Đang tải dữ liệu phiếu…</span>
              )
            }
          />
          {isPending && <PageSpin />}
          <PrintLoadError message={err} onRetry={refetch} />
        </>
      )}
    </section>
  );
}

export function AdminEvaluationPrintPreviewPage({
  evaluationId,
  search,
}: {
  evaluationId: string;
  search?: AdminProductSearch;
}) {
  const { data, error, isPending, refetch } = useEvaluationPrintData(evaluationId);
  const err = errorText(error);
  const { returnMode, returnProductId, ...restSearch } = search ?? {};
  const backTo = returnProductId
    ? `/admin/${resolveProductReturnMode(returnMode, PRODUCT_WORKSPACE_MODE.PRODUCTS)}/${encodeURIComponent(returnProductId)}`
    : '/admin/scoring-forms';
  const backSearch = returnProductId
    ? { ...restSearch, tab: restSearch.tab ?? ADMIN_PRODUCT_DETAIL_TAB.RESULTS }
    : undefined;
  const backLabel = returnProductId ? 'Quay lại hồ sơ' : 'Danh sách phiếu chấm';

  return (
    <section className='print-preview-page'>
      {data?.data ? (
        <EvaluationPrintSheet
          key={data.data.evaluationId}
          data={data.data}
          backTo={backTo}
          backSearch={backSearch}
          backLabel={backLabel}
        />
      ) : (
        <>
          <PrintPageToolbar
            backTo={backTo}
            backSearch={backSearch}
            backLabel={backLabel}
            title='Xem trước Phiếu chấm sản phẩm A4'
            printAction={
              err ? (
                <span role='status' data-print-readiness='error'>
                  Không tải được dữ liệu phiếu
                </span>
              ) : (
                <span>Đang tải dữ liệu phiếu…</span>
              )
            }
          />
          {isPending && <PageSpin />}
          <PrintLoadError message={err} onRetry={refetch} />
        </>
      )}
    </section>
  );
}

export function JudgeEvaluationPrintPreviewPage({ productId }: { productId: string }) {
  const { data, error, isPending, refetch } = useJudgeEvaluationPrintData(productId);
  const err = errorText(error);
  const backTo = `/judge/products/${encodeURIComponent(productId)}`;
  return (
    <section className='print-preview-page'>
      {data?.data ? (
        <EvaluationPrintSheet
          key={data.data.evaluationId}
          data={data.data}
          backTo={backTo}
          backLabel='Quay lại màn chấm điểm'
        />
      ) : (
        <>
          <PrintPageToolbar
            backTo={backTo}
            backLabel='Quay lại màn chấm điểm'
            title='Xem trước Phiếu chấm cá nhân A4'
            printAction={
              err ? (
                <span role='status' data-print-readiness='error'>
                  Không tải được dữ liệu phiếu
                </span>
              ) : (
                <span>Đang tải dữ liệu phiếu…</span>
              )
            }
          />
          {isPending && <PageSpin />}
          <PrintLoadError message={err} onRetry={refetch} />
        </>
      )}
    </section>
  );
}

export function ProductRegistrationPrintPreviewPage({
  productId,
  search,
}: {
  productId: string;
  search: RegistrationPrintSearch;
}) {
  const session = useSession();
  const isStaffViewer =
    hasStaffPermission(session?.user, STAFF_PERMISSION.ADMIN_VIEW) ||
    hasStaffPermission(session?.user, STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
  const mode = isStaffViewer ? PRODUCT_WORKSPACE_MODE.ADMIN : PRODUCT_WORKSPACE_MODE.OWNER;
  const backTo = isStaffViewer
    ? `/admin/${resolveProductReturnMode(search.returnMode, PRODUCT_WORKSPACE_MODE.REGISTRATIONS)}/${encodeURIComponent(productId)}`
    : `/my/products/${encodeURIComponent(productId)}`;
  const { returnMode: _returnMode, form: rawForm, ...backSearch } = search;
  const currentForm =
    rawForm === REGISTRATION_PRINT_FORM.MAU_02
      ? REGISTRATION_PRINT_FORM.MAU_02
      : rawForm === REGISTRATION_PRINT_FORM.MAU_03
        ? REGISTRATION_PRINT_FORM.MAU_03
        : REGISTRATION_PRINT_FORM.MAU_01;
  const switcherBaseSearch = isStaffViewer
    ? { ...backSearch, ...(search.returnMode ? { returnMode: search.returnMode } : {}) }
    : undefined;
  const switcher = (
    <RegistrationFormSwitcher
      productId={productId}
      currentForm={currentForm}
      baseSearch={switcherBaseSearch}
    />
  );
  const fallbackTitle =
    currentForm === REGISTRATION_PRINT_FORM.MAU_02
      ? 'Xem trước Báo cáo tự đánh giá Mẫu số 02 (A4)'
      : currentForm === REGISTRATION_PRINT_FORM.MAU_03
        ? 'Xem trước Báo cáo đánh giá Mẫu số 03 (A4)'
        : 'Xem trước Phiếu đăng ký Mẫu số 01 (A4)';

  const { data, error, isPending, refetch } = useRegistrationPrintData(mode, productId);
  const err = errorText(error);
  return (
    <section className='print-preview-page'>
      {data?.data ? (
        currentForm === REGISTRATION_PRINT_FORM.MAU_02 ? (
          <Mau02PrintSheet
            key={`${data.data.product.id}-mau-02`}
            data={data.data}
            backTo={backTo}
            backSearch={isStaffViewer ? backSearch : undefined}
            toolbarChildren={switcher}
          />
        ) : currentForm === REGISTRATION_PRINT_FORM.MAU_03 ? (
          <Mau03PrintSheet
            key={`${data.data.product.id}-mau-03`}
            data={data.data}
            backTo={backTo}
            backSearch={isStaffViewer ? backSearch : undefined}
            toolbarChildren={switcher}
          />
        ) : (
          <RegistrationPrintSheet
            key={`${data.data.product.id}-mau-01`}
            data={data.data}
            attachmentMode={mode}
            backTo={backTo}
            backSearch={isStaffViewer ? backSearch : undefined}
            toolbarChildren={switcher}
          />
        )
      ) : (
        <>
          <PrintPageToolbar
            backTo={backTo}
            backSearch={isStaffViewer ? backSearch : undefined}
            backLabel='Quay lại hồ sơ'
            title={fallbackTitle}
            printAction={
              err ? (
                <span role='status' data-print-readiness='error'>
                  Không tải được dữ liệu phiếu
                </span>
              ) : (
                <span>Đang tải dữ liệu phiếu…</span>
              )
            }
          />
          {isPending && <PageSpin />}
          <PrintLoadError message={err} onRetry={refetch} />
        </>
      )}
    </section>
  );
}

export function ProductResultsPrintPreviewPage({
  productId,
  search,
}: {
  productId: string;
  search: AdminProductSearch;
}) {
  const session = useSession();
  const isStaffViewer =
    hasStaffPermission(session?.user, STAFF_PERMISSION.ADMIN_VIEW) ||
    hasStaffPermission(session?.user, STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF);
  const mode = isStaffViewer ? PRODUCT_WORKSPACE_MODE.ADMIN : PRODUCT_WORKSPACE_MODE.OWNER;
  const fromScoringForms = isStaffViewer && search.returnMode === 'scoring-forms';
  const backTo = fromScoringForms
    ? '/admin/scoring-forms'
    : isStaffViewer
      ? `/admin/${resolveProductReturnMode(search.returnMode, PRODUCT_WORKSPACE_MODE.PRODUCTS)}/${encodeURIComponent(productId)}`
      : `/my/products/${encodeURIComponent(productId)}`;
  const { returnMode: _returnMode, ...restSearch } = search;
  const backSearch = isStaffViewer && !fromScoringForms ? restSearch : undefined;
  const backLabel = fromScoringForms ? 'Danh sách phiếu đã đánh giá' : 'Quay lại hồ sơ';

  const { data, error, isPending, refetch } = useResultsPrintData(mode, productId);
  const err = errorText(error);
  return (
    <section className='print-preview-page'>
      <PrintPageToolbar
        backTo={backTo}
        backSearch={backSearch}
        backLabel={backLabel}
        title='Xem trước Bảng tổng hợp kết quả đánh giá OCOP (A4)'
      />
      {isPending && <PageSpin />}
      <PrintLoadError message={err} onRetry={refetch} />
      {data?.data && <ProductResultsPrintSheet data={data.data} />}
    </section>
  );
}
