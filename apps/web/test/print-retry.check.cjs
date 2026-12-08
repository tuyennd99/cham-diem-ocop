// Run with the web dev server and Playwright available on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage();
    let calls = 0;
    await page.route('**/api/admin/criteria-sets/fixture/print-data', async (route) => {
      calls++;
      if (calls > 1) await new Promise((resolve) => setTimeout(resolve, 500));
      await route.fulfill({
        status: calls < 3 ? 503 : 200,
        contentType: 'application/json',
        body: JSON.stringify(calls < 3 ? { message: 'Lỗi kiểm tra' } : { data: null }),
      });
    });
    await page.goto(
      `${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/test/print-retry.fixture.html`,
    );
    const button = page.getByRole('button', { name: 'Thử lại' });
    await button.waitFor();
    await button.click();
    assert.equal(await button.isDisabled(), true);
    assert.equal(await button.getAttribute('aria-busy'), 'true');
    assert.equal(await button.locator('[data-slot="spinner"]').count(), 1);
    await button.waitFor({ state: 'visible' });
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    assert.equal(await button.isEnabled(), true);
    await button.click();
    await button.waitFor({ state: 'hidden' });
    assert.equal(calls, 3);
    console.log('PASS print retry: loading, failure and success');
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
