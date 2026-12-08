// Run with the web dev server and Playwright available on NODE_PATH.
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

async function main() {
  const browser = await chromium.launch({ headless: true, channel: 'msedge' });
  try {
    for (const width of [375, 1440]) {
      const page = await browser.newPage({ viewport: { width, height: 900 } });
      await page.goto(
        `${process.env.UI_CHECK_URL || 'http://127.0.0.1:5173'}/test/form-spacing.fixture.html`,
      );
      await page.locator('#name').waitFor();
      for (const [control, next, expected] of [
        ['name', 'status', 12],
        ['entity', 'after-entity', 16],
      ]) {
        const gap = await page.evaluate(
          ([first, second]) =>
            document.getElementById(second).getBoundingClientRect().top -
            document.getElementById(first).getBoundingClientRect().bottom,
          [control, next],
        );
        assert.equal(gap, expected, `${control} spacing at ${width}px`);
      }
      const errorGap = await page.evaluate(
        () =>
          document.getElementById('after-reason').getBoundingClientRect().top -
          document.getElementById('reason-error').getBoundingClientRect().bottom,
      );
      assert.equal(errorGap, 12, `error spacing at ${width}px`);
      if (width > 640) {
        const tops = await page.evaluate(() =>
          ['left', 'right'].map((id) => document.getElementById(id).getBoundingClientRect().top),
        );
        assert.equal(tops[0], tops[1], 'two-column controls remain aligned with one error');
      }
      console.log(`PASS form spacing and errors at ${width}px`);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
