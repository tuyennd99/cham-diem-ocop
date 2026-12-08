// Run with a web dev server and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage();
    await page.goto(
      `${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/test/retry-loading.fixture.html`,
    );
    await page.getByRole('button', { name: 'Thử lại' }).evaluate((button) => {
      button.click();
      button.click();
    });
    const pending = page.getByRole('button', { name: 'Đang tải' });
    await pending.waitFor();
    assert.equal(await pending.isDisabled(), true);
    assert.equal(await page.getByRole('alert').innerText(), 'Lỗi tải');
    await page.getByRole('button', { name: 'Thử lại' }).waitFor();
    assert.equal(await page.getByRole('alert').innerText(), 'Lỗi mới');
    assert.equal(await page.locator('output').innerText(), '1');
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await page.getByRole('button', { name: 'Đang tải' }).waitFor();
    assert.equal(await page.getByRole('alert').innerText(), 'Lỗi mới');
    await page.getByRole('button', { name: 'Thử lại' }).waitFor();
    assert.equal(await page.getByRole('alert').count(), 0);
    assert.equal(await page.locator('output').innerText(), '2');
    console.log('PASS retry loading, repeated clicks, failure, and success');
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
