import { EVALUATION_STATUS, PRODUCT_STATUS, type ProductResultsPrintData } from '@ocop/shared';
import { formatDateTime } from '../../lib/admin-date';
import {
  displayProductCode,
  formatExactScore,
  formatStarRatingLabel,
} from '../../lib/print-format';

function formatViDateTime(value: string | null | undefined): string {
  return formatDateTime(value) || '—';
}

export { BlankCriteriaPrintSheet, EvaluationPrintSheet } from './CriteriaPdfmeEditor';
export { PrintPageToolbar } from './PrintPageToolbar';
export {
  Mau02PrintSheet,
  Mau03PrintSheet,
  RegistrationFormSwitcher,
  RegistrationPrintSheet,
} from './RegistrationPdfmeEditor';
export { RegistrationPrintMenu } from './RegistrationPrintMenu';

export function ProductResultsPrintSheet({ data }: { data: ProductResultsPrintData }) {
  const { product, criteriaSet, evaluations, criteriaSummary } = data;
  const isCompleted = product.status === PRODUCT_STATUS.COMPLETED;
  return (
    <article className='ocop-print-sheet' aria-label='Bảng tổng hợp kết quả đánh giá OCOP'>
      <header className='print-sheet-header'>
        {!isCompleted && <div className='print-watermark'>TIẾN ĐỘ CHẤM — CHƯA HOÀN TẤT</div>}
        <p className='print-gov-header'>
          CHƯƠNG TRÌNH MỖI XÃ MỘT SẢN PHẨM (OCOP) — BẢNG TỔNG HỢP KẾT QUẢ CHẤM ĐIỂM
        </p>
        <h1>BẢNG TỔNG HỢP KẾT QUẢ ĐÁNH GIÁ SẢN PHẨM OCOP</h1>
        {!isCompleted && (
          <p className='print-warning-banner' role='status'>
            Hồ sơ chưa hoàn tất chấm điểm — Bản in này chỉ phản ánh tiến độ các phiếu hiện có, chưa
            có điểm cuối cùng hoặc mức sao.
          </p>
        )}
        <dl className='print-meta-grid'>
          <div>
            <dt>Tên sản phẩm:</dt>
            <dd>
              <strong>{product.name}</strong> (
              {product.codeFromCurrentProduct ? 'Mã hồ sơ hiện tại: ' : 'Mã hồ sơ: '}
              {displayProductCode(product)})
            </dd>
          </div>
          <div>
            <dt>Chủ thể đăng ký:</dt>
            <dd>{product.entityName ?? 'Chưa khai báo'}</dd>
          </div>
          <div>
            <dt>Danh mục sản phẩm:</dt>
            <dd>{product.categoryName}</dd>
          </div>
          <div>
            <dt>Địa bàn:</dt>
            <dd>
              {product.localityName
                ? `${product.localityName} · ${product.provinceName ?? ''}`
                : 'Chưa xác định địa bàn'}
            </dd>
          </div>
          <div>
            <dt>Bộ tiêu chí áp dụng:</dt>
            <dd>
              {criteriaSet
                ? `${criteriaSet.name ?? product.categoryName} (${criteriaSet.source ?? 'QĐ 26/2026/QĐ-TTg'} · v${criteriaSet.version})`
                : '—'}
            </dd>
          </div>
          <div>
            <dt>Ngày nộp / Ngày hoàn tất:</dt>
            <dd>
              Nộp: {formatViDateTime(product.submittedAt)} · Hoàn tất:{' '}
              {formatViDateTime(product.completedAt)}
            </dd>
          </div>
          <div>
            <dt>Điểm tổng hợp cuối cùng:</dt>
            <dd>
              <strong>
                {isCompleted
                  ? `${formatExactScore(product.finalScore)} / 100 điểm`
                  : 'Chưa hoàn tất'}
              </strong>
            </dd>
          </div>
          <div>
            <dt>Mức sao tính từ điểm hệ thống:</dt>
            <dd>
              <strong>
                {isCompleted
                  ? (product.starLabel ?? formatStarRatingLabel(product.starRating))
                  : 'Chưa xếp sao'}
              </strong>
            </dd>
          </div>
        </dl>
        {isCompleted && product.starRating === 5 && (
          <p className='print-disclaimer-box'>
            <strong>Ghi chú pháp lý:</strong> Kết quả từ 90 đến 100 điểm được hệ thống ghi nhận là{' '}
            <strong>mức điểm 5 sao / đề nghị xem xét 5 sao</strong> theo điểm chấm, không thay thế
            Quyết định công nhận sản phẩm OCOP cấp quốc gia của cơ quan có thẩm quyền.
          </p>
        )}
      </header>

      <h2>1. Danh sách phiếu chấm của các thành viên Hội đồng</h2>
      <p className='print-table-scroll-hint no-print'>Cuộn ngang để xem đầy đủ bảng.</p>
      <div
        className='print-table-scroll'
        role='region'
        aria-label='Phiếu chấm của các thành viên Hội đồng'
        tabIndex={0}
      >
        <table className='print-table'>
          <thead>
            <tr>
              <th scope='col'>Thành viên chấm</th>
              <th scope='col'>Đơn vị công tác (tại thời điểm nộp)</th>
              <th scope='col'>Phạm vi phân công</th>
              <th scope='col'>Trạng thái</th>
              <th scope='col'>Thời điểm nộp</th>
              <th scope='col'>Tổng điểm trong phạm vi</th>
            </tr>
          </thead>
          <tbody>
            {evaluations.length === 0 ? (
              <tr>
                <td colSpan={6}>Chưa có phiếu chấm nào được nộp.</td>
              </tr>
            ) : (
              evaluations.map((ev) => (
                <tr key={ev.id}>
                  <td>
                    <strong>{ev.judgeName}</strong>
                  </td>
                  <td>{ev.organizationUnitName ?? 'Chưa gán đơn vị'}</td>
                  <td>
                    {ev.isPartialScope
                      ? `Phân công một phần (Tối đa ${ev.scopeMaxScore} điểm)`
                      : `Toàn bộ tiêu chí (Tối đa ${ev.scopeMaxScore} điểm)`}
                  </td>
                  <td>
                    {ev.status === EVALUATION_STATUS.SUBMITTED ? 'Đã nộp' : 'BẢN NHÁP — CHƯA NỘP'}
                  </td>
                  <td>{formatViDateTime(ev.submittedAt)}</td>
                  <td className='print-num'>
                    {ev.total !== null
                      ? `${formatExactScore(ev.total)} / ${ev.scopeMaxScore}`
                      : '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h2>2. Tổng hợp điểm trung bình theo từng tiêu chí</h2>
      <div
        className='print-table-scroll'
        role='region'
        aria-label='Điểm trung bình theo từng tiêu chí'
        tabIndex={0}
      >
        <table className='print-table'>
          <thead>
            <tr>
              <th scope='col' style={{ width: '14%' }}>
                Mã tiêu chí
              </th>
              <th scope='col' style={{ width: '54%' }}>
                Tên tiêu chí
              </th>
              <th scope='col' style={{ width: '16%' }}>
                Điểm tối đa
              </th>
              <th scope='col' style={{ width: '16%' }}>
                Điểm trung bình
              </th>
            </tr>
          </thead>
          <tbody>
            {criteriaSummary.map((row) => (
              <tr key={row.criterionId}>
                <td>
                  <strong>{row.code}</strong>
                </td>
                <td>{row.name}</td>
                <td className='print-num'>{row.maxScore}</td>
                <td className='print-num'>{formatExactScore(row.averageScore)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope='row' colSpan={2}>
                ĐIỂM TỔNG HỢP CUỐI CÙNG &amp; MỨC SAO THEO ĐIỂM
              </th>
              <th className='print-num'>100</th>
              <th className='print-num'>
                {isCompleted
                  ? `${formatExactScore(product.finalScore)} điểm (${product.starLabel ?? formatStarRatingLabel(product.starRating)})`
                  : 'Chưa hoàn tất'}
              </th>
            </tr>
          </tfoot>
        </table>
      </div>

      <footer className='print-signatures'>
        <div>
          <strong>TỔ THƯ KÝ HỘI ĐỒNG</strong>
          <p>(Ký, ghi rõ họ tên)</p>
        </div>
        <div>
          <strong>CHỦ TỊCH HỘI ĐỒNG ĐÁNH GIÁ OCOP</strong>
          <p>(Ký, đóng dấu, ghi rõ họ tên)</p>
        </div>
      </footer>
      <p className='print-footnote'>
        Thời điểm kết xuất bảng tổng hợp: {formatViDateTime(data.generatedAt)}
      </p>
    </article>
  );
}
