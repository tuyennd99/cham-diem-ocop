// Run with Playwright available on NODE_PATH; starts an isolated dev server by default.
// PRINT_CHECK_URL optionally selects an existing server.
// node apps/web/test/print-layout.check.cjs
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { mkdir, writeFile } = require('node:fs/promises');
const { join, resolve } = require('node:path');
const { chromium } = require('playwright');
const { PDFDocument, PDFName } = require('@pdfme/pdf-lib');
const timestamp = '2026-10-26T09:00:00+07:00';
const set1SeedDoc = JSON.parse(
  readFileSync(resolve(__dirname, '../../be/prisma/seed-data/criteria-sets.json'), 'utf8'),
);
const set1Seed = set1SeedDoc.criteriaSets.find((s) => s.categoryKey === 'fresh-produce');
const set1426SeedDoc = JSON.parse(
  readFileSync(resolve(__dirname, '../../be/prisma/seed-data/criteria-sets-14-26.json'), 'utf8'),
);
const set26Seed = set1426SeedDoc.criteriaSets.find((s) => s.categoryKey === 'community-ecotourism');

function buildFixtureCriteriaSet(id, categoryId, categoryName, seed) {
  return {
    id,
    categoryId,
    categoryName,
    name: seed.name,
    source: seed.source,
    version: '1',
    sourceHash: `hash-${categoryId}`,
    isActive: true,
    criterionCount: seed.criteria.length,
    maxScore: 100,
    criteria: seed.criteria.map((c, ci) => ({
      id: `${id}-crit-${ci + 1}`,
      code: c.code,
      name: c.name,
      maxScore: c.maxScore,
      order: c.order,
      sectionCode: c.sectionCode,
      sectionName: c.sectionName,
      subCriteria: c.subCriteria.map((s, si) => ({
        id: `${id}-sub-${c.code}-${si + 1}`,
        code: s.code,
        content: s.content,
        order: s.order,
        options: s.options.map((o, oi) => ({
          id: `${id}-opt-${s.code}-${oi + 1}`,
          label: o.label,
          points: o.points,
        })),
      })),
    })),
  };
}

const set1CriteriaSet = buildFixtureCriteriaSet(
  'cs-fresh-produce',
  'fresh-produce',
  'Rau, củ, quả, hạt tươi',
  set1Seed,
);
const set26CriteriaSet = buildFixtureCriteriaSet(
  'cs-community-ecotourism',
  'community-ecotourism',
  'Dịch vụ du lịch cộng đồng, du lịch sinh thái và điểm du lịch',
  set26Seed,
);

async function assertA4PrintPdf(
  bytes,
  expectedPages,
  description,
  expectedImages = null,
  tolerance = 0.2,
) {
  const pdf = await PDFDocument.load(bytes);
  assert.equal(pdf.getPageCount(), expectedPages, `${description}: page count`);
  for (const page of pdf.getPages()) {
    assert.ok(Math.abs(page.getWidth() - 595.28) < tolerance, `${description}: A4 portrait width`);
    assert.ok(
      Math.abs(page.getHeight() - 841.89) < tolerance,
      `${description}: A4 portrait height`,
    );
  }
  if (expectedImages !== null) {
    const images = pdf.context
      .enumerateIndirectObjects()
      .filter(([, value]) => value.dict?.get?.(PDFName.of('Subtype'))?.toString() === '/Image');
    if (expectedImages === 'some')
      assert.ok(images.length > 0, `${description}: selected image must be embedded`);
    else
      assert.equal(
        images.length,
        expectedImages,
        `${description}: vector pages must not contain scan backgrounds`,
      );
  }
}

const product = {
  id: '00000000-0000-4000-8000-000000000001',
  codeNumber: 1,
  name: 'Sản phẩm kiểm thử bản in OCOP',
  description: 'Dữ liệu minh họa dành riêng cho kiểm tra bố cục, không phải hồ sơ thực tế.',
  status: 'COMPLETED',
  submittedAt: timestamp,
  completedAt: timestamp,
  createdAt: timestamp,
  entityName: 'Hợp tác xã kiểm thử',
  categoryName: 'Sản phẩm chế biến',
  localityName: 'Xã kiểm thử',
  provinceName: 'Tỉnh kiểm thử',
  finalScore: 89.99,
  starRating: 4,
  starLabel: 'Mức điểm 4 sao',
};
const registration = {
  kind: 'REGISTRATION',
  generatedAt: timestamp,
  isDraft: false,
  hasSubmissionSnapshot: true,
  product,
  registrant: {
    id: 'owner',
    fullName: 'Nguyễn Văn Kiểm Thử',
    email: 'test@example.com',
    phone: '0900000000',
  },
  category: {
    id: 'category',
    name: product.categoryName,
    classification: ['SẢN PHẨM THỰC PHẨM', 'Thực phẩm chế biến', product.categoryName],
  },
  locality: {
    id: 'locality',
    code: 'TEST',
    name: product.localityName,
    provinceName: product.provinceName,
  },
  formData: {
    entityName: product.entityName,
    representativeName: 'Nguyễn Văn Kiểm Thử',
    representativeTitle: 'Giám đốc',
    contactAddress: 'Địa chỉ kiểm thử bố cục phiếu đăng ký',
    provinceName: product.provinceName,
    registrationType: 'FIRST',
    assessmentYear: 2026,
    sampleQuantity: 3,
    declarationAccepted: true,
  },
  attachments: [
    {
      id: 'image-1',
      type: 'IMAGE',
      fileName: 'anh-san-pham-ten-rat-dai-can-an-khi-in.png',
      createdAt: timestamp,
    },
    {
      id: 'image-2',
      type: 'IMAGE',
      fileName: 'anh-nhan-hieu-can-an-khi-in.png',
      createdAt: timestamp,
    },
    {
      id: 'document',
      type: 'EVIDENCE',
      fileName: 'Minh chứng chất lượng.pdf',
      createdAt: timestamp,
    },
  ],
};
const results = {
  kind: 'PRODUCT_RESULTS',
  generatedAt: timestamp,
  product,
  criteriaSet: {
    id: 'criteria',
    name: 'Bộ tiêu chí kiểm thử',
    source: 'QĐ 26/2026/QĐ-TTg',
    version: '1',
  },
  evaluations: Array.from({ length: 3 }, (_, index) => ({
    id: `evaluation-${index}`,
    judgeName: `Thành viên kiểm thử ${index + 1}`,
    organizationUnitName: 'Đơn vị kiểm thử',
    isPartialScope: false,
    scopeMaxScore: 100,
    status: 'SUBMITTED',
    submittedAt: timestamp,
    total: 89.99,
  })),
  criteriaSummary: Array.from({ length: 8 }, (_, index) => ({
    criterionId: `criterion-${index}`,
    code: `A.${index + 1}`,
    name: `Nội dung tiêu chí kiểm thử ${index + 1}`,
    maxScore: 10,
    averageScore: 8.5,
  })),
};

async function main() {
  let viteServer;
  let base = process.env.PRINT_CHECK_URL;
  if (!base) {
    const { createServer } = await import('vite');
    viteServer = await createServer({
      root: join(__dirname, '..'),
      cacheDir: join(__dirname, '../node_modules/.vite-print-layout'),
      optimizeDeps: {
        include: ['@pdfme/ui', '@pdfme/schemas', '@pdfme/generator', '@pdfme/pdf-lib'],
      },
      server: { host: '127.0.0.1', port: 0 },
    });
    await viteServer.listen();
    base = `http://127.0.0.1:${viteServer.httpServer.address().port}`;
  }
  const output =
    process.env.PRINT_CHECK_OUTPUT || join(require('node:os').tmpdir(), 'ocop-print-layout');
  const customFontDir = process.env.PRINT_FONT_DIR?.trim();
  const fontDirectory = customFontDir || resolve(__dirname, '../../be/assets/fonts');
  const fontFiles = customFontDir
    ? {
        regular: 'times.ttf',
        bold: 'timesbd.ttf',
        italic: 'timesi.ttf',
        boldItalic: 'timesbi.ttf',
      }
    : {
        regular: 'Tinos-Regular.ttf',
        bold: 'Tinos-Bold.ttf',
        italic: 'Tinos-Italic.ttf',
        boldItalic: 'Tinos-BoldItalic.ttf',
      };
  const fonts = Object.fromEntries(
    Object.entries(fontFiles).map(([key, file]) => [key, readFileSync(join(fontDirectory, file))]),
  );
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGMQifH8DwAC+gG5Nw4bAwAAAABJRU5ErkJggg==',
    'base64',
  );
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({
    headless: true,
    channel: process.env.PRINT_CHECK_BROWSER || 'msedge',
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 1000 },
      timezoneId: 'Asia/Ho_Chi_Minh',
      acceptDownloads: true,
    });
    await context.addInitScript(() =>
      localStorage.setItem(
        'ocop-session',
        JSON.stringify({
          accessToken: 'local-print-fixture',
          user:
            localStorage.getItem('ocop-print-test-owner') === 'true'
              ? {
                  id: 'owner',
                  kind: 'REGISTRANT',
                  roles: [],
                  staffPermissions: [],
                  fullName: 'Chủ thể kiểm thử',
                  verified: true,
                  organizationUnitId: null,
                  organizationUnit: null,
                }
              : {
                  id: 'test',
                  kind: 'STAFF',
                  roles: [
                    {
                      id: 'role-admin',
                      code: 'ADMIN',
                      name: 'Quản trị',
                      isSystem: true,
                      isActive: true,
                      permissions: ['ADMIN_VIEW', 'PRODUCT_WRITE_ON_BEHALF', 'PRODUCT_SCORE'],
                    },
                  ],
                  staffPermissions: ['ADMIN_VIEW', 'PRODUCT_WRITE_ON_BEHALF', 'PRODUCT_SCORE'],
                  fullName: 'Kiểm thử bản in',
                  verified: true,
                  organizationUnitId: null,
                  organizationUnit: null,
                },
        }),
      ),
    );
    const protectedRequests = [];
    const scans = [];
    let failFontOnce = true;
    await context.route(
      (url) => url.pathname.includes('/print-templates/mau-so-01/'),
      async (route) => {
        scans.push(route.request().url());
        await route.abort();
      },
    );
    await context.route(
      (url) => url.pathname.startsWith('/api/'),
      async (route) => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (path.startsWith('/api/print/fonts/') || path.includes('/attachments/')) {
          protectedRequests.push({ path, authorization: request.headers().authorization });
        }
        if (path.startsWith('/api/print/fonts/')) {
          const style = path.split('/').at(-1);
          assert.ok(Object.hasOwn(fonts, style), `unexpected font style ${style}`);
          if (style === 'regular' && failFontOnce) {
            failFontOnce = false;
            return route.fulfill({
              status: 503,
              json: { message: 'Phông kiểm thử tạm thời không tải được' },
            });
          }
          return route.fulfill({ contentType: 'font/ttf', body: fonts[style] });
        }
        if (path.endsWith('/registration-print-data'))
          return route.fulfill({ json: { data: registration } });
        if (path.endsWith('/criteria/print-data')) {
          return route.fulfill({
            json: {
              data: {
                kind: 'BLANK_CRITERIA',
                generatedAt: timestamp,
                criteriaSet: set1CriteriaSet,
                product: {
                  id: product.id,
                  codeNumber: 123,
                  code: 'OCOP-000123',
                  name: product.name,
                  categoryId: 'fresh-produce',
                  categoryName: 'Rau, củ, quả, hạt tươi',
                  entityName: product.entityName,
                  phone: registration.registrant.phone,
                  contactAddress: registration.formData.contactAddress,
                  provinceName: 'Thành phố Hà Nội',
                  localityName: 'Xã Cổ Loa',
                  localityCode: 'XP00004',
                  assessmentYear: 2026,
                },
              },
            },
          });
        }
        if (path === '/api/admin/criteria-sets/cs-fresh-produce/print-data') {
          return route.fulfill({
            json: {
              data: {
                kind: 'BLANK_CRITERIA',
                generatedAt: timestamp,
                criteriaSet: set1CriteriaSet,
              },
            },
          });
        }
        if (path === '/api/admin/criteria-sets/cs-community-ecotourism/print-data') {
          return route.fulfill({
            json: {
              data: {
                kind: 'BLANK_CRITERIA',
                generatedAt: timestamp,
                criteriaSet: set26CriteriaSet,
              },
            },
          });
        }
        if (path === '/api/admin/evaluations/eval-mismatch/print-data') {
          return route.fulfill({
            json: {
              data: {
                kind: 'EVALUATION',
                generatedAt: timestamp,
                evaluationId: 'eval-mismatch',
                status: 'SUBMITTED',
                isDraft: false,
                provenance: 'LEGACY_RECONSTRUCTED',
                historicalValuesVerified: true,
                submittedAt: timestamp,
                product: {
                  id: product.id,
                  codeNumber: 123,
                  code: 'OCOP-000123',
                  name: product.name,
                  categoryId: 'fresh-produce',
                  categoryName: 'Rau, củ, quả, hạt tươi',
                  entityName: product.entityName,
                  phone: registration.registrant.phone,
                  contactAddress: registration.formData.contactAddress,
                  provinceName: 'Thành phố Hà Nội',
                  localityName: 'Xã Cổ Loa',
                  localityCode: 'XP00004',
                  assessmentYear: 2026,
                },
                judge: {
                  id: 'judge-1',
                  fullName: 'TS. Nguyễn Văn Giám Khảo',
                  organizationUnitName: 'Sở Nông nghiệp',
                },
                criteriaSet: {
                  id: set1CriteriaSet.id,
                  categoryId: 'fresh-produce',
                  name: set1CriteriaSet.name,
                  source: set1CriteriaSet.source,
                  version: '0.9-legacy',
                  sourceHash: 'legacy-hash',
                },
                isPartialScope: false,
                total: 12,
                scopeMaxScore: 20,
                criteria: [
                  {
                    criterionId: 'legacy-crit-1',
                    code: '1',
                    name: 'TIÊU CHÍ LỊCH SỬ CŨ',
                    sectionCode: 'A',
                    sectionName: 'Phần A: TIÊU CHÍ LỊCH SỬ',
                    maxScore: 20,
                    inScope: true,
                    subCriteria: [
                      {
                        subCriterionId: 'legacy-sub-1.1',
                        code: '1.1',
                        content: 'Tiêu chí cũ đã thay đổi cấu trúc',
                        maxPoints: 20,
                        selectedOptionId: 'legacy-opt-1',
                        selectedLabel: 'Mức đạt lịch sử cũ',
                        points: 12,
                        note: null,
                        options: [
                          { id: 'legacy-opt-1', label: 'Mức đạt lịch sử cũ', points: 12 },
                          { id: 'legacy-opt-2', label: 'Mức tối đa lịch sử cũ', points: 20 },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          });
        }
        if (path.endsWith('/evaluation/print-data')) {
          return route.fulfill({
            json: {
              data: {
                kind: 'EVALUATION',
                generatedAt: timestamp,
                evaluationId: 'eval-judge-set-26',
                status: 'DRAFT',
                isDraft: true,
                provenance: 'SNAPSHOT_V2',
                historicalValuesVerified: true,
                submittedAt: null,
                product: {
                  id: product.id,
                  codeNumber: 123,
                  code: 'OCOP-000123',
                  name: product.name,
                  categoryId: 'community-ecotourism',
                  categoryName: 'Dịch vụ du lịch cộng đồng, du lịch sinh thái và điểm du lịch',
                  entityName: product.entityName,
                  phone: registration.registrant.phone,
                  contactAddress: registration.formData.contactAddress,
                  provinceName: 'Thành phố Hà Nội',
                  localityName: 'Xã Cổ Loa',
                  localityCode: 'XP00004',
                  assessmentYear: 2026,
                },
                judge: {
                  id: 'judge-1',
                  fullName: 'TS. Nguyễn Văn Giám Khảo',
                  organizationUnitName: 'Hội đồng OCOP',
                },
                criteriaSet: {
                  id: set26CriteriaSet.id,
                  categoryId: 'community-ecotourism',
                  name: set26CriteriaSet.name,
                  source: set26CriteriaSet.source,
                  version: set26CriteriaSet.version,
                  sourceHash: set26CriteriaSet.sourceHash,
                },
                isPartialScope: true,
                total: 97,
                scopeMaxScore: 97,
                criteria: set26CriteriaSet.criteria.map((c) => {
                  const inScope = c.code !== '8';
                  return {
                    criterionId: c.id,
                    code: c.code,
                    name: c.name,
                    sectionCode: c.sectionCode,
                    sectionName: c.sectionName,
                    maxScore: c.maxScore,
                    inScope,
                    subCriteria: c.subCriteria.map((s) => {
                      const top = s.options[s.options.length - 1];
                      return {
                        subCriterionId: s.id,
                        code: s.code,
                        content: s.content,
                        maxPoints: top.points,
                        selectedOptionId: inScope ? top.id : null,
                        selectedLabel: inScope ? top.label : null,
                        points: inScope ? top.points : null,
                        note: inScope && s.code === '15' ? 'Chọn Trường hợp 2 (b)' : null,
                        options: s.options,
                      };
                    }),
                  };
                }),
              },
            },
          });
        }
        if (path === '/api/admin/evaluations/eval-set-1/print-data') {
          return route.fulfill({
            json: {
              data: {
                kind: 'EVALUATION',
                generatedAt: timestamp,
                evaluationId: 'eval-set-1',
                status: 'SUBMITTED',
                isDraft: false,
                provenance: 'SNAPSHOT_V2',
                historicalValuesVerified: true,
                submittedAt: timestamp,
                product: {
                  id: product.id,
                  codeNumber: 123,
                  code: 'OCOP-000123',
                  name: product.name,
                  categoryId: 'fresh-produce',
                  categoryName: 'Rau, củ, quả, hạt tươi',
                  entityName: product.entityName,
                  phone: registration.registrant.phone,
                  contactAddress: registration.formData.contactAddress,
                  provinceName: 'Thành phố Hà Nội',
                  localityName: 'Xã Cổ Loa',
                  localityCode: 'XP00004',
                  assessmentYear: 2026,
                },
                judge: {
                  id: 'judge-1',
                  fullName: 'TS. Nguyễn Văn Giám Khảo',
                  organizationUnitName: 'Sở Nông nghiệp',
                },
                criteriaSet: {
                  id: set1CriteriaSet.id,
                  categoryId: 'fresh-produce',
                  name: set1CriteriaSet.name,
                  source: set1CriteriaSet.source,
                  version: set1CriteriaSet.version,
                  sourceHash: set1CriteriaSet.sourceHash,
                },
                isPartialScope: false,
                total: 100,
                scopeMaxScore: 100,
                criteria: set1CriteriaSet.criteria.map((c) => ({
                  criterionId: c.id,
                  code: c.code,
                  name: c.name,
                  sectionCode: c.sectionCode,
                  sectionName: c.sectionName,
                  maxScore: c.maxScore,
                  inScope: true,
                  subCriteria: c.subCriteria.map((s) => {
                    const top = s.options[s.options.length - 1];
                    return {
                      subCriterionId: s.id,
                      code: s.code,
                      content: s.content,
                      maxPoints: top.points,
                      selectedOptionId: top.id,
                      selectedLabel: top.label,
                      points: top.points,
                      note: s.code === '2.4' ? 'Nhãn song ngữ rõ ràng' : null,
                      options: s.options,
                    };
                  }),
                })),
              },
            },
          });
        }
        if (path.endsWith('/results/print-data')) return route.fulfill({ json: { data: results } });
        if (path === `/api/my/products/${product.id}`) {
          return route.fulfill({
            json: {
              data: {
                ...product,
                publicationState: 'PUBLISHED',
                localityId: registration.locality.id,
                locality: registration.locality,
                categoryId: registration.category.id,
                category: registration.category,
                registrant: registration.registrant,
                formData: registration.formData,
                attachments: registration.attachments,
                statusEvents: [],
              },
            },
          });
        }
        if (path === `/api/admin/products/${product.id}`) {
          return route.fulfill({
            json: {
              data: {
                ...product,
                publicationState: 'PUBLISHED',
                localityId: registration.locality.id,
                locality: registration.locality,
                categoryId: registration.category.id,
                category: registration.category,
                registrant: registration.registrant,
                formData: registration.formData,
                attachments: registration.attachments,
                statusEvents: [],
                assignments: [],
                evaluations: [],
              },
            },
          });
        }
        if (path.includes('/attachments/'))
          return route.fulfill({ contentType: 'image/png', body: png });
        return route.fulfill({ json: { data: [] } });
      },
    );
    const page = await context.newPage();
    page.on('pageerror', (error) => console.error(error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') console.error(message.text());
    });
    page.on('response', async (response) => {
      if (response.status() >= 400 && new URL(response.url()).pathname.startsWith('/src/')) {
        console.error(
          'Module load failed:',
          response.status(),
          response.url(),
          (await response.text()).slice(0, 2000),
        );
      }
    });
    const root = page.locator('.registration-pdfme-root');
    const canvas = page.locator('.registration-pdfme-canvas');
    const exportButton = page.getByRole('button', { name: 'Xuất PDF (A4)', exact: true });
    async function ready() {
      await root
        .locator('[data-print-readiness="ready"]')
        .or(page.locator('.registration-pdfme-root[data-print-readiness="ready"]'))
        .first()
        .waitFor({ timeout: 90000 })
        .catch(async (error) => {
          console.error('Print readiness:', await root.innerText());
          throw error;
        });
      assert.equal(await exportButton.isDisabled(), false);
    }
    async function exportPdf(name, pages, images = null) {
      await exportButton.click();
      const link = page.getByRole('link', { name: 'Tải PDF vừa xuất', exact: true });
      await link.waitFor({ timeout: 90000 });
      const downloadPromise = page.waitForEvent('download');
      await link.click();
      const download = await downloadPromise;
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const bytes = Buffer.concat(chunks);
      await writeFile(join(output, name), bytes);
      await assertA4PrintPdf(bytes, pages, name, images);
      return bytes;
    }
    await page.goto(`${base}/print/products/${product.id}/registration`, {
      waitUntil: 'domcontentloaded',
    });
    await root.waitFor();
    await page.locator('[data-print-readiness="error"]').waitFor({ timeout: 90000 });
    assert.equal(await exportButton.isDisabled(), true, 'missing fonts must block export');
    assert.equal(await page.getByRole('link', { name: 'Tải PDF vừa xuất' }).count(), 0);
    await page.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await ready();
    assert.equal(await page.getByLabel('Kèm phụ lục ảnh và danh sách tệp').isChecked(), false);
    assert.equal(await page.getByLabel('Kèm trang thông tin mã hồ sơ nội bộ').isChecked(), false);
    const leftHandle = page.getByRole('separator', {
      name: 'Kéo để chỉnh độ rộng cột trang và tùy chọn (nhấp đúp để đặt lại)',
    });
    const rightHandle = page.getByRole('separator', {
      name: 'Kéo để chỉnh độ rộng cột cài đặt bố cục (nhấp đúp để đặt lại)',
    });
    const initialRailWidth = (await page.locator('.registration-pdfme-rail').boundingBox()).width;
    const initialInspectorWidth = (
      await page.locator('.registration-pdfme-inspector').boundingBox()
    ).width;
    await leftHandle.focus();
    await leftHandle.press('ArrowRight');
    assert.equal(
      Math.round((await page.locator('.registration-pdfme-rail').boundingBox()).width),
      Math.round(initialRailWidth + 16),
      'left resize handle must widen the left rail',
    );
    await rightHandle.focus();
    await rightHandle.press('ArrowLeft');
    assert.equal(
      Math.round((await page.locator('.registration-pdfme-inspector').boundingBox()).width),
      Math.round(initialInspectorWidth + 16),
      'right resize handle must widen the right inspector',
    );
    await leftHandle.dblclick();
    await rightHandle.dblclick();
    assert.equal(
      Math.round((await page.locator('.registration-pdfme-rail').boundingBox()).width),
      Math.round(initialRailWidth),
      'double-clicking left handle must restore default width',
    );
    assert.equal(
      Math.round((await page.locator('.registration-pdfme-inspector').boundingBox()).width),
      Math.round(initialInspectorWidth),
      'double-clicking right handle must restore default width',
    );
    const text = await canvas.innerText();
    for (const value of [
      '2. Tên sản phẩm:',
      'Sản phẩm kiểm thử bản in OCOP',
      'Hợp tác xã kiểm thử',
      'Nguyễn Văn Kiểm Thử',
      'SẢN PHẨM THỰC PHẨM',
      'Thực phẩm chế biến',
    ])
      assert.ok(text.includes(value), value);
    for (const forbidden of [
      product.id,
      'OCOP-000001',
      'Minh chứng chất lượng.pdf',
      registration.registrant.phone,
      registration.registrant.email,
      'BẢN NHÁP',
      'Theo Phụ lục I',
      'Xem phụ lục',
    ])
      assert.ok(!text.includes(forbidden), `${forbidden} must stay outside the default form`);
    await exportPdf('registration.pdf', 2, 0);
    await page.getByLabel('Chọn khối trên trang').selectOption('product_name');
    const contentArea = page.getByLabel('Nội dung đã khóa');
    assert.notEqual(await contentArea.getAttribute('readonly'), null);
    assert.ok((await contentArea.inputValue()).includes('Sản phẩm kiểm thử bản in OCOP'));
    await page.getByLabel('Chọn khối trên trang').selectOption('national_title');
    const yInput = page.locator('.registration-pdfme-field-grid input').nth(1);
    await yInput.fill('22');
    await yInput.press('Enter');
    assert.equal(await yInput.inputValue(), '22');
    await page.getByLabel('Kèm phụ lục ảnh và danh sách tệp').check();
    await ready();
    assert.ok((await canvas.innerText()).includes('Minh chứng chất lượng.pdf'));
    await page.getByLabel('Chọn khối trên trang').selectOption('national_title');
    assert.equal(
      await yInput.inputValue(),
      '22',
      'toggling appendix must preserve main-form edits',
    );
    await page.getByLabel('Chọn khối trên trang').selectOption('registration_label');
    const regY = page.locator('.registration-pdfme-field-grid input').nth(1);
    const oldRegY = Number(await regY.inputValue());
    await regY.fill(String(oldRegY + 2));
    await regY.press('Enter');
    assert.equal(await page.locator('.registration-pdfme-notice').count(), 0);
    await page.getByLabel(registration.attachments[0].fileName, { exact: true }).check();
    await page
      .locator('[data-print-readiness="loading"]')
      .waitFor({ state: 'detached', timeout: 90000 })
      .catch(() => {});
    await ready();
    await exportPdf('registration-attachments.pdf', 3, 'some');
    assert.ok(
      protectedRequests.some(
        (request) =>
          request.path.includes('/admin/products/') && request.path.includes('/attachments/'),
      ),
      'selected images must use the protected ADMIN attachment API',
    );
    await page.getByLabel('Kèm phụ lục ảnh và danh sách tệp').uncheck();
    await ready();
    await page.getByLabel('Kèm trang thông tin mã hồ sơ nội bộ').check();
    await ready();
    assert.ok((await canvas.innerText()).includes('OCOP-000001'));
    await exportPdf('registration-code.pdf', 3, 0);
    await page.getByLabel('Kèm trang thông tin mã hồ sơ nội bộ').uncheck();
    await ready();
    await page.getByRole('button', { name: 'Thêm trang A4', exact: true }).click();
    await exportPdf('registration-added-page.pdf', 3, 0);
    await page.getByRole('button', { name: 'Đặt lại bố cục', exact: true }).click();
    await page.getByRole('button', { name: 'Đặt lại', exact: true }).click();
    await ready();
    await exportPdf('registration-reset.pdf', 2, 0);
    for (const kind of ['registration', 'results']) {
      if (kind === 'results') {
        await page.goto(`${base}/print/products/${product.id}/results`, {
          waitUntil: 'domcontentloaded',
        });
        await page.locator('.ocop-print-sheet').waitFor();
      }
      for (const width of [320, 375, 414, 768, 1024, 1440]) {
        await page.setViewportSize({ width, height: 1000 });
        const layout = await page.evaluate(() => {
          const toolbar = document.querySelector('.print-toolbar').getBoundingClientRect();
          const title = document.querySelector('.print-toolbar-title').getBoundingClientRect();
          return {
            overflow: document.documentElement.scrollWidth > innerWidth,
            offset: Math.abs(title.x + title.width / 2 - toolbar.x - toolbar.width / 2),
          };
        });
        assert.equal(layout.overflow, false, `${kind} overflows at ${width}px`);
        assert.ok(layout.offset < 2, `${kind} title is not centered at ${width}px`);
        if (width === 375 || width === 1440)
          await page.screenshot({ path: join(output, `${kind}-${width}.png`), fullPage: true });
      }
      if (kind === 'results') {
        await page.emulateMedia({ media: 'print' });
        assert.equal(await page.locator('.print-toolbar').isVisible(), false);
        assert.equal(await page.locator('.print-table-scroll-hint').isVisible(), false);
        await assertA4PrintPdf(
          await page.pdf({
            path: join(output, 'results.pdf'),
            preferCSSPageSize: true,
            printBackground: true,
          }),
          1,
          'results',
          null,
          0.5,
        );
        await page.emulateMedia({ media: 'screen' });
      }
    }
    results.criteriaSummary = Array.from({ length: 40 }, (_, index) => ({
      criterionId: `long-${index}`,
      code: `A.${index + 1}`,
      name: `Tiêu chí kiểm thử ngắt trang ${index + 1}: nội dung dài để kiểm tra bảng nhiều trang và hàng tiêu đề lặp lại.`,
      maxScore: 10,
      averageScore: 8.5,
    }));
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.getByText('A.40', { exact: true }).waitFor();
    await page.emulateMedia({ media: 'print' });
    const longResults = await PDFDocument.load(
      await page.pdf({
        path: join(output, 'results-long.pdf'),
        preferCSSPageSize: true,
        printBackground: true,
      }),
    );
    assert.ok(longResults.getPageCount() > 1, 'long results must paginate');
    await page.emulateMedia({ media: 'screen' });
    await page.setViewportSize({ width: 1440, height: 1000 });
    registration.isDraft = true;
    const longEntityName = 'Hợp tác xã kiểm thử có tên dài '.repeat(6).trim();
    const longClassification = [
      'SẢN PHẨM THỰC PHẨM',
      'Gia vị',
      'Tương, nước mắm, gia vị dạng lỏng khác',
    ];
    registration.formData.entityName = longEntityName;
    registration.category.classification = longClassification;
    await page.goto(`${base}/print/products/${product.id}/registration`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await canvas.getByText(/BẢN NHÁP/).waitFor({ timeout: 10000 });
    const longText = await canvas.innerText();
    assert.ok(!longText.includes('Xem phụ lục'));
    assert.ok(longText.includes('BẢN NHÁP'));
    assert.ok(
      longText.replace(/\s/gu, '').includes(longEntityName.replace(/\s/gu, '')),
      'long unit name must render directly on page 1',
    );
    assert.ok(
      longText.replace(/\s/gu, '').includes(longClassification.join('·').replace(/\s/gu, '')),
      'long category classification must render directly in Mục 3',
    );
    await exportPdf('registration-draft-long.pdf', 2, 0);
    registration.isDraft = false;
    registration.formData.entityName = 'Hợp tác xã kiểm thử';
    registration.category.classification = [
      'SẢN PHẨM THỰC PHẨM',
      'Thực phẩm chế biến',
      product.categoryName,
    ];
    await page.evaluate(() => localStorage.setItem('ocop-print-test-owner', 'true'));
    await page.goto(`${base}/print/products/${product.id}/registration`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await page.getByLabel('Kèm phụ lục ảnh và danh sách tệp').check();
    await ready();
    await page.getByLabel(registration.attachments[0].fileName, { exact: true }).check();
    await ready();
    await exportPdf('registration-owner-attachments.pdf', 3, 'some');
    assert.ok(
      protectedRequests.some(
        (request) =>
          request.path.includes('/my/products/') && request.path.includes('/attachments/'),
      ),
      'selected owner images must use the protected OWNER attachment API',
    );
    registration.attachments = [];
    await page.goto(`${base}/print/products/${product.id}/registration`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await exportPdf('registration-no-attachments.pdf', 2, 0);
    assert.equal(await page.locator('.registration-pdfme-image-options').count(), 0);
    registration.formData.provinceName = 'Thành phố Hồ Chí Minh';
    await page.goto(`${base}/print/products/${product.id}/registration`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await canvas.getByText(/Thành phố Hồ Chí Minh/).waitFor({ timeout: 10000 });
    assert.ok((await canvas.innerText()).includes('của tỉnh Thành phố Hồ Chí Minh'));
    await exportPdf('registration-long-province.pdf', 2, 0);

    // #138: Menu chọn mẫu trên chi tiết hồ sơ (Người dùng & Quản trị) + chuyển nhanh + Mẫu số 03 A4
    await page.goto(`${base}/my/products/${product.id}`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /In hồ sơ/i }).click();
    await page.getByRole('menuitem', { name: 'Mẫu số 01 — Phiếu đăng ký' }).waitFor();
    await page.getByRole('menuitem', { name: 'Mẫu số 03 — Báo cáo đánh giá cấp xã' }).click();
    await ready();
    assert.ok(page.url().includes('form=mau-03'), 'menu must navigate to ?form=mau-03');
    assert.equal(await page.getByLabel('Kèm phụ lục ảnh và danh sách tệp').count(), 0);
    assert.equal(await page.getByLabel('Kèm trang thông tin mã hồ sơ nội bộ').count(), 0);
    assert.equal(await page.locator('#registration-pdfme-management-level').count(), 0);
    const mau03Text = (await canvas.innerText()).replace(/\s+/gu, ' ');
    for (const expected of [
      'ỦY BAN NHÂN DÂN XÃ KIỂM THỬ',
      'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      'BÁO CÁO',
      'I. THÔNG TIN CHUNG VỀ HỒ SƠ SẢN PHẨM',
      'II. ĐÁNH GIÁ MỘT SỐ NỘI DUNG CỦA HỒ SƠ SẢN PHẨM',
      '(Đánh giá các giá trị văn hóa',
      'Ủy ban nhân dân xã kiểm thử đề nghị Ủy ban nhân dân thành phố Hồ Chí Minh',
      'T.M ỦY BAN NHÂN DÂN XÃ KIỂM THỬ',
      '(Ký tên và đóng dấu)',
    ]) {
      assert.ok(mau03Text.includes(expected), `Mẫu 03 missing: ${expected}`);
    }
    await page.getByLabel('Chọn khối trên trang').selectOption('form_title');
    assert.notEqual(await page.getByLabel('Nội dung đã khóa').getAttribute('readonly'), null);
    const mau03Y = page.locator('.registration-pdfme-field-grid input').nth(1);
    const prevMau03Y = Number(await mau03Y.inputValue());
    await mau03Y.fill(String(prevMau03Y + 1.5));
    await mau03Y.press('Enter');
    assert.equal(await page.locator('.registration-pdfme-notice').count(), 0);
    await exportPdf('mau-03.pdf', 1, 0);
    for (const width of [320, 375, 414, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const layout = await page.evaluate(() => {
        const toolbar = document.querySelector('.print-toolbar').getBoundingClientRect();
        const title = document.querySelector('.print-toolbar-title').getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          offset: Math.abs(title.x + title.width / 2 - toolbar.x - toolbar.width / 2),
        };
      });
      assert.equal(layout.overflow, false, `mau-03 overflows at ${width}px`);
      assert.ok(layout.offset < 2, `mau-03 title not centered at ${width}px`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.locator('.print-form-switcher select').selectOption({ label: 'Mẫu số 01' });
    await ready();
    await canvas.getByText(/PHIẾU ĐĂNG KÝ/).waitFor({ timeout: 10000 });
    assert.ok(!page.url().includes('form=mau-03'));
    await page.evaluate(() => localStorage.removeItem('ocop-print-test-owner'));
    await page.goto(`${base}/admin/registrations/${product.id}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: /In hồ sơ/i }).click();
    await page.getByRole('menuitem', { name: 'Mẫu số 02 — Báo cáo tự đánh giá' }).waitFor();
    await page.getByRole('menuitem', { name: 'Mẫu số 03 — Báo cáo đánh giá cấp xã' }).click();
    await ready();
    assert.ok(page.url().includes('form=mau-03'));

    // #139: Mẫu số 02 (4 trang A4 + chống tràn mô tả 10.000 ký tự + chuyển nhanh)
    await page.locator('.print-form-switcher select').selectOption({ label: 'Mẫu số 02' });
    await ready();
    await canvas.getByText(/BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM/).waitFor({ timeout: 10000 });
    assert.ok(page.url().includes('form=mau-02'));
    assert.equal(await page.getByLabel('Kèm phụ lục ảnh và danh sách tệp').count(), 0);
    assert.equal(await page.getByLabel('Kèm trang thông tin mã hồ sơ nội bộ').count(), 0);
    assert.equal(await page.locator('#registration-pdfme-management-level').count(), 0);
    assert.ok((await page.locator('.registration-pdfme-count').innerText()).includes('3 trang'));
    const mau02Text = (await canvas.innerText()).replace(/\s+/gu, ' ');
    for (const expected of [
      'BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM',
      'Phần I',
      'THÔNG TIN CHUNG',
      'Hợp tác xã kiểm thử',
      'Sản phẩm kiểm thử bản in OCOP',
      'Dữ liệu minh họa dành riêng cho kiểm tra bố cục',
    ]) {
      assert.ok(mau02Text.includes(expected), `Mẫu 02 missing: ${expected}`);
    }
    await page.getByLabel('Chọn khối trên trang').selectOption('form_title');
    assert.notEqual(await page.getByLabel('Nội dung đã khóa').getAttribute('readonly'), null);
    await exportPdf('mau-02.pdf', 3, 0);
    for (const width of [320, 375, 414, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const layout = await page.evaluate(() => {
        const toolbar = document.querySelector('.print-toolbar').getBoundingClientRect();
        const title = document.querySelector('.print-toolbar-title').getBoundingClientRect();
        return {
          overflow: document.documentElement.scrollWidth > innerWidth,
          offset: Math.abs(title.x + title.width / 2 - toolbar.x - toolbar.width / 2),
        };
      });
      assert.equal(layout.overflow, false, `mau-02 overflows at ${width}px`);
      assert.ok(layout.offset < 2, `mau-02 title not centered at ${width}px`);
    }
    await page.setViewportSize({ width: 1440, height: 1000 });
    const origDesc = product.description;
    product.description = Array.from(
      { length: 120 },
      (_, idx) =>
        `Đoạn ${idx + 1}: Quy trình sản xuất nông sản hữu cơ khép kín bảo đảm an toàn thực phẩm và truy xuất nguồn gốc rõ ràng.`,
    ).join(' ');
    await page.goto(`${base}/print/products/${product.id}/registration?form=mau-02`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await canvas.getByText(/Mô tả chi tiết xem trang tiếp nối/).waitFor({ timeout: 10000 });
    const longPageCountText = await page.locator('.registration-pdfme-count').innerText();
    const longPages = Number.parseInt(longPageCountText, 10);
    assert.ok(longPages > 3, `Expected >3 pages for 10,000-char description, got ${longPageCountText}`);
    await exportPdf('mau-02-long-desc.pdf', longPages, 0);
    product.description = origDesc;

    // #140: Phiếu tiêu chí trắng gắn hồ sơ + mẫu trắng độc lập + phiếu chấm Bộ 1 (A4 2 cột)
    await page.evaluate(() => localStorage.setItem('ocop-print-test-owner', 'true'));
    await page.goto(`${base}/my/products/${product.id}`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: /In hồ sơ/i }).click();
    await page.getByRole('menuitem', { name: 'Phiếu tiêu chí trắng' }).click();
    await ready();
    await canvas.getByText(/01-00004-000123-2026/).waitFor({ timeout: 10000 });
    const productCriteriaText = (await canvas.innerText()).replace(/\s+/gu, ' ');
    assert.ok(productCriteriaText.includes('1. Bộ sản phẩm: Rau, củ, quả, hạt tươi'));
    assert.ok(productCriteriaText.includes('01-00004-000123-2026'));
    assert.ok((await page.locator('.registration-pdfme-count').innerText()).includes('5 trang'));
    await exportPdf('set01-product-blank.pdf', 5, 0);
    await page.locator('.print-form-switcher select').selectOption({ label: 'Mẫu số 01' });
    await page.waitForURL(new RegExp(`/print/products/${product.id}/registration`), { timeout: 10000 });
    await page
      .locator('.registration-pdfme-root[data-template-key]:not([data-template-key^="criteria-blank"]) [data-print-readiness="ready"]')
      .waitFor({ timeout: 90000 });
    await ready();
    await canvas.getByText(/PHIẾU ĐĂNG KÝ/).waitFor({ timeout: 10000 });

    await page.evaluate(() => localStorage.removeItem('ocop-print-test-owner'));
    await page.goto(`${base}/print/criteria-sets/cs-fresh-produce`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await canvas.getByText(/1\. Bộ sản phẩm/).waitFor({ timeout: 10000 });
    const standaloneText = (await canvas.innerText()).replace(/\s+/gu, ' ');
    assert.ok(standaloneText.includes('(T)-(X)-(STT)-20'));
    await page.getByLabel('Chọn khối trên trang').selectOption('header_title');
    assert.notEqual(await page.getByLabel('Nội dung đã khóa').getAttribute('readonly'), null);
    await exportPdf('set01-independent-blank.pdf', 5, 0);

    await page.goto(`${base}/print/evaluations/eval-set-1`, { waitUntil: 'domcontentloaded' });
    await ready();
    await canvas.getByText(/TS\. Nguyễn Văn Giám Khảo/).waitFor({ timeout: 10000 });
    assert.ok((await page.locator('.print-score-summary').innerText()).includes('100/100'));
    const appendixToggle = page.getByLabel('Kèm trang phụ lục tóm tắt thông tin phiếu chấm');
    assert.equal(await appendixToggle.isChecked(), false);
    await page.getByLabel('Chọn khối trên trang').selectOption('crit_row_3_label');
    const critY = page.locator('.registration-pdfme-field-grid input').nth(1);
    const prevCritY = Number(await critY.inputValue());
    await critY.fill(String(prevCritY + 1));
    await critY.press('Enter');
    assert.equal(await page.locator('.registration-pdfme-notice').count(), 0);
    await exportPdf('set01-evaluation.pdf', 5, 0);
    await appendixToggle.check();
    await ready();
    assert.ok((await page.locator('.registration-pdfme-count').innerText()).includes('6 trang'));
    await exportPdf('set01-evaluation-appendix.pdf', 6, 0);
    for (const width of [320, 375, 414, 768, 1024, 1440]) {
      await page.setViewportSize({ width, height: 1000 });
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      assert.equal(overflow, false, `evaluation overflows at ${width}px`);
    }

    // #144: Admin/Chair mở Phiếu tiêu chí trắng từ chi tiết đăng ký + Bộ 26 độc lập + Giám khảo nháp/bán phần + cảnh báo lịch sử
    await page.goto(`${base}/admin/registrations/${product.id}`, {
      waitUntil: 'domcontentloaded',
    });
    await page.getByRole('button', { name: /In hồ sơ/i }).click();
    await page.getByRole('menuitem', { name: 'Phiếu tiêu chí trắng' }).click();
    await ready();
    await canvas.getByText(/01-00004-000123-2026/).waitFor({ timeout: 10000 });
    assert.ok((await page.locator('.registration-pdfme-count').innerText()).includes('5 trang'));

    await page.goto(`${base}/print/criteria-sets/cs-community-ecotourism`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await canvas.getByText(/26\. Bộ sản phẩm/).waitFor({ timeout: 10000 });
    const set26StandaloneText = (await canvas.innerText()).replace(/\s+/gu, ' ');
    assert.ok(set26StandaloneText.includes('(40 Điểm)'));
    assert.ok(set26StandaloneText.includes('Lựa chọn một trong hai trường hợp sau:'));
    assert.ok(set26StandaloneText.includes('a. Trường hợp 1:'));
    assert.ok(set26StandaloneText.includes('b. Trường hợp 2:'));
    assert.ok((await page.locator('.registration-pdfme-count').innerText()).includes('5 trang'));
    await exportPdf('set26-independent-blank.pdf', 5, 0);

    await page.goto(`${base}/print/judge/products/${product.id}`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await canvas.getByText(/BẢN NHÁP/).waitFor({ timeout: 10000 });
    assert.ok((await page.locator('.print-score-summary').innerText()).includes('97/97'));
    assert.ok((await page.locator('.registration-pdfme-count').innerText()).includes('5 trang'));
    await exportPdf('set26-judge-draft-partial.pdf', 5, 0);

    await page.goto(`${base}/print/evaluations/eval-mismatch`, {
      waitUntil: 'domcontentloaded',
    });
    await ready();
    await page.locator('.print-warning-banner').waitFor({ timeout: 10000 });
    const mismatchBannerText = await page.locator('.print-warning-banner').innerText();
    assert.ok(mismatchBannerText.includes('Phiếu lịch sử') || mismatchBannerText.length > 10);
    await exportPdf('eval-historical-mismatch.pdf', 1, 0);

    assert.deepEqual(scans, [], 'the vector editor must not request scanned form backgrounds');
    assert.ok(protectedRequests.length >= 5);
    for (const request of protectedRequests)
      assert.equal(
        request.authorization,
        'Bearer local-print-fixture',
        `${request.path}: authenticated request`,
      );
    console.log(`Print layout checks passed. Screenshots and generated vector PDFs: ${output}`);
  } finally {
    await browser.close();
    await viteServer?.close();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
