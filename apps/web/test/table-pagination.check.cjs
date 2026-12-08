// Run with web dev server running and Playwright available:
//   UI_CHECK_URL=http://127.0.0.1:5173 node apps/web/test/table-pagination.check.cjs
// Verifies #136 DataTable pagination UI, pageSize bug fix, fetching state, a11y,
// /admin/product-groups, /admin/localities default limit=10, and /my/settings server pagination.

const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const BASE = process.env.UI_CHECK_URL || 'http://127.0.0.1:5173';
const TIMESTAMP = '2026-12-06T09:00:00+07:00';

function resolveChromiumOptions() {
  if (process.env.PLAYWRIGHT_EXECUTABLE_PATH) {
    return { headless: true, executablePath: process.env.PLAYWRIGHT_EXECUTABLE_PATH };
  }
  return { headless: true, channel: process.env.UI_CHECK_BROWSER || 'msedge' };
}

function makeSession(kind) {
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
    },
  };
}

function makeCategories(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `cat-${idx + 1}`,
    name: `Danh mục sản phẩm số ${idx + 1}`,
    description: `Mô tả danh mục ${idx + 1}`,
    order: idx + 1,
    isActive: true,
    referenceCount: idx % 5,
    submittedReferenceCount: idx % 3,
    managingAgencies: [{ id: 'ag-1', code: 'BNN', name: 'Bộ Nông nghiệp' }],
    criteriaSet: {
      id: `cs-${idx + 1}`,
      name: `Bộ tiêu chí ${idx + 1}`,
      maxScore: 100,
      criterionCount: 10,
      isActive: true,
    },
  }));
}

function makeProducts(count) {
  const category = makeCategories(1)[0];
  return Array.from({ length: count }, (_, idx) => ({
    id: `prod-${idx + 1}`,
    code: `OCOP-2026-${String(idx + 1).padStart(4, '0')}`,
    codeNumber: idx + 1,
    name: `Sản phẩm OCOP mẫu #${idx + 1}`,
    description: 'Sản phẩm kiểm thử phân trang',
    status: 'SUBMITTED',
    publicationState: 'UNPUBLISHED',
    localityId: 'loc-1',
    locality: {
      id: 'loc-1',
      code: 'XP00001',
      name: 'Phường Ba Đình',
      provinceName: 'Thành phố Hà Nội',
    },
    categoryId: category.id,
    category,
    registrant: {
      id: 'owner-1',
      fullName: 'Chủ thể OCOP',
      email: 'owner@ocop.test',
    },
    formData: {
      entityName: `HTX Sản phẩm #${idx + 1}`,
      provinceName: 'Thành phố Hà Nội',
      localityName: 'Phường Ba Đình',
      registrationType: 'FIRST',
      assessmentYear: 2026,
    },
    attachments: [],
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
    submittedAt: TIMESTAMP,
    approvedAt: null,
    completedAt: null,
    returnReason: null,
  }));
}

function makeLocalities(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `loc-${idx + 1}`,
    code: `XP${String(idx + 1).padStart(5, '0')}`,
    eventName: `Đợt đánh giá OCOP #${idx + 1}`,
    name: `Phường Mẫu ${idx + 1}`,
    provinceName: 'Thành phố Hà Nội',
    effectiveFrom: TIMESTAMP,
    effectiveTo: '2027-01-01T00:00:00+07:00',
    registrationFrom: TIMESTAMP,
    registrationTo: '2026-12-31T00:00:00+07:00',
    isActive: true,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  }));
}

function makeRegistrationUnits(count) {
  return Array.from({ length: count }, (_, idx) => ({
    id: `ru-${idx + 1}`,
    entityName: `HTX Đơn vị Đăng ký #${idx + 1}`,
    representativeName: `Nguyễn Văn ${idx + 1}`,
    representativeTitle: 'Giám đốc',
    contactAddress: `Số ${idx + 1}, xã Tân Cương`,
    provinceName: 'Tỉnh Thái Nguyên',
    localityName: 'Xã Tân Cương',
    localityCode: `XP190${String(idx + 1).padStart(2, '0')}`,
    phone: `09123456${String(idx + 1).padStart(2, '0')}`,
    createdAt: TIMESTAMP,
    updatedAt: TIMESTAMP,
  }));
}

function paginateSlice(allItems, url, defaultLimit) {
  const page = Math.max(1, Number(url.searchParams.get('page') || 1));
  const limit = Math.max(1, Number(url.searchParams.get('limit') || defaultLimit));
  const start = (page - 1) * limit;
  const data = allItems.slice(start, start + limit);
  return {
    data,
    meta: {
      page,
      limit,
      total: allItems.length,
      totalPages: Math.ceil(allItems.length / limit),
    },
  };
}

async function main() {
  const browser = await chromium.launch(resolveChromiumOptions());
  try {
    const categories = makeCategories(26);
    const products = makeProducts(120);
    const localities = makeLocalities(4);
    let registrationUnits = makeRegistrationUnits(41);

    const recordedRequests = [];
    let delayAdminProductsPage6 = false;

    const adminCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await adminCtx.addInitScript((session) => {
      localStorage.setItem('ocop-session', JSON.stringify(session));
    }, makeSession('ADMIN'));

    await adminCtx.route((url) => url.pathname.startsWith('/api/'), async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname;
      recordedRequests.push({
        path,
        page: reqUrl.searchParams.get('page'),
        limit: reqUrl.searchParams.get('limit'),
      });

      if (path === '/api/admin/managing-agencies') {
        return route.fulfill({ json: { data: [{ id: 'ag-1', code: 'BNN', name: 'Bộ Nông nghiệp' }] } });
      }
      if (path === '/api/admin/categories') {
        return route.fulfill({ json: paginateSlice(categories, reqUrl, 100) });
      }
      if (path === '/api/admin/products') {
        if (delayAdminProductsPage6 && reqUrl.searchParams.get('page') === '5') {
          await new Promise((resolve) => setTimeout(resolve, 400));
        }
        return route.fulfill({ json: paginateSlice(products, reqUrl, 20) });
      }
      if (path === '/api/admin/localities') {
        return route.fulfill({ json: paginateSlice(localities, reqUrl, 20) });
      }
      if (path === '/api/localities') {
        return route.fulfill({ json: paginateSlice(localities, reqUrl, 100) });
      }
      return route.fulfill({
        json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
      });
    });

    const adminPage = await adminCtx.newPage();

    // 1. /admin/product-groups: server pagination + pageSize bug regression
    await adminPage.goto(`${BASE}/admin/product-groups`, { waitUntil: 'domcontentloaded' });
    await adminPage.locator('.table-footer').waitFor();
    assert.match(await adminPage.locator('.table-footer').innerText(), /Hiển thị 1–10 \/ 26/);
    assert.equal(
      await adminPage.locator('nav[aria-label="Phân trang"]').count(),
      1,
      'Pagination nav landmark must exist',
    );
    assert.equal(
      await adminPage.getByRole('button', { name: 'Trang 1', exact: true }).getAttribute('aria-current'),
      'page',
    );
    assert.equal(
      await adminPage.getByRole('button', { name: 'Trang trước' }).isDisabled(),
      true,
    );

    // Go to page 2
    await adminPage.getByRole('button', { name: 'Trang 2', exact: true }).click();
    await adminPage.waitForFunction(() => window.location.search.includes('page=2'));
    assert.match(await adminPage.locator('.table-footer').innerText(), /Hiển thị 11–20 \/ 26/);
    assert.equal(
      await adminPage.getByRole('button', { name: 'Trang 2', exact: true }).getAttribute('aria-current'),
      'page',
    );

    // Regression: change pageSize from 10 -> 20 while on page 2
    await adminPage.getByRole('combobox', { name: 'Số dòng mỗi trang' }).click();
    await adminPage.getByRole('option', { name: '20 / trang' }).click();
    await adminPage.waitForFunction(
      () =>
        window.location.search.includes('page=1') && window.location.search.includes('limit=20'),
    );
    assert.match(await adminPage.locator('.table-footer').innerText(), /Hiển thị 1–20 \/ 26/);
    const lastCatReq = recordedRequests
      .filter((r) => r.path === '/api/admin/categories')
      .at(-1);
    assert.deepEqual(
      { page: lastCatReq?.page, limit: lastCatReq?.limit },
      { page: '1', limit: '20' },
      'Changing pageSize from page 2 must not clobber limit back to 10',
    );
    console.log('PASS /admin/product-groups pagination + pageSize-from-page-2 bug fix');

    // 2. /admin/products: ellipsis, direct jump to last page, fetching state
    delayAdminProductsPage6 = true;
    await adminPage.goto(`${BASE}/admin/products?page=1&limit=10`, { waitUntil: 'domcontentloaded' });
    await adminPage.locator('.table-footer').waitFor();
    assert.match(await adminPage.locator('.table-footer').innerText(), /Hiển thị 1–10 \/ 120/);
    assert.equal(
      await adminPage.locator('[data-slot="pagination-ellipsis"]').count(),
      1,
      'Page 1 of 12 must show 1 ellipsis',
    );
    assert.equal(await adminPage.getByRole('button', { name: 'Trang 12', exact: true }).count(), 1);

    // Click page 5 with 400ms delay -> verify fetching feedback
    const page5Btn = adminPage.getByRole('button', { name: 'Trang 5', exact: true });
    await page5Btn.click();
    await adminPage.waitForFunction(
      () => document.querySelector('table')?.getAttribute('aria-busy') === 'true',
      { timeout: 3000 },
    );
    const tbodyClassDuringFetch = await adminPage.locator('tbody').getAttribute('class');
    assert.ok(
      tbodyClassDuringFetch && tbodyClassDuringFetch.includes('opacity-60'),
      'tbody must dim while fetching next page',
    );
    await adminPage.waitForFunction(
      () => document.querySelector('table')?.getAttribute('aria-busy') === null,
      { timeout: 5000 },
    );
    assert.match(await adminPage.locator('.table-footer').innerText(), /Hiển thị 41–50 \/ 120/);
    assert.equal(
      await adminPage.locator('[data-slot="pagination-ellipsis"]').count(),
      2,
      'Page 5 of 12 must show left and right ellipsis',
    );
    console.log('PASS /admin/products ellipsis + fetching state');

    // 3. /admin/localities: default limit=10 & single-page hides nav buttons
    await adminPage.goto(`${BASE}/admin/localities`, { waitUntil: 'domcontentloaded' });
    await adminPage.locator('.table-footer').waitFor();
    const locReq = recordedRequests.find((r) => r.path === '/api/admin/localities');
    assert.equal(locReq?.limit, '10', '/admin/localities must default to limit=10');
    assert.match(await adminPage.locator('.table-footer').innerText(), /Hiển thị 1–4 \/ 4/);
    assert.equal(
      await adminPage.locator('nav[aria-label="Phân trang"]').count(),
      0,
      'Single-page table must hide pagination navigation buttons while keeping footer',
    );
    assert.equal(
      await adminPage.getByRole('combobox', { name: 'Số dòng mỗi trang' }).count(),
      1,
      'Single-page table must still render page size Select',
    );
    console.log('PASS /admin/localities default limit=10 + single-page footer');

    await adminCtx.close();

    // 4. /my/settings (REGISTRANT): desktop + mobile 390px + /my/products/new dropdown regression
    const ownerRequests = [];
    const ownerCtx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    await ownerCtx.addInitScript((session) => {
      localStorage.setItem('ocop-session', JSON.stringify(session));
    }, makeSession('REGISTRANT'));
    await ownerCtx.route((url) => url.pathname.startsWith('/api/'), async (route) => {
      const reqUrl = new URL(route.request().url());
      const path = reqUrl.pathname;
      const method = route.request().method();
      ownerRequests.push({
        method,
        path,
        page: reqUrl.searchParams.get('page'),
        limit: reqUrl.searchParams.get('limit'),
      });
      if (path.startsWith('/api/my/registration-units/') && method === 'DELETE') {
        const deletedId = path.split('/').pop();
        registrationUnits = registrationUnits.filter((u) => u.id !== deletedId);
        return route.fulfill({ json: { data: { deleted: true } } });
      }
      if (path === '/api/my/registration-units') {
        return route.fulfill({ json: paginateSlice(registrationUnits, reqUrl, 100) });
      }
      if (path === '/api/categories') {
        return route.fulfill({ json: { data: makeCategories(1) } });
      }
      if (path === '/api/localities') {
        return route.fulfill({ json: paginateSlice(localities, reqUrl, 100) });
      }
      return route.fulfill({
        json: { data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } },
      });
    });

    const ownerPage = await ownerCtx.newPage();
    await ownerPage.goto(`${BASE}/my/settings`, { waitUntil: 'domcontentloaded' });
    await ownerPage.locator('.table-footer').waitFor();
    assert.match(await ownerPage.locator('.table-footer').innerText(), /Hiển thị 1–10 \/ 41/);
    await ownerPage.getByRole('button', { name: 'Trang 5', exact: true }).click();
    await ownerPage.waitForFunction(() => window.location.search.includes('page=5'));
    assert.match(await ownerPage.locator('.table-footer').innerText(), /Hiển thị 41–41 \/ 41/);
    console.log('PASS /my/settings desktop server pagination');

    // Delete the sole item on page 5: must jump to page 4 with replace:true and 0 wasted GET ?page=5
    const beforeDeleteCount = ownerRequests.length;
    await ownerPage.getByRole('button', { name: 'Xóa đơn vị HTX Đơn vị Đăng ký #41' }).click();
    await ownerPage.getByRole('button', { name: 'Xóa đơn vị', exact: true }).click();
    await ownerPage.waitForFunction(() => window.location.search.includes('page=4'));
    await ownerPage.waitForFunction(
      () =>
        document.querySelector('.table-footer')?.textContent?.includes('Hiển thị 31–40 / 40') ??
        false,
    );
    const postDeleteReqs = ownerRequests.slice(beforeDeleteCount);
    assert.equal(
      postDeleteReqs.filter((r) => r.method === 'DELETE' && r.path === '/api/my/registration-units/ru-41')
        .length,
      1,
      'DELETE must be called once for ru-41',
    );
    assert.equal(
      postDeleteReqs.filter(
        (r) => r.method === 'GET' && r.path === '/api/my/registration-units' && r.page === '5',
      ).length,
      0,
      'Must not issue a wasted GET ?page=5 after deleting the sole item on page 5',
    );
    assert.equal(
      postDeleteReqs.filter(
        (r) => r.method === 'GET' && r.path === '/api/my/registration-units' && r.page === '4',
      ).length,
      1,
      'Must fetch GET ?page=4 exactly once after stepping back',
    );
    // Browser Back should return to page 1 (page 5 was replaced in history, not pushed)
    await ownerPage.goBack();
    await ownerPage.waitForFunction(
      () => !window.location.search.includes('page=5') && !window.location.search.includes('page=4'),
    );
    console.log('PASS /my/settings delete sole item on page 5 -> single GET page=4 + replace history');

    // Mobile 390x844 check
    await ownerPage.goto(`${BASE}/my/settings?page=2&limit=10`, { waitUntil: 'domcontentloaded' });
    await ownerPage.locator('.table-footer').waitFor();
    await ownerPage.setViewportSize({ width: 390, height: 844 });
    await ownerPage.waitForTimeout(100);
    const mobileCompactVisible = await ownerPage
      .locator('.table-footer')
      .getByText('Trang 2 / 4')
      .isVisible();
    assert.equal(mobileCompactVisible, true, 'Mobile viewport must show compact Trang X / N');
    const page2NumberHiddenOnMobile = await ownerPage
      .getByRole('button', { name: 'Trang 2', exact: true })
      .isHidden();
    assert.equal(page2NumberHiddenOnMobile, true, 'Numbered page buttons must hide on mobile');
    const overflow = await ownerPage.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth,
    );
    assert.equal(overflow, false, 'Mobile /my/settings must not horizontally overflow');
    console.log('PASS /my/settings mobile compact pagination + no overflow');

    // Regression: /my/products/new still loads registration units dropdown without query params
    await ownerPage.setViewportSize({ width: 1440, height: 900 });
    await ownerPage.goto(`${BASE}/my/products/new`, { waitUntil: 'domcontentloaded' });
    await ownerPage.locator('#draft-section-unit').waitFor({ timeout: 10000 });
    const draftUnitReq = ownerRequests.find(
      (r) => r.path === '/api/my/registration-units' && r.page === null && r.limit === null,
    );
    assert.ok(draftUnitReq, 'ProductDraftEditor must continue calling /api/my/registration-units');
    console.log('PASS /my/products/new registration-units backward compatibility');

    await ownerCtx.close();
    console.log('ALL_TABLE_PAGINATION_UI_CHECKS_PASSED');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('TABLE_PAGINATION_CHECK_FAILED:', err);
  process.exit(1);
});
