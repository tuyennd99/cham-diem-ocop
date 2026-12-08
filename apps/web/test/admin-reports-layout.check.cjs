// Run with the web dev server and Playwright available on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { PDFDocument } = require('@pdfme/pdf-lib');

const base = process.env.UI_CHECK_URL || 'http://127.0.0.1:5173';
const session = {
  accessToken: 'fixture-token',
  user: {
    id: 'staff', email: 'staff@ocop.test', fullName: 'Cán bộ', kind: 'STAFF', verified: true,
    roles: [{ id: 'viewer', code: 'VIEWER', name: 'Chủ trì', isSystem: true, isActive: true, permissions: ['ADMIN_VIEW', 'PRODUCT_REVIEW'] }],
    staffPermissions: ['ADMIN_VIEW', 'PRODUCT_REVIEW'], organizationUnitId: null,
  },
};
const row = {
  key: 'month-1', label: 'Tháng 01/2026', drillDown: {}, registeredCount: 10,
  waitingCount: 3, scoringCount: 2, completedCount: 5, completedValidCount: 5,
  passedCount: 4, failedCount: 1, passRate: 80, averageScore: 70,
  starCounts: { 1: 0, 2: 1, 3: 3, 4: 1, 5: 0 }, distinctRegistrantCount: 8,
  unmappedLocalityCount: 0, missingDataCount: 0, invalidResultCount: 0,
};
const delta = { current: 1, previous: 0, deltaAbsolute: 1, deltaPercent: null, comparisonNote: 'NO_PRIOR_DATA' };
const report = {
  groupBy: 'month', rows: [row], totals: { ...row, label: 'Tổng cộng' },
  comparison: { registeredCount: delta, completedCount: delta, passedCount: delta, failedCount: delta, star5Count: delta },
  period: { label: 'Năm 2026', asOf: '2026-12-06T12:00:00Z', generatedAt: '2026-12-06T12:00:00Z', timezone: 'Asia/Ho_Chi_Minh', from: '2026-01-01', toExclusive: '2027-01-01', isPartialPeriod: true },
  dataQuality: { unmappedLocalityCount: 0, missingSubmittedAtCount: 0, missingCompletedAtCount: 0, missingStatusHistoryCount: 0, invalidResultCount: 0 },
};

async function main() {
  const browser = await chromium.launch({ headless: true, channel: process.env.UI_CHECK_BROWSER || 'msedge' });
  try {
    for (const width of [390, 1440]) {
      const context = await browser.newContext({ viewport: { width, height: 844 } });
      await context.addInitScript((data) => localStorage.setItem('ocop-session', JSON.stringify(data)), session);
      await context.route((url) => url.pathname.startsWith('/api/'), (route) => {
        const url = new URL(route.request().url());
        const data = { ...report, period: { ...report.period, label: `Năm ${url.searchParams.get('year') || '2026'}` } };
        return route.fulfill({ json: url.pathname.includes('/admin/reports/') ? { data } : { data: [], meta: { total: 0, page: 1, limit: 100, totalPages: 0 } } });
      });
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (error) => { pageErrors.push(error.message); console.error('Lỗi trình duyệt:', error.stack); });
      page.on('console', (message) => { if (message.type() === 'error') console.error('Console:', message.text()); });
      page.on('requestfailed', (request) => console.error('Request failed:', request.url(), request.failure()?.errorText));
      await page.goto(`${base}/admin/reports?year=2026`, { waitUntil: 'networkidle' });
      await page.getByText('Tổng đã đăng ký trong kỳ').waitFor({ timeout: 10000 }).catch(async (error) => {
        console.error('Trang báo cáo:', page.url(), (await page.locator('body').innerText()).slice(0, 1500));
        throw error;
      });
      if (width === 390) {
        const heading = await page.locator('.admin-page-heading > div:first-child').boundingBox();
        const actions = await page.locator('.admin-page-heading .admin-actions').boundingBox();
        assert.ok(actions.y - (heading.y + heading.height) < 32, 'Không có khoảng trống lớn dưới tiêu đề');
      }
      assert.equal(await page.getByText(/Tỷ lệ đạt = số hồ sơ đạt/).count(), 1);
      const region = page.getByRole('region', { name: 'Bảng báo cáo hồ sơ đăng ký theo kỳ' });
      const sizes = await region.evaluate((el) => ({ client: el.clientWidth, scroll: el.scrollWidth }));
      assert.ok(sizes.scroll > sizes.client, `Bảng phải cuộn ngang ở ${width}px`);
      const firstCell = region.locator('tbody tr:first-child td:first-child');
      const before = (await firstCell.boundingBox()).x;
      await region.focus();
      await page.keyboard.press('ArrowRight');
      await page.waitForTimeout(200);
      assert.ok(await region.evaluate((el) => el.scrollLeft) > 0, 'Phím mũi tên phải cuộn bảng');
      assert.ok(Math.abs((await firstCell.boundingBox()).x - before) < 2, 'Cột đầu phải giữ vị trí');
      await page.locator('#report-year').fill('2025');
      assert.equal(await page.getByText(/Bộ lọc đã thay đổi/).count(), 1);
      await page.getByRole('button', { name: 'Áp dụng' }).click();
      assert.equal(await page.getByText(/bộ lọc đã áp dụng/).count(), 1);
      await page.getByRole('heading', { name: /NĂM 2025/ }).waitFor();
      await page.emulateMedia({ media: 'print' });
      const registrationPdf = await page.pdf({ format: 'A4', landscape: true, ...(process.env.REPORT_REGISTRATION_PDF ? { path: process.env.REPORT_REGISTRATION_PDF } : {}) });
      const registrationPage = (await PDFDocument.load(registrationPdf)).getPages()[0].getSize();
      assert.ok(registrationPage.width > registrationPage.height, 'PDF hồ sơ đăng ký phải là A4 ngang');
      await page.emulateMedia({ media: 'screen' });
      await page.getByRole('tab', { name: 'Kết quả hoàn tất' }).click();
      await page.getByText('Tổng hoàn tất trong kỳ').waitFor();
      assert.equal(await page.getByText(/Tỷ lệ đạt = số hồ sơ đạt/).count(), 1);
      assert.equal(await page.getByText(/không thay thế Quyết định công nhận OCOP/).count(), 1);
      if (process.env.REPORT_SCREENSHOT_DIR) await page.screenshot({ path: `${process.env.REPORT_SCREENSHOT_DIR}/report-${width}.png`, fullPage: true });
      await page.emulateMedia({ media: 'print' });
      assert.equal(await page.locator('.report-scroll-hint:visible').count(), 0, 'Không in hướng dẫn cuộn');
      assert.equal(await page.locator('.report-generated-print:visible').count(), 1, 'Bản in phải có thời điểm tổng hợp');
      const printOverflow = await page.locator('.report-table-region [data-slot="table-container"]:visible').evaluate((el) => getComputedStyle(el).overflowX);
      assert.equal(printOverflow, 'visible', 'Bảng in không được cắt bởi vùng cuộn');
      const pdf = await page.pdf({ format: 'A4', landscape: true, ...(process.env.REPORT_PDF ? { path: process.env.REPORT_PDF } : {}) });
      assert.ok(pdf.length > 1000, 'Xuất được PDF báo cáo');
      const printedPage = (await PDFDocument.load(pdf)).getPages()[0].getSize();
      assert.ok(printedPage.width > printedPage.height, 'PDF báo cáo phải là A4 ngang');
      assert.deepEqual(pageErrors, []);
      await context.close();
      console.log(`PASS báo cáo ${width}px: cuộn bàn phím, cột cố định, bộ lọc, hai loại báo cáo`);
    }
  } finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
