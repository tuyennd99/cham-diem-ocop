// Run with the web dev server and Playwright available on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await context.addInitScript(() =>
      localStorage.setItem(
        'ocop-session',
        JSON.stringify({
          accessToken: 'fixture-owner-token',
          user: {
            id: 'owner-1',
            email: 'owner@ocop.test',
            fullName: 'Người dùng Kiểm Thử',
            phone: '0901234567',
            kind: 'REGISTRANT',
            roles: [],
            staffPermissions: [],
            verified: true,
            organizationUnitId: null,
            organizationUnit: null,
          },
        }),
      ),
    );
    await context.route('**/api/**', async (route) => {
      const url = new URL(route.request().url());
      if (url.pathname !== '/api/my/registration-units')
        return route.fulfill({
          json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
        });
      const page = Number(url.searchParams.get('page') || 1);
      if (page === 2) await new Promise((resolve) => setTimeout(resolve, 1000));
      const items = Array.from({ length: 10 }, (_, index) => ({
        id: `unit-${page}-${index}`,
        entityName: `HTX ${page}-${index}`,
        representativeName: 'Nguyễn Văn A',
        representativeTitle: 'Giám đốc',
        contactAddress: 'Địa chỉ',
        provinceName: 'Tỉnh Cao Bằng',
        localityName: 'Phường Mẫu',
        localityCode: '001',
        phone: '',
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      }));
      return route.fulfill({
        json: { data: items, meta: { page, limit: 10, total: 20, totalPages: 2 } },
      });
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => console.error('Lỗi trang:', error.message));
    await page.goto(`${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/my/settings`);
    const next = page.getByRole('button', { name: 'Trang sau' });
    await next.waitFor({ timeout: 10000 }).catch(async (error) => {
      console.error('Trang hiện tại:', page.url(), await page.locator('body').innerText());
      throw error;
    });
    await next.click();
    await next.locator('[data-slot="spinner"]').waitFor();
    assert.equal(await next.getAttribute('aria-busy'), 'true');
    assert.equal(
      await page
        .getByRole('button', { name: 'Trang trước' })
        .locator('[data-slot="spinner"]')
        .count(),
      0,
    );
    await page.getByText('HTX 2-0', { exact: true }).waitFor();
    assert.equal(
      await page.locator('[data-slot="pagination-button"] [data-slot="spinner"]').count(),
      0,
    );
    console.log('PASS /my/settings pagination button loading with delayed API');
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
