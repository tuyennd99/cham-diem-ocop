import { useState, type ReactNode } from 'react';
import type { BlankCriteriaPrintData, EvaluationPrintData } from '@ocop/shared';
import type { Font, Template } from '@pdfme/common';
import { Checkbox } from '@/components/ui/checkbox';
import type { AdminProductSearch } from '../../lib/admin-search';
import {
  alignCriteriaRowsOnChange,
  buildCriteriaPrintTemplate,
  formatProductCodeFilename,
  mergeCriteriaSummaryAppendix,
  moveCriteriaRowToPage,
  syncCriteriaRowUpdate,
  validateCriteriaPdfmeLayout,
} from '../../lib/criteria-pdfme';
import { formatExactScore } from '../../lib/print-format';
import { A4PdfmeEditor } from './A4PdfmeEditor';

function exportPdfFilename(data: BlankCriteriaPrintData | EvaluationPrintData): string {
  const key =
    data.kind === 'EVALUATION'
      ? (data.product.categoryId ?? data.criteriaSet.categoryId ?? 'ocop')
      : (data.criteriaSet.categoryId ?? data.criteriaSet.id);
  const safeKey = key.replace(/[^a-z0-9-]+/giu, '-').toLowerCase();
  const fallback =
    data.kind === 'EVALUATION'
      ? `phieu-cham-diem-${safeKey}-a4.pdf`
      : `phieu-tieu-chi-trang-${safeKey}-a4.pdf`;
  return formatProductCodeFilename(data.product, fallback);
}

export function BlankCriteriaPrintSheet({
  data,
  backTo = '/admin/scoring-forms',
  backSearch,
  backLabel = 'Danh sách phiếu đã đánh giá',
  toolbarChildren,
}: {
  data: BlankCriteriaPrintData;
  backTo?: string;
  backSearch?: AdminProductSearch;
  backLabel?: string;
  toolbarChildren?: ReactNode;
}) {
  const title = data.product
    ? 'Xem trước Phiếu tiêu chí trắng gắn hồ sơ (A4)'
    : 'Xem trước Mẫu phiếu tiêu chí trắng A4';

  return (
    <A4PdfmeEditor
      templateKey={`criteria-blank:${data.criteriaSet.id}:${data.product?.id ?? 'standalone'}`}
      buildTemplate={async (font: Font): Promise<Template> => {
        const result = await buildCriteriaPrintTemplate(data, font);
        return result.template;
      }}
      validateLayout={validateCriteriaPdfmeLayout}
      onCanvasChange={alignCriteriaRowsOnChange}
      onUpdateField={syncCriteriaRowUpdate}
      onMoveFieldToPage={moveCriteriaRowToPage}
      backTo={backTo}
      backSearch={backSearch}
      backLabel={backLabel}
      title={title}
      canvasAriaLabel='Bố cục A4 Phiếu tiêu chí trắng'
      exportFilename={exportPdfFilename(data)}
      toolbarChildren={toolbarChildren}
    />
  );
}

export function EvaluationPrintSheet({
  data,
  backTo = '/admin/scoring-forms',
  backSearch,
  backLabel = 'Danh sách phiếu chấm',
  toolbarChildren,
}: {
  data: EvaluationPrintData;
  backTo?: string;
  backSearch?: AdminProductSearch;
  backLabel?: string;
  toolbarChildren?: ReactNode;
}) {
  const [includeSummaryAppendix, setIncludeSummaryAppendix] = useState(false);
  const [historicalWarning, setHistoricalWarning] = useState<string | undefined>(undefined);

  const preUpgradeNotice =
    !data.isDraft && !data.historicalValuesVerified
      ? 'Lưu ý dữ liệu lịch sử: Phiếu nộp trước khi nâng cấp hệ thống, một số thông tin đơn vị/thời điểm có thể không đầy đủ.'
      : undefined;
  const warningBanner =
    [historicalWarning, preUpgradeNotice].filter(Boolean).join(' ') || undefined;

  const scoreBadge = (
    <div className='print-score-summary' aria-label='Tổng điểm thực đạt'>
      <div className='print-score-summary-main'>
        <span className='print-score-summary-label'>Điểm đạt</span>
        <strong className='print-score-summary-value'>
          {formatExactScore(data.total)}
          <span className='print-score-summary-max'>/{data.scopeMaxScore}</span>
        </strong>
      </div>
      {(data.isPartialScope || (data.product.codeFromCurrentProduct && data.product.code)) && (
        <div className='print-score-summary-meta'>
          {data.isPartialScope && (
            <span className='print-score-summary-scope'>Phạm vi một phần</span>
          )}
          {data.product.codeFromCurrentProduct && data.product.code && (
            <div className='print-score-summary-code-row'>
              <span className='print-score-summary-meta-label'>Mã hồ sơ hiện tại:</span>
              <span className='print-score-summary-code'>{data.product.code}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );

  return (
    <A4PdfmeEditor
      templateKey={`evaluation:${data.evaluationId ?? data.product.id}`}
      rebuildKey={`summary:${includeSummaryAppendix ? '1' : '0'}`}
      buildTemplate={async (font: Font): Promise<Template> => {
        const result = await buildCriteriaPrintTemplate(data, font, { includeSummaryAppendix });
        setHistoricalWarning(result.historicalMismatchWarning);
        return result.template;
      }}
      mergeOnRebuild={mergeCriteriaSummaryAppendix}
      validateLayout={validateCriteriaPdfmeLayout}
      onCanvasChange={alignCriteriaRowsOnChange}
      onUpdateField={syncCriteriaRowUpdate}
      onMoveFieldToPage={moveCriteriaRowToPage}
      backTo={backTo}
      backSearch={backSearch}
      backLabel={backLabel}
      title='Xem trước Phiếu chấm sản phẩm A4'
      canvasAriaLabel='Bố cục A4 Phiếu chấm điểm sản phẩm OCOP'
      exportFilename={exportPdfFilename(data)}
      warningBanner={warningBanner}
      toolbarChildren={
        <>
          {scoreBadge}
          {toolbarChildren}
        </>
      }
      renderExtraOptions={({ busy }) => (
        <div className='registration-pdfme-appendices'>
          <label>
            <Checkbox
              checked={includeSummaryAppendix}
              disabled={busy}
              onCheckedChange={(checked) => setIncludeSummaryAppendix(checked === true)}
            />
            <span>Kèm trang phụ lục tóm tắt thông tin phiếu chấm</span>
          </label>
        </div>
      )}
    />
  );
}
