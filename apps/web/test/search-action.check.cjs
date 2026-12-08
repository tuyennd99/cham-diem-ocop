// Run with web dev server and Playwright on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    const page = await browser.newPage();
    const url = `${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/test/search-action.fixture.html`;
    await page.goto(url);
    const button = page.getByRole('button', { name: 'Áp dụng' });
    await button.focus();
    await page.keyboard.press('Enter');
    await button.locator('[data-slot="spinner"]').waitFor();
    assert.equal(await button.evaluate((element) => element === document.activeElement), true);
    assert.equal(await button.getAttribute('aria-disabled'), 'true');
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('output').innerText(), '1');
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    assert.equal(await button.getAttribute('aria-disabled'), null);
    await page.getByRole('button', { name: 'Tải nền' }).click();
    assert.equal(await button.locator('[data-slot="spinner"]').count(), 0);
    await page.waitForTimeout(750);
    await page.getByLabel('Chế độ').selectOption('fresh');
    await page.getByLabel('Từ khóa').fill('cache');
    await button.click();
    await page.waitForTimeout(100);
    assert.equal(await button.locator('[data-slot="spinner"]').count(), 0);
    await page.getByLabel('Chế độ').selectOption('cancel');
    await page.getByLabel('Từ khóa').fill('hủy');
    await button.click();
    await page.waitForTimeout(100);
    assert.equal(await button.getAttribute('aria-disabled'), null);
    await page.getByLabel('Chế độ').selectOption('stale');
    await page.getByLabel('Từ khóa').fill('cache cũ');
    await button.click();
    await button.locator('[data-slot="spinner"]').waitFor();
    await page.getByRole('button', { name: 'Đổi bộ lọc' }).click();
    await page.waitForFunction(() => !document.querySelector('[aria-busy="true"]'));
    await page.waitForTimeout(750);
    await page.getByLabel('Chế độ').selectOption('error');
    await page.getByLabel('Từ khóa').fill('lỗi');
    await button.click();
    await button.locator('[data-slot="spinner"]').waitFor();
    await page.getByRole('alert').waitFor();
    assert.equal(await button.getAttribute('aria-disabled'), null);
    console.log('PASS filter loading, focus, repeated submit, cache, background, cancel, filter change and error');
  } finally { await browser.close(); }
}
main().catch((error) => { console.error(error); process.exitCode = 1; });
