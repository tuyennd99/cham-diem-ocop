// Run with the web dev server and Playwright available on NODE_PATH.
// This checks the component with fixture data, not backend integration.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const base = process.env.UI_CHECK_URL || 'http://127.0.0.1:5173';

async function main() {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.PLAYWRIGHT_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH }
      : { channel: 'msedge' }),
  });
  try {
    for (const width of [1440, 2560, 375]) {
      const context = await browser.newContext({
        viewport: { width, height: width === 375 ? 500 : 900 },
        hasTouch: width === 375,
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => console.error('Page error:', error.message));
      await page.goto(`${base}/test/product-category-picker.fixture.html`, {
        waitUntil: 'networkidle',
      });
      const trigger = page.locator('#product-draft-5');
      await trigger.waitFor({ timeout: 10000 }).catch(async (error) => {
        console.error('Current page:', page.url(), await page.locator('body').innerText());
        throw error;
      });
      for (const selector of [
        '#height-input',
        '#height-select',
        '[data-slot="combobox-anchor"]',
        '#height-date',
        '#product-draft-5',
      ]) {
        const dimensions = await page.locator(selector).evaluate((element) => {
          const style = getComputedStyle(element);
          return {
            height: element.getBoundingClientRect().height,
            transparentBorder:
              style.borderTopColor === 'rgba(0, 0, 0, 0)'
                ? parseFloat(style.borderTopWidth) + parseFloat(style.borderBottomWidth)
                : 0,
          };
        });
        const targetHeight = width === 375 ? 44 : 36;
        assert.equal(dimensions.height, targetHeight, `${selector} hit area at ${width}px`);
        assert.equal(
          dimensions.height - dimensions.transparentBorder,
          36,
          `${selector} painted height at ${width}px`,
        );
      }
      if (width === 375) {
        const bounds = await page.locator('#height-input').boundingBox();
        await page.touchscreen.tap(bounds.x + bounds.width / 2, bounds.y + 2);
        assert.equal(
          await page.locator('#height-input').evaluate((el) => el === document.activeElement),
          true,
        );
      }
      await trigger.click();
      const food = page.getByRole('button', { name: 'Thực phẩm' });
      await food.waitFor();
      if (width === 375) await food.click();
      else await food.hover();
      assert.equal(await trigger.innerText(), 'Chọn loại sản phẩm');
      const popup = page.locator('[data-slot="popover-content"]');
      const popupSize = await popup.evaluate((element) => ({
        height: element.getBoundingClientRect().height,
        scrollHeight: element.scrollHeight,
        clientHeight: element.clientHeight,
      }));
      assert.ok(popupSize.height <= 400, `picker must not exceed 400px at ${width}px`);
      assert.ok(popupSize.scrollHeight > popupSize.clientHeight, 'long list must scroll');
      await page.getByRole('button', { name: 'Thực phẩm 15', exact: true }).click();
      assert.match(await trigger.innerText(), /Thực phẩm 15/);
      await trigger.click();
      await page.getByRole('button', { name: 'Cà phê' }).click();
      assert.match(await trigger.innerText(), /Cà phê/);
      await trigger.click();
      assert.equal(
        await page
          .locator('[data-category-item]')
          .getByText('Cà phê')
          .locator('..')
          .getAttribute('aria-pressed'),
        'true',
      );
      const search = page.getByRole('textbox', { name: 'Tìm nhóm hoặc loại sản phẩm' });
      await search.fill('ca phe');
      await page.getByRole('button', { name: 'Thực phẩm' }).waitFor();
      await search.fill('thu cong');
      await search.press('ArrowDown');
      await page.waitForFunction(() => document.activeElement?.hasAttribute('data-category-group'));
      await page.keyboard.press('ArrowRight');
      await page.waitForFunction(() => document.activeElement?.hasAttribute('data-category-item'));
      assert.equal(await page.getByRole('button', { name: /Đã ngừng/ }).isDisabled(), true);
      assert.equal(
        await page
          .getByRole('button', { name: 'Đồ gỗ' })
          .evaluate((element) => document.activeElement === element),
        true,
      );
      await page.keyboard.press('ArrowDown');
      await page.keyboard.press('Enter');
      assert.match(await trigger.innerText(), /Đồ gốm/);
      await trigger.click();
      await search.fill('không tồn tại');
      await page.getByText('Không tìm thấy loại sản phẩm phù hợp.').waitFor();
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.activeElement?.id === 'product-draft-5');
      const bounds = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
      assert.equal(bounds, true, `viewport ${width} must not overflow`);
      console.log(`PASS picker interactions at ${width}px`);
      await context.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
