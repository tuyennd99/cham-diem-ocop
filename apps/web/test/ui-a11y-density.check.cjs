// Run with web dev server running and Playwright available on NODE_PATH:
//   UI_CHECK_URL=http://127.0.0.1:5175 node apps/web/test/ui-a11y-density.check.cjs
// Verifies the 4 acceptance gates of #109 / #49:
//   1. Mobile touch target >= 44x44 CSS px on /my flows & dialogs at 390x844 (coarse pointer)
//   2. Keyboard :focus-visible ring >= 2px and WCAG contrast >= 3:1 on page & dialog controls
//   3. Role density: /admin compact (including portaled dialogs) at 1440x900; /my & /judge stable
//   4. Attachment open failure shows unified toast.error, 0 window.alert, page stays interactive

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.UI_CHECK_URL || 'http://127.0.0.1:5173';
const TIMESTAMP = '2026-11-24T09:00:00+07:00';

function resolveChromiumOptions() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return { headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH };
  }
  return { headless: true, channel: process.env.UI_CHECK_BROWSER || 'msedge' };
}

function makeSession(kind, overrides = {}) {
  if (kind === 'REGISTRANT') {
    return {
      accessToken: 'fixture-owner-token',
      user: {
        id: 'owner-1',
        email: 'owner@ocop.test',
        fullName: 'Chủ thể OCOP Kiểm Thử',
        phone: '0901234567',
        kind: 'REGISTRANT',
        roles: [],
        staffPermissions: [],
        verified: true,
        organizationUnitId: null,
        organizationUnit: null,
        ...overrides,
      },
    };
  }
  if (kind === 'JUDGE') {
    return {
      accessToken: 'fixture-judge-token',
      user: {
        id: 'judge-1',
        email: 'judge@ocop.test',
        fullName: 'Giám khảo Kiểm Thử',
        phone: '0901234568',
        kind: 'STAFF',
        roles: [
          {
            id: 'role-judge',
            code: 'JUDGE',
            name: 'Giám khảo',
            isSystem: true,
            isActive: true,
            permissions: ['PRODUCT_SCORE'],
          },
        ],
        staffPermissions: ['PRODUCT_SCORE'],
        verified: true,
        organizationUnitId: 'unit-1',
        organizationUnit: { id: 'unit-1', code: 'SNN', name: 'Sở Nông nghiệp' },
        ...overrides,
      },
    };
  }
  return {
    accessToken: 'fixture-admin-token',
    user: {
      id: 'admin-1',
      email: 'admin@ocop.test',
      fullName: 'Quản trị Kiểm Thử',
      phone: '0901234569',
      kind: 'STAFF',
      roles: [
        {
          id: 'role-admin',
          code: 'ADMIN',
          name: 'Quản trị',
          isSystem: true,
          isActive: true,
          permissions: [
            'ADMIN_VIEW',
            'PRODUCT_REVIEW',
            'JUDGE_ASSIGN',
            'RESULT_PUBLISH',
            'PRODUCT_WRITE_ON_BEHALF',
            'CATALOG_MANAGE',
            'USER_MANAGE',
          ],
        },
      ],
      staffPermissions: [
        'ADMIN_VIEW',
        'PRODUCT_REVIEW',
        'JUDGE_ASSIGN',
        'RESULT_PUBLISH',
        'PRODUCT_WRITE_ON_BEHALF',
        'CATALOG_MANAGE',
        'USER_MANAGE',
      ],
      verified: true,
      organizationUnitId: 'unit-1',
      organizationUnit: { id: 'unit-1', code: 'SNN', name: 'Sở Nông nghiệp' },
      ...overrides,
    },
  };
}

const FIXTURE_CATEGORY = {
  id: 'cat-1',
  name: 'Rau, củ, quả, hạt tươi',
  description: 'Danh mục kiểm thử',
  order: 1,
  isActive: true,
  referenceCount: 1,
  submittedReferenceCount: 1,
  managingAgencies: [{ id: 'ag-1', code: 'BNN', name: 'Bộ Nông nghiệp' }],
  criteriaSet: { id: 'cs-1', name: 'Bộ tiêu chí 1', maxScore: 100, criterionCount: 10, isActive: true },
};

const FIXTURE_PRODUCT = {
  id: 'prod-1',
  code: 'OCOP-2026-0001',
  codeNumber: 1,
  name: 'Mật ong hoa nhãn kiểm thử',
  description: 'Sản phẩm kiểm thử vùng chạm và toast lỗi tệp',
  status: 'DRAFT',
  publicationState: 'UNPUBLISHED',
  localityId: 'loc-1',
  locality: { id: 'loc-1', code: 'XP00001', name: 'Phường Ba Đình', provinceName: 'Thành phố Hà Nội' },
  categoryId: 'cat-1',
  category: FIXTURE_CATEGORY,
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
  submittedAt: null,
  approvedAt: null,
  completedAt: null,
  returnReason: null,
  finalScore: null,
  starRating: null,
  formData: {
    entityName: 'HTX Kiểm Thử 109',
    representativeName: 'Nguyễn Văn A',
    representativeTitle: 'Giám đốc',
    contactAddress: 'Số 1 Ba Đình, Hà Nội',
    provinceName: 'Thành phố Hà Nội',
    localityName: 'Phường Ba Đình',
    localityCode: 'XP00001',
    phone: '0901234567',
    email: 'owner@ocop.test',
    registrationType: 'FIRST',
    sampleQuantity: 2,
    assessmentYear: 2026,
    declarationAccepted: true,
  },
  attachments: [
    {
      id: 'att-pdf-fail',
      type: 'DOCUMENT',
      fileName: 'Giay-chung-nhan-ATTP-loi-404.pdf',
      mimeType: 'application/pdf',
      sizeBytes: 12345,
      createdAt: TIMESTAMP,
    },
  ],
};

const FIXTURE_UNIT = {
  id: 'reg-unit-1',
  entityName: 'HTX Kiểm Thử 109',
  representativeName: 'Nguyễn Văn A',
  representativeTitle: 'Giám đốc',
  contactAddress: 'Số 1 Ba Đình, Hà Nội',
  provinceName: 'Thành phố Hà Nội',
  localityName: 'Phường Ba Đình',
  localityCode: 'XP00001',
  phone: '0901234567',
  createdAt: TIMESTAMP,
  updatedAt: TIMESTAMP,
};

async function installApiFixtures(context) {
  await context.route((url) => url.pathname.startsWith('/api/'), async (route) => {
    const reqUrl = new URL(route.request().url());
    const path = reqUrl.pathname;

    if (path.includes('/attachments/att-pdf-fail')) {
      return route.fulfill({
        status: 404,
        contentType: 'application/json',
        body: JSON.stringify({ message: 'Không tìm thấy tệp minh chứng trên máy chủ.' }),
      });
    }
    if (path === '/api/categories') {
      return route.fulfill({ json: { data: [FIXTURE_CATEGORY] } });
    }
    if (path === '/api/localities') {
      return route.fulfill({
        json: {
          data: [FIXTURE_PRODUCT.locality],
          meta: { page: 1, limit: 100, total: 1, totalPages: 1 },
        },
      });
    }
    if (path === '/api/my/registration-units') {
      return route.fulfill({ json: { data: [FIXTURE_UNIT] } });
    }
    if (path === '/api/my/products') {
      return route.fulfill({
        json: {
          data: [FIXTURE_PRODUCT],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      });
    }
    if (path === `/api/my/products/${FIXTURE_PRODUCT.id}`) {
      return route.fulfill({ json: { data: FIXTURE_PRODUCT } });
    }
    if (path === '/api/admin/users') {
      return route.fulfill({
        json: {
          data: [
            {
              id: 'u-1',
              email: 'staff@ocop.test',
              fullName: 'Cán bộ Chủ trì',
              phone: '0900000001',
              kind: 'STAFF',
              verified: true,
              isActive: true,
              organizationUnitId: 'unit-1',
              organizationUnit: { id: 'unit-1', code: 'SNN', name: 'Sở Nông nghiệp' },
              roles: [
                {
                  id: 'role-viewer',
                  code: 'VIEWER',
                  name: 'Chủ trì',
                  isSystem: true,
                  isActive: true,
                  permissions: ['ADMIN_VIEW', 'PRODUCT_REVIEW'],
                },
              ],
              createdAt: TIMESTAMP,
            },
          ],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      });
    }
    if (path === '/api/admin/roles') {
      return route.fulfill({
        json: {
          data: [
            {
              id: 'role-admin',
              code: 'ADMIN',
              name: 'Quản trị',
              description: 'Toàn quyền',
              order: 1,
              isSystem: true,
              isActive: true,
              permissions: ['ADMIN_VIEW', 'USER_MANAGE'],
              userCount: 1,
              createdAt: TIMESTAMP,
              updatedAt: TIMESTAMP,
            },
            {
              id: 'role-viewer',
              code: 'VIEWER',
              name: 'Chủ trì',
              description: 'Duyệt hồ sơ',
              order: 2,
              isSystem: true,
              isActive: true,
              permissions: ['ADMIN_VIEW', 'PRODUCT_REVIEW'],
              userCount: 1,
              createdAt: TIMESTAMP,
              updatedAt: TIMESTAMP,
            },
          ],
          meta: { page: 1, limit: 20, total: 2, totalPages: 1 },
        },
      });
    }
    if (path === '/api/admin/organization-units') {
      return route.fulfill({
        json: {
          data: [
            {
              id: 'unit-1',
              code: 'SNN',
              name: 'Sở Nông nghiệp',
              description: 'Đơn vị chuyên môn',
              order: 1,
              isActive: true,
              managingAgencyId: 'ag-1',
              managingAgency: { id: 'ag-1', code: 'BNN', name: 'Bộ Nông nghiệp' },
              createdAt: TIMESTAMP,
              updatedAt: TIMESTAMP,
            },
          ],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      });
    }
    if (path === '/api/admin/managing-agencies') {
      return route.fulfill({
        json: { data: [{ id: 'ag-1', code: 'BNN', name: 'Bộ Nông nghiệp' }] },
      });
    }
    if (path === '/api/admin/categories') {
      return route.fulfill({
        json: {
          data: [FIXTURE_CATEGORY],
          meta: { page: 1, limit: 20, total: 1, totalPages: 1 },
        },
      });
    }
    if (path === '/api/judge/products') {
      return route.fulfill({
        json: {
          data: [],
          meta: { page: 1, limit: 20, total: 0, totalPages: 0 },
          counts: { total: 0, notStarted: 0, draft: 0, submitted: 0 },
        },
      });
    }
    return route.fulfill({
      json: { data: [], meta: { page: 1, limit: 20, total: 0, totalPages: 0 } },
    });
  });
}

// Compute WCAG contrast ratio in browser from computed CSS color strings
async function measureFocusRingAndContrast(page, selector) {
  return page.evaluate((sel) => {
    const el = document.querySelector(sel);
    if (!el) return { found: false };

    const parseColor = (cssColor) => {
      const canvas = document.createElement('canvas');
      canvas.width = 1;
      canvas.height = 1;
      const ctx = canvas.getContext('2d');
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, 1, 1);
      ctx.fillStyle = cssColor;
      ctx.fillRect(0, 0, 1, 1);
      const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
      return [r, g, b];
    };

    const luminance = ([r, g, b]) => {
      const toLin = (c) => {
        const s = c / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      };
      return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
    };

    const contrastRatio = (c1, c2) => {
      const l1 = luminance(c1);
      const l2 = luminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    const getEffectiveBg = (node) => {
      let cur = node.parentElement;
      while (cur) {
        const bg = getComputedStyle(cur).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') {
          return bg;
        }
        cur = cur.parentElement;
      }
      return getComputedStyle(document.body).backgroundColor || '#ffffff';
    };

    const target = el.closest('[data-slot="combobox-anchor"]') || el;
    const style = getComputedStyle(target);
    const outlineStyle = style.outlineStyle;
    const outlineWidth = parseFloat(style.outlineWidth) || 0;
    const outlineColor = style.outlineColor;

    // Also detect Tailwind ring box-shadow (e.g. "rgb(...) 0px 0px 0px 2px")
    let ringWidth = 0;
    let ringColor = '';
    const shadow = style.boxShadow || '';
    if (shadow && shadow !== 'none') {
      const parts = shadow.split(/,(?![^(]*\))/);
      for (const part of parts) {
        const spreadMatch = part.match(/0px\s+0px\s+0px\s+(\d+(?:\.\d+)?)px/);
        if (spreadMatch) {
          const spread = parseFloat(spreadMatch[1]);
          const colorMatch = part.match(/(rgba?\([^)]+\)|oklch\([^)]+\))/);
          const colorVal = colorMatch ? colorMatch[1] : '';
          if (spread >= ringWidth && colorVal && !colorVal.includes('rgba(0, 0, 0, 0)')) {
            ringWidth = spread;
            ringColor = colorVal;
          }
        }
      }
    }

    const activeWidth = outlineStyle !== 'none' && outlineWidth > 0 ? outlineWidth : ringWidth;
    const activeColor = outlineStyle !== 'none' && outlineWidth > 0 ? outlineColor : ringColor;
    const bgColor = getEffectiveBg(target);
    const ratio = activeColor ? contrastRatio(parseColor(activeColor), parseColor(bgColor)) : 0;

    return {
      found: true,
      tag: target.tagName,
      outlineStyle,
      outlineWidth,
      ringWidth,
      activeWidth,
      activeColor,
      bgColor,
      contrastRatio: Number(ratio.toFixed(2)),
    };
  }, selector);
}

async function auditMobileTouchTargets(page, label) {
  const failures = await page.evaluate(() => {
    const selectors = [
      'button:not([data-slot="checkbox"])',
      'a.button',
      'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"])',
      'select',
      'textarea',
      '[role="combobox"]',
      '[data-slot="combobox-anchor"]',
      '[data-slot="dialog-close"]',
      '[data-slot="combobox-trigger"]',
      '[data-slot="combobox-badge-item-delete"]',
      '[data-slot="tabs-trigger"]',
      '.attachment-link-btn',
    ];
    const seen = new Set();
    const violations = [];
    for (const el of document.querySelectorAll(selectors.join(','))) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.closest('[hidden], [aria-hidden="true"]')) continue;
      if (el.matches('input[data-slot="combobox-input"]')) continue; // measured via combobox-anchor
      const style = getComputedStyle(el);
      if (style.display === 'none' || style.visibility === 'hidden' || style.opacity === '0') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      // Ignore invisible offscreen skip-link unless focused
      if (el.classList.contains('skip-link')) continue;
      // Ignore collapsed hidden desktop sidebar controls on mobile
      if (el.closest('.application-sidebar')) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        violations.push({
          tag: el.tagName,
          id: el.id || '',
          slot: el.getAttribute('data-slot') || '',
          className: typeof el.className === 'string' ? el.className.slice(0, 80) : '',
          text: (el.innerText || el.getAttribute('aria-label') || '').trim().slice(0, 40),
          width: Number(rect.width.toFixed(1)),
          height: Number(rect.height.toFixed(1)),
        });
      }
    }
    return violations;
  });

  if (failures.length > 0) {
    console.error(`Touch target violations on ${label}:`, JSON.stringify(failures, null, 2));
  }
  assert.equal(
    failures.length,
    0,
    `${label}: expected all interactive controls >= 44x44 CSS px, found ${failures.length} violations`,
  );
  console.log(`PASS touch targets >= 44x44 on ${label}`);
}

async function main() {
  const browser = await chromium.launch(resolveChromiumOptions());
  try {
    // -------------------------------------------------------------------------
    // CHECK 1 + 4: Mobile /my flows (390x844 touch) + Attachment toast error
    // -------------------------------------------------------------------------
    const mobileCtx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      hasTouch: true,
      isMobile: true,
    });
    await mobileCtx.addInitScript((session) => {
      localStorage.setItem('ocop-session', JSON.stringify(session));
      window.__alertCalls = [];
      window.alert = (msg) => window.__alertCalls.push(String(msg));
    }, makeSession('REGISTRANT'));
    await installApiFixtures(mobileCtx);
    const mobilePage = await mobileCtx.newPage();

    // 1a. /my/products
    await mobilePage.goto(`${BASE}/my/products`, { waitUntil: 'networkidle' });
    assert.equal(
      await mobilePage.evaluate(() => document.documentElement.dataset.density),
      'comfortable',
      '/my/products must set data-density="comfortable"',
    );
    await auditMobileTouchTargets(mobilePage, '/my/products (390x844)');
    const searchBox = mobilePage.locator('#my-product-q');
    const searchRect = await searchBox.boundingBox();
    assert.ok(searchRect, 'Ô tìm kiếm phải hiển thị');
    await mobilePage.touchscreen.tap(searchRect.x + searchRect.width / 2, searchRect.y + 2);
    assert.equal(await searchBox.evaluate((element) => document.activeElement === element), true);

    // 1b. /my/products/prod-1/edit (split ProductDraftEditor + saved attachment link)
    await mobilePage.goto(`${BASE}/my/products/${FIXTURE_PRODUCT.id}/edit`, {
      waitUntil: 'networkidle',
    });
    await mobilePage.locator('#draft-section-unit').waitFor();
    await auditMobileTouchTargets(mobilePage, '/my/products/:id/edit (390x844)');

    // Check 4: Click failing attachment link -> toast.error shown, 0 window.alert, page interactive
    await mobilePage.locator('.attachment-link-btn').first().click();
    await mobilePage.locator('[data-sonner-toast][data-type="error"]').first().waitFor({ timeout: 5000 });
    const alertCalls = await mobilePage.evaluate(() => window.__alertCalls.length);
    assert.equal(alertCalls, 0, 'window.alert must never be called on attachment error');
    const toastText = await mobilePage.locator('[data-sonner-toast][data-type="error"]').first().innerText();
    assert.ok(toastText.length > 0, 'error toast must contain message');
    // Confirm page still interactive after toast
    await mobilePage.locator('#product-draft-4').fill('Mật ong cập nhật sau toast');
    assert.equal(await mobilePage.locator('#product-draft-4').inputValue(), 'Mật ong cập nhật sau toast');
    console.log(`PASS attachment error toast (${toastText.trim()}), 0 window.alert, page interactive`);

    // 1c. /my/products/prod-1 detail
    await mobilePage.goto(`${BASE}/my/products/${FIXTURE_PRODUCT.id}`, {
      waitUntil: 'networkidle',
    });
    await mobilePage.locator('h1').waitFor();
    await auditMobileTouchTargets(mobilePage, '/my/products/:id (390x844)');

    // 1d. /my/settings + open RegistrationUnit dialog (portal)
    await mobilePage.goto(`${BASE}/my/settings`, { waitUntil: 'networkidle' });
    await auditMobileTouchTargets(mobilePage, '/my/settings (390x844)');
    await mobilePage.getByRole('button', { name: /Thêm đơn vị/i }).click();
    await mobilePage.locator('[data-slot="dialog-content"]').waitFor();
    await auditMobileTouchTargets(mobilePage, '/my/settings dialog (390x844)');
    await mobilePage.locator('[data-slot="dialog-close"]').click();
    await mobilePage.locator('[data-slot="dialog-content"]').waitFor({ state: 'hidden' });

    // 1e. /my mobile navigation menu opens cleanly
    await mobilePage.locator('.admin-mobile-menu-trigger').click();
    await mobilePage.locator('.admin-mobile-nav-dialog').waitFor();
    await auditMobileTouchTargets(mobilePage, '/my mobile nav dialog (390x844)');
    await mobileCtx.close();

    // -------------------------------------------------------------------------
    // CHECK 2 + 3: Desktop /admin compact (1440x900) + Portaled dialogs + Focus
    // -------------------------------------------------------------------------
    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await adminCtx.addInitScript(
      (session) => localStorage.setItem('ocop-session', JSON.stringify(session)),
      makeSession('ADMIN'),
    );
    await installApiFixtures(adminCtx);
    const adminPage = await adminCtx.newPage();

    await adminPage.goto(`${BASE}/admin/users`, { waitUntil: 'networkidle' });
    const adminDensity = await adminPage.evaluate(() => ({
      rootDensity: document.documentElement.dataset.density,
      controlHeight: getComputedStyle(document.documentElement)
        .getPropertyValue('--admin-control-height')
        .trim(),
    }));
    assert.equal(adminDensity.rootDensity, 'compact', '/admin must set data-density="compact"');
    assert.equal(adminDensity.controlHeight, '2.25rem', '/admin desktop control height must be 2.25rem');

    // Keyboard Tab focus check on page combobox & input
    await adminPage.locator('#admin-users-q').focus();
    await adminPage.keyboard.press('Tab');
    await adminPage.keyboard.press('Shift+Tab');
    const inputFocus = await measureFocusRingAndContrast(adminPage, '#admin-users-q');
    assert.ok(inputFocus.activeWidth >= 2, `Expected >=2px focus ring on page input, got ${JSON.stringify(inputFocus)}`);
    assert.ok(inputFocus.contrastRatio >= 3, `Expected >=3:1 contrast on page input, got ${JSON.stringify(inputFocus)}`);
    await adminPage.keyboard.press('Tab');
    const pageComboFocus = await measureFocusRingAndContrast(adminPage, ':focus');
    assert.ok(pageComboFocus.activeWidth >= 2, `Expected >=2px focus ring on page combobox, got ${JSON.stringify(pageComboFocus)}`);
    assert.ok(pageComboFocus.contrastRatio >= 3, `Expected >=3:1 contrast on page combobox, got ${JSON.stringify(pageComboFocus)}`);
    console.log('PASS page focus-visible:', { inputFocus, pageComboFocus });

    // Open portaled UserEditorDialog (from #108) and verify compact density + focus ring
    await adminPage.getByRole('button', { name: /Tạo tài khoản/i }).click();
    await adminPage.locator('[data-slot="dialog-content"]').waitFor();
    const portalDensity = await adminPage.evaluate(() => {
      const dialog = document.querySelector('[data-slot="dialog-content"]');
      const btn = dialog.querySelector('button[type="submit"]');
      return {
        dialogControlHeight: getComputedStyle(dialog).getPropertyValue('--admin-control-height').trim(),
        submitBtnHeight: Math.round(btn.getBoundingClientRect().height),
      };
    });
    assert.equal(portalDensity.dialogControlHeight, '2.25rem', 'Portaled /admin dialog must inherit 2.25rem controls');
    assert.ok(
      portalDensity.submitBtnHeight === 36,
      `Portaled /admin dialog button must be 36px, got ${portalDensity.submitBtnHeight}px`,
    );

    // Tab from password field until #user-editor-15 (organizationUnitId combobox) receives focus
    await adminPage.locator('#user-editor-14').focus();
    for (let i = 0; i < 6; i++) {
      const activeId = await adminPage.evaluate(() => document.activeElement?.id || '');
      if (activeId === 'user-editor-15') break;
      await adminPage.keyboard.press('Tab');
    }
    assert.equal(
      await adminPage.evaluate(() => document.activeElement?.id),
      'user-editor-15',
      'Tab navigation should reach #user-editor-15 combobox in dialog',
    );
    const dialogComboFocus = await measureFocusRingAndContrast(adminPage, '#user-editor-15');
    assert.ok(
      dialogComboFocus.activeWidth >= 2,
      `Expected >=2px focus ring on dialog combobox, got ${JSON.stringify(dialogComboFocus)}`,
    );
    assert.ok(
      dialogComboFocus.contrastRatio >= 3,
      `Expected >=3:1 contrast on dialog combobox, got ${JSON.stringify(dialogComboFocus)}`,
    );
    console.log('PASS portaled /admin compact density & dialog combobox focus:', portalDensity, dialogComboFocus);
    await adminCtx.close();

    // -------------------------------------------------------------------------
    // CHECK 3b: /judge navigation stability & no forced compact density
    // -------------------------------------------------------------------------
    const judgeCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await judgeCtx.addInitScript(
      (session) => localStorage.setItem('ocop-session', JSON.stringify(session)),
      makeSession('JUDGE'),
    );
    await installApiFixtures(judgeCtx);
    const judgePage = await judgeCtx.newPage();

    await judgePage.goto(`${BASE}/judge`, { waitUntil: 'networkidle' });
    const judgeDensity = await judgePage.evaluate(() => document.documentElement.dataset.density ?? null);
    assert.notEqual(judgeDensity, 'compact', '/judge must not force compact density');
    const navVisible = await judgePage.locator('.application-sidebar nav a').first().isVisible();
    assert.equal(navVisible, true, '/judge navigation must be visible');
    console.log('PASS /judge navigation & density:', { judgeDensity, navVisible });
    await judgeCtx.close();

    console.log('ALL #109 UI A11Y & DENSITY CHECKS PASSED');
  } finally {
    await browser.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
