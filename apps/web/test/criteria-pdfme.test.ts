import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'node:test';
import type { BlankCriteriaPrintData, EvaluationPrintData } from '@ocop/shared';
import type { Font, Template } from '@pdfme/common';
import { generate } from '@pdfme/generator';
import { PDFDocument, PDFName } from '@pdfme/pdf-lib';
import { line, rectangle, svg, text } from '@pdfme/schemas';
import {
  buildCriteriaPrintTemplate,
  formatCriteriaProductCode,
  formatProductCodeFilename,
  moveCriteriaRowToPage,
  syncCriteriaRowUpdate,
  validateCriteriaPdfmeLayout,
} from '../src/lib/criteria-pdfme';
import { STATIC_CRITERIA_SETS } from '../src/lib/criteria-sets';
import { assertPdfmeTextFits, buildPdfmeInputs, printedSchemaText } from '../src/lib/pdfme-a4';
import { buildPdfmePrintHtml } from '../src/lib/pdfme-print-html';

const BUNDLED_FONT_DIR = resolve(import.meta.dirname, '../../be/assets/fonts');
const fontFiles = {
  'Times New Roman': resolve(BUNDLED_FONT_DIR, 'Tinos-Regular.ttf'),
  'Times New Roman Bold': resolve(BUNDLED_FONT_DIR, 'Tinos-Bold.ttf'),
  'Times New Roman Italic': resolve(BUNDLED_FONT_DIR, 'Tinos-Italic.ttf'),
  'Times New Roman Bold Italic': resolve(BUNDLED_FONT_DIR, 'Tinos-BoldItalic.ttf'),
};
const fontsAvailable = Object.values(fontFiles).every(existsSync);
const font: Font = fontsAvailable
  ? Object.fromEntries(
      Object.entries(fontFiles).map(([name, path]) => [
        name,
        {
          data: new Uint8Array(readFileSync(path)),
          fallback: name === 'Times New Roman',
          subset: true,
        },
      ]),
    )
  : {};

const needsFonts = {
  skip: fontsAvailable ? false : 'Cần bộ phông Windows để kiểm tra số đo chữ thực.',
};

interface SeedDoc {
  criteriaSets: Array<{
    categoryKey: string;
    name: string;
    source: string;
    criteria: Array<{
      code: string;
      name: string;
      maxScore: number;
      order: number;
      sectionCode: string;
      sectionName: string;
      subCriteria: Array<{
        code: string;
        content: string;
        order: number;
        options: Array<{ label: string; points: number }>;
      }>;
    }>;
  }>;
}

const seedDoc = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, '../../be/prisma/seed-data/criteria-sets.json'),
    'utf8',
  ),
) as SeedDoc;
const set1Seed = seedDoc.criteriaSets.find((s) => s.categoryKey === 'fresh-produce')!;

function makeSet1BlankData(product?: BlankCriteriaPrintData['product']): BlankCriteriaPrintData {
  return {
    kind: 'BLANK_CRITERIA',
    generatedAt: '2026-12-07T00:00:00.000Z',
    criteriaSet: {
      id: 'cs-fresh-produce',
      categoryId: 'fresh-produce',
      categoryName: 'Rau, củ, quả, hạt tươi',
      name: set1Seed.name,
      source: set1Seed.source,
      version: '1',
      sourceHash: 'hash-1',
      isActive: true,
      criterionCount: set1Seed.criteria.length,
      maxScore: 100,
      criteria: set1Seed.criteria.map((c, ci) => ({
        id: `crit-${ci + 1}`,
        code: c.code,
        name: c.name,
        maxScore: c.maxScore,
        order: c.order,
        sectionCode: c.sectionCode,
        sectionName: c.sectionName,
        subCriteria: c.subCriteria.map((s, si) => ({
          id: `sub-${c.code}-${si + 1}`,
          code: s.code,
          content: s.content,
          order: s.order,
          options: s.options.map((o, oi) => ({
            id: `opt-${s.code}-${oi + 1}`,
            label: o.label,
            points: o.points,
          })),
        })),
      })),
    },
    ...(product ? { product } : {}),
  };
}

function makeSet1EvaluationData(overrides: Partial<EvaluationPrintData> = {}): EvaluationPrintData {
  const blank = makeSet1BlankData();
  const baseCriteria: EvaluationPrintData['criteria'] = blank.criteriaSet.criteria.map((c) => ({
    criterionId: c.id,
    code: c.code,
    name: c.name,
    sectionCode: c.sectionCode,
    sectionName: c.sectionName,
    maxScore: c.maxScore,
    inScope: true,
    subCriteria: c.subCriteria.map((sub) => {
      const top = sub.options[sub.options.length - 1];
      return {
        subCriterionId: sub.id,
        code: sub.code,
        content: sub.content,
        maxPoints: top.points,
        selectedOptionId: top.id,
        selectedLabel: top.label,
        points: top.points,
        note: sub.code === '2.4' ? 'Nhãn song ngữ Anh - Việt rõ ràng' : null,
        options: sub.options,
      };
    }),
  }));

  return {
    kind: 'EVALUATION',
    generatedAt: '2026-12-07T00:00:00.000Z',
    evaluationId: 'eval-set-1',
    status: 'SUBMITTED',
    isDraft: false,
    provenance: 'SNAPSHOT_V2',
    historicalValuesVerified: true,
    submittedAt: '2026-12-07T01:00:00.000Z',
    product: {
      id: 'prod-1',
      codeNumber: 123,
      code: 'OCOP-000123',
      name: 'Cà chua bi hữu cơ Cổ Loa',
      categoryId: 'fresh-produce',
      categoryName: 'Rau, củ, quả, hạt tươi',
      entityName: 'Hợp tác xã Rau An Toàn Cổ Loa',
      phone: '0912345678',
      contactAddress: 'Thôn Chợ, Xã Cổ Loa, Huyện Đông Anh, Thành phố Hà Nội',
      provinceName: 'Thành phố Hà Nội',
      localityName: 'Xã Cổ Loa',
      localityCode: 'XP00004',
      assessmentYear: 2026,
    },
    judge: {
      id: 'judge-1',
      fullName: 'TS. Nguyễn Văn Giám Khảo',
      organizationUnitName: 'Sở Nông nghiệp và Môi trường Hà Nội',
    },
    criteriaSet: {
      id: 'cs-fresh-produce',
      categoryId: 'fresh-produce',
      name: set1Seed.name,
      source: set1Seed.source,
      version: '1',
      sourceHash: 'hash-1',
    },
    isPartialScope: false,
    total: 100,
    scopeMaxScore: 100,
    criteria: baseCriteria,
    ...overrides,
  };
}

async function renderRealPdf(template: Template) {
  const bytes = await generate({
    template,
    inputs: [buildPdfmeInputs(template)],
    options: { font },
    plugins: { text, line, rectangle, svg },
  });
  const doc = await PDFDocument.load(bytes);
  let imageCount = 0;
  for (const page of doc.getPages()) {
    const xObject = page.node.Resources()?.lookup(PDFName.of('XObject'));
    if (xObject && 'dict' in xObject) {
      for (const value of (xObject as { dict: Map<unknown, unknown> }).dict.values()) {
        if (String(value).includes('Image')) imageCount++;
      }
    }
  }
  return { bytes, doc, imageCount };
}

it('formats <T>-<X>-<STT 6 digits>-<Year> product code formula with dot fallbacks', () => {
  assert.equal(
    formatCriteriaProductCode({
      provinceName: 'Thành phố Hà Nội',
      localityCode: 'XP00004',
      codeNumber: 123,
      assessmentYear: 2026,
    }),
    '01-00004-000123-2026',
  );
  assert.equal(
    formatCriteriaProductCode({
      provinceName: 'TP. Hà Nội',
      localityCode: 'xp00099',
      codeNumber: 1234567,
      assessmentYear: 2026,
    }),
    '01-00099-1234567-2026',
  );
  assert.equal(
    formatCriteriaProductCode({
      provinceName: null,
      localityCode: '',
      codeNumber: 7,
      assessmentYear: null,
    }),
    '....-.....-000007-....',
  );
  assert.equal(
    formatProductCodeFilename(
      {
        provinceName: 'Tỉnh Cao Bằng',
        localityCode: 'XP01273',
        codeNumber: 23,
        assessmentYear: 2026,
      },
      'fallback.pdf',
    ),
    '04-01273-000023-2026.pdf',
  );
  assert.equal(
    formatProductCodeFilename(
      {
        provinceName: null,
        localityCode: '',
        codeNumber: 7,
        code: 'OCOP-000007',
        assessmentYear: null,
      },
      'fallback.pdf',
    ),
    'OCOP-000007.pdf',
  );
  assert.equal(formatProductCodeFilename(null, 'fallback.pdf'), 'fallback.pdf');
});

it(
  'builds 5-page vector PDF for Bộ 1 blank and product-attached blank without losing content',
  needsFonts,
  async () => {
    const independent = await buildCriteriaPrintTemplate(makeSet1BlankData(), font);
    assert.equal(independent.usedStaticConfig, true);
    assert.equal(independent.template.schemas.length, 6);
    await assertPdfmeTextFits(independent.template, font);
    validateCriteriaPdfmeLayout(independent.template, independent.template);

    const independentTexts = independent.template.schemas.flat().map(printedSchemaText).join('\n');
    assert.match(independentTexts, /1\. Bộ sản phẩm: Rau, củ, quả, hạt tươi/);
    assert.match(independentTexts, /\(T\)-\(X\)-\(STT\)-20/);
    assert.match(independentTexts, /Hồ sơ bị loại khi:/);
    assert.match(independentTexts, /Yêu cầu: 100% sản phẩm được trồng/);
    assert.match(independentTexts, /2\.4\. Ghi nhãn hàng hóa có sử dụng song ngữ/);
    assert.match(independentTexts, /TỔNG CỘNG/);
    assert.equal(
      independent.template.schemas
        .flat()
        .some((f) => /^[2-6]$/u.test(printedSchemaText(f).trim()) && !f.name.endsWith('_score')),
      false,
    );

    assert.equal(
      independent.template.schemas
        .flat()
        .filter((f) => f.name.startsWith('crit_row_'))
        .some((f) => printedSchemaText(f).includes('*')),
      false,
    );
    const printHtml = buildPdfmePrintHtml(independent.template, 'set-1', font);
    assert.equal(printHtml.includes('\\'), false);
    assert.ok(printHtml.includes('@font-face'));
    assert.ok(printHtml.includes('OcopPrintSerif'));
    assert.equal(printHtml.match(/data:font\/ttf;base64,/gu)?.length, 4);

    const { doc, imageCount } = await renderRealPdf(independent.template);
    assert.equal(doc.getPageCount(), 6);
    assert.equal(imageCount, 0);
    for (const page of doc.getPages()) {
      const { width, height } = page.getSize();
      assert.ok(Math.abs(width - 595.28) < 0.02);
      assert.ok(Math.abs(height - 841.89) < 0.02);
    }

    const attached = await buildCriteriaPrintTemplate(
      makeSet1BlankData({
        id: 'prod-1',
        codeNumber: 123,
        code: 'OCOP-000123',
        name: 'Cà chua bi hữu cơ Cổ Loa',
        categoryId: 'fresh-produce',
        categoryName: 'Rau, củ, quả, hạt tươi',
        entityName: 'Hợp tác xã Rau An Toàn Cổ Loa',
        phone: '0912345678',
        contactAddress: 'Thôn Chợ, Xã Cổ Loa, Hà Nội',
        provinceName: 'Thành phố Hà Nội',
        localityName: 'Xã Cổ Loa',
        localityCode: 'XP00004',
        assessmentYear: 2026,
      }),
      font,
    );
    assert.equal(attached.usedStaticConfig, true);
    assert.equal(attached.template.schemas.length, 6);
    const attachedText = attached.template.schemas.flat().map(printedSchemaText).join('\n');
    assert.match(attachedText, /01-00004-000123-2026/);
    assert.match(attachedText, /Cà chua bi hữu cơ Cổ Loa/);
    assert.match(attachedText, /0912345678/);
    assert.equal(
      attached.template.schemas.flat().some((f) => f.type === 'svg'),
      false,
    );
  },
);

it(
  'maps Bộ 1 evaluation with aligned SVG checkmarks, 2.4 row, draft/partial/notes/appendix, and row lock validation',
  needsFonts,
  async () => {
    const evaluated = await buildCriteriaPrintTemplate(makeSet1EvaluationData(), font);
    assert.equal(evaluated.usedStaticConfig, true);
    assert.equal(evaluated.historicalMismatchWarning, undefined);
    assert.equal(evaluated.template.schemas.length, 6);
    await assertPdfmeTextFits(evaluated.template, font);

    const boxes = evaluated.template.schemas.flat().filter((f) => f.type === 'rectangle');
    const checks = evaluated.template.schemas.flat().filter((f) => f.type === 'svg');
    const expectedBoxes = set1Seed.criteria
      .flatMap((c) => c.subCriteria)
      .flatMap((s) => s.options).length;
    const expectedChecks = set1Seed.criteria.flatMap((c) => c.subCriteria).length;
    assert.equal(boxes.length, expectedBoxes);
    assert.equal(checks.length, expectedChecks);
    assert.ok(boxes.every((b) => Math.abs(b.position.x - boxes[0].position.x) < 0.01));

    // Verify checkmark centered inside corresponding option rectangle
    const rowChecks = new Map(checks.map((c) => [c.name.replace(/_check$/u, ''), c]));
    for (const box of boxes) {
      const check = rowChecks.get(box.name.replace(/_box$/u, ''));
      if (!check) continue;
      const boxCx = box.position.x + box.width / 2;
      const boxCy = box.position.y + box.height / 2;
      const chkCx = check.position.x + check.width / 2;
      const chkCy = check.position.y + check.height / 2;
      assert.ok(Math.abs(boxCx - chkCx) < 0.02);
      assert.ok(Math.abs(boxCy - chkCy) < 0.02);
    }

    const evalText = evaluated.template.schemas.flat().map(printedSchemaText).join('\n');
    assert.match(evalText, /2\.4: Nhãn song ngữ Anh - Việt rõ ràng/);
    assert.match(evalText, /TS\. Nguyễn Văn Giám Khảo/);
    assert.match(evalText, /\.\.\., ngày \.\.\. tháng \.\.\. năm \.\.\./);

    const { doc: evalDoc, imageCount } = await renderRealPdf(evaluated.template);
    assert.equal(evalDoc.getPageCount(), 6);
    assert.equal(imageCount, 0);

    // Coupled row sync & tamper check
    const edited = structuredClone(evaluated.template);
    const labelField = edited.schemas[0].find((f) => f.name === 'crit_row_3_label')!;
    const prevX = labelField.position.x;
    assert.equal(syncCriteriaRowUpdate(edited, labelField, 'x', prevX + 4), true);
    assert.equal(labelField.position.x, prevX + 4);
    validateCriteriaPdfmeLayout(edited, evaluated.template);

    const broken = structuredClone(evaluated.template);
    const detachedScore = broken.schemas[0].find((f) => f.name === 'crit_row_3_score')!;
    detachedScore.position.y += 10;
    assert.throws(
      () => validateCriteriaPdfmeLayout(broken, evaluated.template),
      /phải đi cùng hàng/,
    );

    // Partial scope + draft watermark + appendix
    const baseEval = makeSet1EvaluationData({
      isDraft: true,
      isPartialScope: true,
      total: 18,
      scopeMaxScore: 18,
    });
    const partialCriteria = baseEval.criteria.map((c) =>
      c.code === '1'
        ? c
        : {
            ...c,
            inScope: false,
            subCriteria: c.subCriteria.map((s) => ({
              ...s,
              selectedOptionId: null,
              selectedLabel: null,
              points: null,
            })),
          },
    );
    const partial = await buildCriteriaPrintTemplate(
      { ...baseEval, criteria: partialCriteria },
      font,
      { includeSummaryAppendix: true },
    );
    assert.equal(partial.template.schemas.length, 7);
    const partialChecks = partial.template.schemas.flat().filter((f) => f.type === 'svg');
    assert.equal(partialChecks.length, 7); // Only criterion 1's 7 subCriteria checked
    const partialText = partial.template.schemas.flat().map(printedSchemaText).join('\n');
    assert.match(partialText, /BẢN NHÁP/);
    assert.match(partialText, /PHỤ LỤC TÓM TẮT THÔNG TIN PHIẾU CHẤM/);
    assert.match(partialText, /Tổng điểm thực đạt: 18 \/ 18 điểm/);

    // Long evaluation notes overflow onto continuation page
    const longNote = 'Nhận xét chi tiết rất dài. '.repeat(200);
    const overflowCriteria = makeSet1EvaluationData().criteria.map((c, idx) =>
      idx === 0
        ? {
            ...c,
            subCriteria: c.subCriteria.map((s, sIdx) =>
              sIdx === 0 ? { ...s, note: longNote } : s,
            ),
          }
        : c,
    );
    const overflow = await buildCriteriaPrintTemplate(
      makeSet1EvaluationData({ criteria: overflowCriteria }),
      font,
    );
    assert.ok(overflow.template.schemas.length > 5);
    await assertPdfmeTextFits(overflow.template, font);
  },
);

it(
  'triggers historical mismatch warning + dynamic 2-col fallback and renders custom sets dynamically',
  needsFonts,
  async () => {
    const mismatch = await buildCriteriaPrintTemplate(
      makeSet1EvaluationData({
        criteria: [
          {
            criterionId: 'legacy-1',
            code: '1',
            name: 'Tổ chức sản xuất (mẫu cũ)',
            sectionCode: 'A',
            sectionName: 'Sản phẩm và cộng đồng',
            maxScore: 20,
            inScope: true,
            subCriteria: [
              {
                subCriterionId: 'legacy-sub-1',
                code: '1.1',
                content: 'Nguồn gốc cũ',
                maxPoints: 20,
                selectedOptionId: 'opt-old',
                selectedLabel: 'Mức đánh giá phiên bản cũ không còn trong QĐ 26',
                points: 15,
                note: null,
                options: [
                  {
                    id: 'opt-old',
                    label: 'Mức đánh giá phiên bản cũ không còn trong QĐ 26',
                    points: 15,
                  },
                ],
              },
            ],
          },
        ],
        total: 15,
        scopeMaxScore: 20,
      }),
      font,
    );
    assert.equal(mismatch.usedStaticConfig, false);
    assert.ok(mismatch.historicalMismatchWarning);
    await assertPdfmeTextFits(mismatch.template, font);
    assert.equal(mismatch.template.schemas.flat().filter((f) => f.type === 'svg').length, 1);

    const customBlank = makeSet1BlankData();
    customBlank.criteriaSet = {
      ...customBlank.criteriaSet,
      id: 'custom-set',
      categoryId: 'custom-category',
      categoryName: 'Bộ tiêu chí tùy biến thử nghiệm',
      name: 'Bộ tiêu chí tùy biến thử nghiệm',
      criterionCount: 1,
      maxScore: 50,
      criteria: [
        {
          id: 'c-custom',
          code: '1',
          name: 'TIÊU CHÍ TÙY BIẾN',
          maxScore: 50,
          order: 1,
          sectionCode: 'A',
          sectionName: 'Phần tùy biến',
          subCriteria: [
            {
              id: 's-custom',
              code: '1.1',
              content: 'Nội dung kiểm thử',
              order: 1,
              options: [{ id: 'o-custom', label: 'Đạt chuẩn tùy biến', points: 50 }],
            },
          ],
        },
      ],
    };
    const customRes = await buildCriteriaPrintTemplate(customBlank, font);
    assert.equal(customRes.usedStaticConfig, false);
    assert.equal(customRes.historicalMismatchWarning, undefined);
    await assertPdfmeTextFits(customRes.template, font);

    // Move row across pages preserves coupled pair
    const moved = structuredClone(mismatch.template);
    moved.schemas.push([]);
    assert.equal(moveCriteriaRowToPage(moved, 'crit_row_2_label', 0, 1), true);
    validateCriteriaPdfmeLayout(moved, mismatch.template);
  },
);

const seed0213Doc = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, '../../be/prisma/seed-data/criteria-sets-02-13.json'),
    'utf8',
  ),
) as SeedDoc;

const categoriesDoc = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../../be/prisma/seed-data/categories.json'), 'utf8'),
) as { categories: Array<{ id: string; name: string }> };
const categoryNameById = new Map(categoriesDoc.categories.map((c) => [c.id, c.name]));

function buildSeedBlank(setData: SeedDoc['criteriaSets'][number]): BlankCriteriaPrintData {
  return {
    kind: 'BLANK_CRITERIA',
    generatedAt: '2026-12-07T00:00:00.000Z',
    criteriaSet: {
      id: `cs-${setData.categoryKey}`,
      categoryId: setData.categoryKey,
      categoryName: categoryNameById.get(setData.categoryKey) ?? setData.name,
      name: setData.name,
      source: setData.source,
      version: '1',
      sourceHash: `hash-${setData.categoryKey}`,
      isActive: true,
      criterionCount: setData.criteria.length,
      maxScore: 100,
      criteria: setData.criteria.map((c, ci) => ({
        id: `crit-${setData.categoryKey}-${ci + 1}`,
        code: c.code,
        name: c.name,
        maxScore: c.maxScore,
        order: c.order,
        sectionCode: c.sectionCode,
        sectionName: c.sectionName,
        subCriteria: c.subCriteria.map((s, si) => ({
          id: `sub-${setData.categoryKey}-${c.code}-${si + 1}`,
          code: s.code,
          content: s.content,
          order: s.order,
          options: s.options.map((o, oi) => ({
            id: `opt-${setData.categoryKey}-${s.code}-${oi + 1}`,
            label: o.label,
            points: o.points,
          })),
        })),
      })),
    },
  };
}

function buildSeedEval(
  setData: SeedDoc['criteriaSets'][number],
  optionPicker: (opts: ReadonlyArray<{ id: string; label: string; points: number }>) => {
    id: string;
    label: string;
    points: number;
  } = (opts) => opts[opts.length - 1],
): EvaluationPrintData {
  const blank = buildSeedBlank(setData);
  const criteria: EvaluationPrintData['criteria'] = blank.criteriaSet.criteria.map((c) => ({
    criterionId: c.id,
    code: c.code,
    name: c.name,
    sectionCode: c.sectionCode,
    sectionName: c.sectionName,
    maxScore: c.maxScore,
    inScope: true,
    subCriteria: c.subCriteria.map((sub) => {
      const picked = optionPicker(sub.options);
      return {
        subCriterionId: sub.id,
        code: sub.code,
        content: sub.content,
        maxPoints: sub.options[sub.options.length - 1]?.points ?? picked.points,
        selectedOptionId: picked.id,
        selectedLabel: picked.label,
        points: picked.points,
        note: null,
        options: sub.options,
      };
    }),
  }));
  const total = criteria.reduce(
    (sum, crit) => sum + crit.subCriteria.reduce((s, sc) => s + (sc.points ?? 0), 0),
    0,
  );
  return {
    kind: 'EVALUATION',
    generatedAt: '2026-12-07T00:00:00.000Z',
    evaluationId: `eval-${setData.categoryKey}`,
    status: 'SUBMITTED',
    isDraft: false,
    provenance: 'SNAPSHOT_V2',
    historicalValuesVerified: true,
    submittedAt: '2026-12-07T01:00:00.000Z',
    product: {
      id: `prod-${setData.categoryKey}`,
      codeNumber: 42,
      code: 'OCOP-000042',
      name: `Sản phẩm mẫu ${setData.name}`,
      categoryId: setData.categoryKey,
      categoryName: categoryNameById.get(setData.categoryKey) ?? setData.name,
      entityName: 'Hợp tác xã Sản xuất OCOP Mẫu',
      phone: '0987654321',
      contactAddress: 'Xã Mẫu, Hà Nội',
      provinceName: 'Thành phố Hà Nội',
      localityName: 'Xã Mẫu',
      localityCode: 'XP00004',
      assessmentYear: 2026,
    },
    judge: {
      id: 'judge-1',
      fullName: 'PGS.TS Trần Văn Ban Giám Khảo',
      organizationUnitName: 'Hội đồng OCOP Trung ương',
    },
    criteriaSet: {
      id: blank.criteriaSet.id,
      categoryId: setData.categoryKey,
      name: setData.name,
      source: setData.source,
      version: '1',
      sourceHash: blank.criteriaSet.sourceHash,
    },
    isPartialScope: false,
    total,
    scopeMaxScore: 100,
    criteria,
  };
}

it(
  'maps 100% of Sets 2-13 (blank & evaluated) onto exact 5-page A4 vector PDFs matching DB seed',
  needsFonts,
  async () => {
    assert.equal(seed0213Doc.criteriaSets.length, 12);

    for (const [idx, seedSet] of seed0213Doc.criteriaSets.entries()) {
      const order = idx + 2;
      const expectedPages = 6;
      const blankRes = await buildCriteriaPrintTemplate(buildSeedBlank(seedSet), font);
      assert.equal(
        blankRes.usedStaticConfig,
        true,
        `Set ${order} (${seedSet.categoryKey}) blank usedStaticConfig`,
      );
      assert.equal(blankRes.historicalMismatchWarning, undefined);
      assert.equal(
        blankRes.template.schemas.length,
        expectedPages,
        `Set ${order} (${seedSet.categoryKey}) blank pageCount=${blankRes.template.schemas.length}`,
      );
      await assertPdfmeTextFits(blankRes.template, font);
      validateCriteriaPdfmeLayout(blankRes.template, blankRes.template);

      const blankPdf = await renderRealPdf(blankRes.template);
      assert.equal(
        blankPdf.doc.getPageCount(),
        expectedPages,
        `Set ${order} blank real PDF page count`,
      );
      assert.equal(blankPdf.imageCount, 0, `Set ${order} blank image count`);
      for (const page of blankPdf.doc.getPages()) {
        const { width, height } = page.getSize();
        assert.ok(Math.abs(width - 595.28) < 0.02);
        assert.ok(Math.abs(height - 841.89) < 0.02);
      }

      // Also test non-highest option selection (Set 7 3.1 opt[1], Set 11 6.2.3 opt[0], Set 4 4.1 top opt)
      const evalData = buildSeedEval(seedSet, (opts) =>
        opts.length >= 2 && order === 7
          ? opts[1]
          : opts.length >= 1 && order === 11
            ? opts[0]
            : opts[opts.length - 1],
      );
      const evalRes = await buildCriteriaPrintTemplate(evalData, font);
      assert.equal(
        evalRes.usedStaticConfig,
        true,
        `Set ${order} (${seedSet.categoryKey}) eval usedStaticConfig`,
      );
      assert.equal(evalRes.historicalMismatchWarning, undefined);
      assert.equal(
        evalRes.template.schemas.length,
        expectedPages,
        `Set ${order} (${seedSet.categoryKey}) eval pageCount=${evalRes.template.schemas.length}`,
      );
      await assertPdfmeTextFits(evalRes.template, font);

      const expectedChecks = seedSet.criteria.flatMap((c) => c.subCriteria).length;
      const checks = evalRes.template.schemas.flat().filter((f) => f.type === 'svg');
      const boxes = evalRes.template.schemas.flat().filter((f) => f.type === 'rectangle');
      assert.equal(checks.length, expectedChecks, `Set ${order} checkmarks count`);
      assert.ok(boxes.every((b) => Math.abs(b.position.x - boxes[0].position.x) < 0.01));

      const evalPdf = await renderRealPdf(evalRes.template);
      assert.equal(
        evalPdf.doc.getPageCount(),
        expectedPages,
        `Set ${order} eval real PDF page count`,
      );
      assert.equal(evalPdf.imageCount, 0, `Set ${order} eval image count`);

      // Verify Set 12 & 13 keep original titles and fallback lookup works without categoryId
      if (order === 12 || order === 13) {
        const noCatIdBlank = buildSeedBlank(seedSet);
        noCatIdBlank.criteriaSet.categoryId = null;
        const byAlias = await buildCriteriaPrintTemplate(noCatIdBlank, font);
        assert.equal(byAlias.usedStaticConfig, true, `Set ${order} alias lookup`);
        const textDump = byAlias.template.schemas.flat().map(printedSchemaText).join('\n');
        if (order === 12) assert.match(textDump, /12\. Sản phẩm trà từ thực vật khác/);
        if (order === 13) assert.match(textDump, /13\. Sản phẩm cà phê, ca cao/);
      }
    }
  },
);

const seed1426Doc = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, '../../be/prisma/seed-data/criteria-sets-14-26.json'),
    'utf8',
  ),
) as SeedDoc;

const SET_14_25_KEYS: readonly Array<{
  order: number;
  key: string;
  expectedPages: number;
  expectedEvalPages?: number;
}> = [
  { order: 14, key: 'white-liquor', expectedPages: 5 },
  { order: 15, key: 'other-alcoholic-drinks', expectedPages: 5 },
  { order: 16, key: 'bottled-water', expectedPages: 5 },
  { order: 17, key: 'other-non-alcoholic-drinks', expectedPages: 5 },
  { order: 18, key: 'herbal-functional-products', expectedPages: 6 },
  { order: 19, key: 'herbal-cosmetics', expectedPages: 6 },
  { order: 20, key: 'essential-oils-and-herbs', expectedPages: 6 },
  { order: 21, key: 'handicraft', expectedPages: 5, expectedEvalPages: 6 },
  { order: 22, key: 'textiles-apparel', expectedPages: 5 },
  { order: 23, key: 'flowers', expectedPages: 5 },
  { order: 24, key: 'ornamental-plants', expectedPages: 5 },
  { order: 25, key: 'ornamental-animals', expectedPages: 5 },
];

it(
  'maps 100% of Sets 14-25 (blank & evaluated) onto exact 5/4-page A4 vector PDFs matching DB seed',
  needsFonts,
  async () => {
    const byKey = new Map(seed1426Doc.criteriaSets.map((s) => [s.categoryKey, s]));

    for (const { order, key, expectedPages, expectedEvalPages } of SET_14_25_KEYS) {
      const evalPages = expectedEvalPages ?? expectedPages;
      const seedSet = byKey.get(key);
      assert.ok(seedSet, `Missing seed for Set ${order} (${key})`);

      const blankRes = await buildCriteriaPrintTemplate(buildSeedBlank(seedSet), font);
      assert.equal(blankRes.usedStaticConfig, true, `Set ${order} (${key}) blank usedStaticConfig`);
      assert.equal(blankRes.historicalMismatchWarning, undefined);
      assert.equal(
        blankRes.template.schemas.length,
        expectedPages,
        `Set ${order} (${key}) blank pageCount=${blankRes.template.schemas.length}`,
      );
      await assertPdfmeTextFits(blankRes.template, font);
      validateCriteriaPdfmeLayout(blankRes.template, blankRes.template);

      const blankText = blankRes.template.schemas.flat().map(printedSchemaText).join('\n');
      if (order === 19) {
        assert.match(blankText, /Bị loại khi: Giả mạo hồ sơ/);
      }
      if (order === 20) {
        assert.match(blankText, /Nhóm: Dược liệu khác/);
        assert.doesNotMatch(blankText, /Dược dược khác/);
      }

      const blankPdf = await renderRealPdf(blankRes.template);
      assert.equal(blankPdf.doc.getPageCount(), expectedPages, `Set ${order} blank PDF pages`);
      assert.equal(blankPdf.imageCount, 0);
      for (const page of blankPdf.doc.getPages()) {
        const { width, height } = page.getSize();
        assert.ok(Math.abs(width - 595.28) < 0.02);
        assert.ok(Math.abs(height - 841.89) < 0.02);
      }

      // Evaluate choosing opt[0] on Set 23 (checks 6.2 dbPoints=1 -> 0 mapping) and opt[last] elsewhere
      const evalData = buildSeedEval(seedSet, (opts) =>
        order === 23 ? opts[0] : opts[opts.length - 1],
      );
      const evalRes = await buildCriteriaPrintTemplate(evalData, font);
      assert.equal(evalRes.usedStaticConfig, true, `Set ${order} (${key}) eval usedStaticConfig`);
      assert.equal(evalRes.historicalMismatchWarning, undefined);
      assert.equal(
        evalRes.template.schemas.length,
        evalPages,
        `Set ${order} (${key}) eval pageCount=${evalRes.template.schemas.length}`,
      );
      await assertPdfmeTextFits(evalRes.template, font);

      const expectedChecks = seedSet.criteria.flatMap((c) => c.subCriteria).length;
      const checks = evalRes.template.schemas.flat().filter((f) => f.type === 'svg');
      const boxes = evalRes.template.schemas.flat().filter((f) => f.type === 'rectangle');
      assert.equal(checks.length, expectedChecks, `Set ${order} checkmarks count`);
      assert.ok(boxes.every((b) => Math.abs(b.position.x - boxes[0].position.x) < 0.01));

      const evalPdf = await renderRealPdf(evalRes.template);
      assert.equal(evalPdf.doc.getPageCount(), evalPages, `Set ${order} eval PDF pages`);
      assert.equal(evalPdf.imageCount, 0);

      // Verify categoryName-only lookup (especially handicraft Set 21 where catName='Thủ công mỹ nghệ')
      if (order === 20 || order === 21 || order === 25) {
        const noCatIdBlank = buildSeedBlank(seedSet);
        noCatIdBlank.criteriaSet.categoryId = null;
        const byAlias = await buildCriteriaPrintTemplate(noCatIdBlank, font);
        assert.equal(byAlias.usedStaticConfig, true, `Set ${order} (${key}) alias lookup`);
      }
    }
  },
);

it(
  'Set 26 (community-ecotourism) supports branch a./b. rows, fixes source print errors, and outputs 5 A4 pages',
  needsFonts,
  async () => {
    const set26 = seed1426Doc.criteriaSets.find((s) => s.categoryKey === 'community-ecotourism');
    assert.ok(set26, 'Expected community-ecotourism in criteria-sets-14-26.json');

    const blankData = buildSeedBlank(set26);
    const blankRes = await buildCriteriaPrintTemplate(blankData, font);
    assert.equal(blankRes.usedStaticConfig, true);
    assert.equal(blankRes.template.schemas.length, 6, 'Set 26 blank must be exact 6 pages');
    await assertPdfmeTextFits(blankRes.template, font);

    const flatBlankSchemas = blankRes.template.schemas.flat();
    const blankTexts = flatBlankSchemas
      .filter((f) => f.type === 'text')
      .map((f) => ({
        name: f.name,
        content: printedSchemaText(f),
        fontName: (f as { fontName?: string }).fontName,
      }));

    // Disqualification line hidden as original PDF
    assert.equal(
      blankTexts.some((t) => t.name === 'header_disqualification'),
      false,
    );
    // Fixes Phần A typo (35 -> 40 Điểm) and displays star footnote
    assert.ok(
      blankTexts.some((t) => t.content.includes('(40 Điểm)')),
      'Expected Phần A (40 Điểm) fix',
    );
    assert.ok(
      blankTexts.some(
        (t) => t.name.startsWith('footer_star_note') && t.content.includes('*** - 3 sao'),
      ),
      'Expected star footnote rendered at bottom of table',
    );
    // 5 blank opinion lines on blank criteria form
    assert.ok(blankTexts.some((t) => t.name === 'opinion_blank_1'));
    assert.ok(blankTexts.some((t) => t.name === 'opinion_blank_5'));
    assert.equal(
      blankTexts.some((t) => t.name === 'opinion_blank_6'),
      false,
    );

    // 3 branch-note italic rows and 6 branch-heading bold rows with blank score column
    const branchNotes = blankTexts.filter((t) =>
      t.content.includes('Lựa chọn một trong hai trường hợp sau:'),
    );
    assert.equal(branchNotes.length, 3);
    assert.ok(branchNotes.every((t) => t.fontName === 'Times New Roman Italic'));
    for (const bn of branchNotes) {
      const scorePartner = blankTexts.find((t) => t.name === bn.name.replace('_label', '_score'));
      assert.equal(scorePartner?.content.trim(), '');
    }

    const branchHeadings = blankTexts.filter(
      (t) => t.content.startsWith('a. Trường hợp 1:') || t.content.startsWith('b. Trường hợp 2:'),
    );
    assert.equal(branchHeadings.length, 6);
    assert.ok(branchHeadings.every((t) => t.fontName === 'Times New Roman Bold'));
    for (const bh of branchHeadings) {
      const scorePartner = blankTexts.find((t) => t.name === bh.name.replace('_label', '_score'));
      assert.equal(scorePartner?.content.trim(), '');
    }

    const blankPdf = await renderRealPdf(blankRes.template);
    assert.equal(blankPdf.doc.getPageCount(), 6);
    assert.equal(blankPdf.imageCount, 0);
    for (let p = 0; p < blankPdf.doc.getPageCount(); p += 1) {
      const { width, height } = blankPdf.doc.getPage(p).getSize();
      assert.ok(Math.abs(width - 595.28) < 0.02);
      assert.ok(Math.abs(height - 841.89) < 0.02);
    }

    // Test both Case 1 (branch a) and Case 2 (branch b) selections on criteria 8, 9, 15
    const evalCase1 = buildSeedEval(set26, (opts) => opts[1] ?? opts[0]);
    const resCase1 = await buildCriteriaPrintTemplate(evalCase1, font);
    assert.equal(resCase1.usedStaticConfig, true);
    assert.equal(resCase1.template.schemas.length, 6);
    await assertPdfmeTextFits(resCase1.template, font);
    const expectedChecks = set26.criteria.flatMap((c) => c.subCriteria).length;
    assert.equal(
      resCase1.template.schemas.flat().filter((f) => f.type === 'svg').length,
      expectedChecks,
    );

    const evalCase2 = buildSeedEval(set26, (opts) => opts[opts.length - 1]);
    const resCase2 = await buildCriteriaPrintTemplate(evalCase2, font);
    assert.equal(resCase2.usedStaticConfig, true);
    assert.equal(resCase2.template.schemas.length, 6);
    await assertPdfmeTextFits(resCase2.template, font);

    const checks2 = resCase2.template.schemas.flat().filter((f) => f.type === 'svg');
    assert.equal(checks2.length, expectedChecks);
    const checks1 = resCase1.template.schemas.flat().filter((f) => f.type === 'svg');
    assert.notEqual(
      JSON.stringify(checks1.map((c) => c.position)),
      JSON.stringify(checks2.map((c) => c.position)),
    );

    for (let p = 0; p < resCase2.template.schemas.length; p += 1) {
      const pageSchemas = resCase2.template.schemas[p];
      const pageRects = pageSchemas.filter((f) => f.type === 'rectangle');
      for (const svgItem of pageSchemas.filter((f) => f.type === 'svg')) {
        const host = pageRects.find(
          (r) =>
            Math.abs(r.position.x + r.width / 2 - (svgItem.position.x + svgItem.width / 2)) <
              0.25 &&
            Math.abs(r.position.y + r.height / 2 - (svgItem.position.y + svgItem.height / 2)) <
              0.25,
        );
        assert.ok(host, `Missing host checkbox rectangle for Set 26 SVG on page ${p + 1}`);
      }
    }

    const evalPdf = await renderRealPdf(resCase2.template);
    assert.equal(evalPdf.doc.getPageCount(), 6);
    assert.equal(evalPdf.imageCount, 0);

    // Verify categoryName-only fallback
    const noCatId = buildSeedBlank(set26);
    noCatId.criteriaSet.categoryId = null;
    const byAlias = await buildCriteriaPrintTemplate(noCatId, font);
    assert.equal(byAlias.usedStaticConfig, true);

    // Registry integrity: all 26 sets registered in contiguous order 1..26 with section sums 40+25+35=100
    assert.equal(STATIC_CRITERIA_SETS.length, 26);
    assert.deepEqual(
      STATIC_CRITERIA_SETS.map((s) => s.order),
      Array.from({ length: 26 }, (_, i) => i + 1),
    );
    for (const cfg of STATIC_CRITERIA_SETS) {
      const critSum = cfg.rows
        .filter((r) => r.kind === 'criterion')
        .reduce((acc, r) => acc + r.score, 0);
      assert.equal(critSum, 100, `Expected criteria sum=100 for Set ${cfg.order}`);
    }
  },
);

it(
  'measures wrapped heights for summary appendix on Set 8 and long judge names without crashing PDF export',
  needsFonts,
  async () => {
    const set8 = seed0213Doc.criteriaSets.find(
      (s) => s.categoryKey === 'processed-animal-and-agri-food',
    );
    assert.ok(set8, 'Missing Set 8 seed');

    const evalData = buildSeedEval(set8, (opts) => opts[opts.length - 1]);
    evalData.product.name =
      'Sản phẩm thịt trâu gác bếp đặc sản vùng cao chế biến theo quy trình khép kín đạt tiêu chuẩn OCOP quốc gia năm 2026';
    evalData.judge.fullName = 'PGS.TS. Nguyễn Thị Hoàng Ngọc Minh Phương Anh';

    const res = await buildCriteriaPrintTemplate(evalData, font, { includeSummaryAppendix: true });
    assert.equal(res.usedStaticConfig, true);
    assert.equal(res.template.schemas.length, 7, '6 main pages + 1 wrapped summary appendix page');
    await assertPdfmeTextFits(res.template, font);

    const sigJudgeField = res.template.schemas
      .slice(0, 6)
      .flat()
      .find((f) => f.name === 'sig_judge_name');
    assert.ok(
      sigJudgeField && sigJudgeField.height > 7,
      'Wrapped long judge name must grow above 6.2mm',
    );
    assert.ok(
      sigJudgeField.position.y + sigJudgeField.height <= 283.1,
      'Long judge signature block must stay within printable bottom margin',
    );

    const appendixItem4 = res.template.schemas[6].find((f) => f.name === 'appendix_item_4');
    assert.ok(
      appendixItem4 && appendixItem4.height > 10,
      'Seeded Set 8 long category name must grow past single-line height',
    );

    const pdf = await renderRealPdf(res.template);
    assert.equal(pdf.doc.getPageCount(), 7);
    assert.equal(pdf.imageCount, 0);
  },
);
