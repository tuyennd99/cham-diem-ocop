// Run with web dev server and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    for (const width of [375, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      const url = `${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/test/pagination-loading.fixture.html`;
      await page.goto(url);
      const next = page.getByRole('button', { name: 'Trang sau' });
      await next.click();
      await next.locator('[data-slot="spinner"]').waitFor();
      assert.equal(await next.isDisabled(), true);
      assert.equal(await next.getAttribute('aria-busy'), 'true');
      await page.waitForFunction(
        () => !document.querySelector('[aria-label="Trang sau"] [data-slot="spinner"]'),
      );
      assert.equal(await next.isEnabled(), true);
      assert.equal(await page.getByTestId('calls').innerText(), '1');

      await page.getByRole('button', { name: 'Tải nền' }).click();
      assert.equal(
        await page.locator('[data-slot="pagination-button"] [data-slot="spinner"]').count(),
        0,
      );
      await page.waitForFunction(() => !document.querySelector('table[aria-busy="true"]'));

      await page.getByLabel('Chế độ').selectOption('stale');
      await next.click();
      await next.locator('[data-slot="spinner"]').waitFor();
      await page.waitForFunction(
        () => !document.querySelector('[aria-label="Trang sau"] [data-slot="spinner"]'),
      );

      await page.getByLabel('Chế độ').selectOption('fresh');
      await next.click();
      await page.waitForTimeout(100);
      assert.equal(
        await page.locator('[data-slot="pagination-button"] [data-slot="spinner"]').count(),
        0,
      );

      await page.getByLabel('Chế độ').selectOption('cancel');
      const previous = page.getByRole('button', { name: 'Trang trước' });
      await previous.click();
      await page.waitForTimeout(100);
      assert.equal(await previous.isEnabled(), true);
      await page.getByRole('button', { name: 'Tải nền' }).click();
      assert.equal(
        await page.locator('[data-slot="pagination-button"] [data-slot="spinner"]').count(),
        0,
      );
      await page.waitForFunction(() => !document.querySelector('table[aria-busy="true"]'));

      await page.getByLabel('Chế độ').selectOption('error');
      await previous.click();
      await previous.locator('[data-slot="spinner"]').waitFor();
      await page.getByRole('alert').waitFor();
      assert.equal(await previous.isEnabled(), true);

      await page.goto(url);
      const keyboardNext = page.getByRole('button', { name: 'Trang sau' });
      await keyboardNext.focus();
      await page.keyboard.press('Enter');
      await keyboardNext.locator('[data-slot="spinner"]').waitFor();
      assert.equal(
        await keyboardNext.evaluate((element) => element === document.activeElement),
        true,
      );
      await page.getByRole('button', { name: 'Đổi bộ lọc' }).click();
      assert.equal(
        await page.locator('[data-slot="pagination-button"] [data-slot="spinner"]').count(),
        0,
      );

      await page.goto(url);
      await page.getByRole('button', { name: 'Chuyển client' }).click();
      await page.getByRole('button', { name: 'Trang sau' }).click();
      assert.equal(
        await page.locator('[data-slot="pagination-button"] [data-slot="spinner"]').count(),
        0,
      );
      await page.close();
      console.log(`PASS pagination loading, cache, background, error, cancel at ${width}px`);
    }
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
