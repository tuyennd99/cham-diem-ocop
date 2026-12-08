// Run with the web dev server and Playwright available on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage();
    await page.goto(
      `${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/test/button-loading.fixture.html`,
    );
    await page.getByRole('button', { name: 'Bắt đầu' }).click();
    for (const name of ['Tải lại', 'Làm mới', 'Đang lưu…']) {
      const button = page.getByRole('button', { name });
      assert.equal(await button.getAttribute('aria-busy'), 'true', name);
      assert.equal(await button.isDisabled(), true, name);
      assert.equal(await button.locator('[data-slot="spinner"]').count(), 1, name);
    }
    assert.equal(
      await page.locator('[aria-label="Làm mới"] svg:not([data-slot="spinner"])').isVisible(),
      false,
    );
    await page.getByRole('button', { name: 'Lưu', exact: true }).waitFor();
    assert.equal(await page.getByRole('button', { name: 'Lưu', exact: true }).isDisabled(), false);
    console.log('PASS button loading, icon, accessibility and reset');
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
