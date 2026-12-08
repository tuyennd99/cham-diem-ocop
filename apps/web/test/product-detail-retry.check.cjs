// Run with the web dev server and Playwright available on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const base = process.env.UI_CHECK_URL || 'http://127.0.0.1:5173';
const publicProduct = {
  id: 'fixture',
  name: 'Sản phẩm kiểm thử',
  status: 'APPROVED',
  code: 'FIX',
  codeNumber: 'FIX',
  category: { id: 'cat', name: 'Thực phẩm' },
  attachments: [],
  description: null,
  createdAt: '2026-12-01T00:00:00Z',
  finalScore: null,
  starRating: null,
};
const evaluation = {
  product: { ...publicProduct, formData: {} },
  criteria: [
    {
      id: 'criterion',
      code: 'A1',
      name: 'Tiêu chí',
      maxScore: 1,
      subCriteria: [
        {
          id: 'sub',
          code: 'A1.1',
          content: 'Nội dung',
          options: [{ id: 'option', label: 'Có', points: 1 }],
        },
      ],
    },
  ],
  evaluation: { status: 'DRAFT', scores: [], versionToken: 'server' },
};

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    for (const mode of ['public', 'judge']) {
      const page = await browser.newPage();
      let calls = 0;
      const api =
        mode === 'public' ? '**/api/products/fixture' : '**/api/judge/products/fixture/evaluation';
      await page.route(api, async (route) => {
        calls++;
        if (calls > 1) await new Promise((resolve) => setTimeout(resolve, 500));
        await route.fulfill({
          status: calls < 3 ? 503 : 200,
          contentType: 'application/json',
          body: JSON.stringify(
            calls < 3
              ? { message: 'Lỗi kiểm tra' }
              : { data: mode === 'public' ? publicProduct : evaluation },
          ),
        });
      });
      await page.goto(`${base}/test/product-detail-retry.fixture.html?mode=${mode}`);
      const retry = page.getByRole('button', { name: 'Thử lại' });
      await retry.click();
      const pending = page.getByRole('button', {
        name: mode === 'public' ? 'Đang thử lại…' : 'Đang tải…',
      });
      await pending.waitFor();
      assert.equal(await pending.getAttribute('aria-busy'), 'true');
      assert.equal(await pending.isDisabled(), true);
      assert.equal(await pending.locator('[data-slot="spinner"]').count(), 1);
      await retry.waitFor();
      await retry.click();
      await page.getByRole('heading', { name: 'Sản phẩm kiểm thử' }).waitFor();
      assert.equal(calls, 3);
      console.log(`PASS ${mode}: retry loading, failure and success`);
      await page.close();
    }

    const page = await browser.newPage();
    await page.addInitScript(() =>
      sessionStorage.setItem(
        'ocop:judge-draft:anon:fixture',
        JSON.stringify({ baseVersionToken: 'old', selected: { sub: 'option' }, notes: {} }),
      ),
    );
    let calls = 0;
    await page.route('**/api/judge/products/fixture/evaluation', async (route) => {
      calls++;
      if (calls > 1) await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.fulfill({
        status: calls === 2 ? 503 : 200,
        contentType: 'application/json',
        body: JSON.stringify(calls === 2 ? { message: 'Lỗi kiểm tra' } : { data: evaluation }),
      });
    });
    await page.goto(`${base}/test/product-detail-retry.fixture.html?mode=judge`);
    const reload = page.getByRole('button', { name: 'Tải lại dữ liệu mới nhất' });
    assert.equal(
      await page.getByRole('radio', { name: 'Có' }).getAttribute('aria-checked'),
      'true',
    );
    await reload.click();
    assert.equal(await reload.getAttribute('aria-busy'), 'true');
    assert.equal(await reload.isDisabled(), true);
    assert.equal(
      await page.locator('fieldset.score-card').evaluate((field) => field.disabled),
      true,
    );
    assert.ok(await page.evaluate(() => sessionStorage.getItem('ocop:judge-draft:anon:fixture')));
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    assert.equal(await reload.isEnabled(), true);
    assert.equal(
      await page
        .getByText(
          'Không thể tải lại dữ liệu mới nhất. Bản nháp vẫn được giữ lại. Vui lòng thử lại.',
        )
        .isVisible(),
      true,
    );
    assert.ok(await page.evaluate(() => sessionStorage.getItem('ocop:judge-draft:anon:fixture')));
    await reload.click();
    await reload.waitFor({ state: 'hidden' });
    await page.waitForFunction(() => !sessionStorage.getItem('ocop:judge-draft:anon:fixture'));
    await page.waitForFunction(
      () => document.querySelector('[role="radio"]')?.getAttribute('aria-checked') === 'false',
    );
    assert.equal(calls, 3);
    console.log('PASS judge conflict: loading, retained draft on failure, cleared on success');
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
