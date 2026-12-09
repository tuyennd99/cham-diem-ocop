import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'node:test';
import { PRODUCT_REGISTRATION_TYPE, type RegistrationPrintData } from '@ocop/shared';
import type { Font, Template } from '@pdfme/common';
import { generate } from '@pdfme/generator';
import { PDFDocument, PDFName } from '@pdfme/pdf-lib';
import { image, line, rectangle, svg, text } from '@pdfme/schemas';
import { ADMINISTRATIVE_PROVINCES } from '../src/lib/administrative-divisions';
import {
  applyRegistrationManagementLevel,
  assertRegistrationTextFits,
  buildRegistrationPdfInputs,
  buildRegistrationTemplate,
  mergeRegistrationAppendices,
  validateRegistrationLayout,
} from '../src/lib/registration-pdfme';
import blank from '../src/lib/registration-pdfme-template.json' with { type: 'json' };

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
const fixture: RegistrationPrintData = {
  kind: 'REGISTRATION',
  generatedAt: '2026-12-06T00:00:00.000Z',
  isDraft: false,
  hasSubmissionSnapshot: true,
  product: {
    id: 'synthetic-product',
    codeNumber: 123,
    name: 'Rau xanh giả lập',
    description: null,
    status: 'SUBMITTED',
    submittedAt: '2026-12-06T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  registrant: {
    id: 'synthetic-owner',
    fullName: 'Tên tài khoản khác tên đại diện',
    email: 'account@example.invalid',
    phone: null,
  },
  category: {
    id: 'synthetic-category',
    name: 'Rau',
    classification: ['Thực phẩm', 'Rau củ quả', 'Rau tươi'],
  },
  locality: {
    id: 'synthetic-locality',
    code: '12345',
    name: 'Xã khác trong hệ thống',
    provinceName: 'Tỉnh khác trong hệ thống',
  },
  formData: {
    entityName: 'Hợp tác xã Giả Lập',
    representativeName: 'Nguyễn Minh An',
    representativeTitle: 'Giám đốc',
    contactAddress: 'Xã Giả Lập',
    provinceName: 'Tỉnh Giả Lập',
    assessmentYear: 2026,
    phone: '0000000000',
    email: 'synthetic@example.invalid',
    sampleQuantity: 0,
    registrationType: PRODUCT_REGISTRATION_TYPE.FIRST,
    declarationAccepted: true,
  },
  attachments: [],
};
const find = (template: Template, name: string) =>
  template.schemas.flat().find((field) => field.name === name)!;
const printed = (template: Template) =>
  template.schemas
    .flat()
    .filter((field) => field.type === 'text')
    .map((field) => field.content ?? '')
    .join('\n');
const base = () => structuredClone(blank) as unknown as Template;
let ordinaryPromise: Promise<Template>;
const ordinary = () => (ordinaryPromise ??= buildRegistrationTemplate(fixture, font));
const needsFonts = {
  skip: fontsAvailable ? false : 'Cần bộ phông Windows để kiểm tra số đo chữ thực.',
};

it('accepts geometry, typefaces, spacing, blank pages and page moves while locking content', () => {
  const baseline = base();
  const edited = structuredClone(baseline);
  const heading = find(edited, 'national_title');
  heading.position = { x: 10, y: 10 };
  heading.width = 180;
  heading.height = 10;
  heading.fontSize = 14;
  heading.fontName = 'Times New Roman Italic';
  heading.lineHeight = 1.2;
  heading.characterSpacing = 0.2;
  const moved = edited.schemas[0].splice(0, 1)[0];
  edited.schemas.push([moved], []);
  const validated = validateRegistrationLayout(edited, baseline);
  assert.deepEqual(validated, edited);
  assert.notEqual(validated, edited);
  assert.deepEqual(validateRegistrationLayout(baseline, baseline), baseline);
  assert.equal(baseline.pdfmeVersion, '6.2.8');
});

it('rejects changed text, identities, deletion, duplicates, image changes and out-of-page content', () => {
  const baseline = base();
  for (const patch of [
    { content: 'Sửa dữ liệu' },
    { readOnly: false },
    { type: 'image' },
    { name: 'new-name' },
    { fontColor: '#ffffff' },
    { opacity: 0 },
    { rotate: 90 },
    { padding: 100 },
    { unknown: undefined },
    { fontSize: 1 },
    { fontName: 'Helvetica' },
    { height: 0.01 },
    { width: 0.1 },
    { position: { x: 209, y: 0 } },
    { position: { x: NaN, y: 0 } },
    { characterSpacing: -1 },
    { lineHeight: 0 },
  ]) {
    const edited = structuredClone(baseline);
    Object.assign(find(edited, 'national_title'), patch);
    assert.throws(() => validateRegistrationLayout(edited, baseline));
  }
  const removed = structuredClone(baseline);
  removed.schemas[0].pop();
  assert.throws(() => validateRegistrationLayout(removed, baseline), /xóa/);
  const duplicated = structuredClone(baseline);
  duplicated.schemas[1].push(structuredClone(duplicated.schemas[0][0]));
  assert.throws(() => validateRegistrationLayout(duplicated, baseline), /nhân đôi/);
  const tooManyPages = structuredClone(baseline);
  tooManyPages.schemas.push(...Array.from({ length: 49 }, () => []));
  assert.throws(() => validateRegistrationLayout(tooManyPages, baseline), /50/);
  for (const candidate of [
    null,
    {},
    { ...baseline, basePdf: { width: 211, height: 297, padding: [0, 0, 0, 0] } },
    { ...baseline, schemas: [] },
  ])
    assert.throws(() => validateRegistrationLayout(candidate, baseline));
});

it(
  'fills snapshot values in bold beside regular labels, removes footnote and keeps page 2 blank receipts',
  needsFonts,
  async () => {
    const template = await ordinary();
    assert.equal(template.schemas.length, 2);
    assert.deepEqual(template.basePdf, { width: 210, height: 297, padding: [0, 0, 0, 0] });
    const contents = printed(template);
    for (const value of [
      '2. Tên sản phẩm:',
      'Rau xanh giả lập',
      'Hợp tác xã Giả Lập',
      'Nguyễn Minh An',
      'Tỉnh Giả Lập',
      '2026',
      'Thực phẩm · Rau củ quả · Rau tươi',
      '- Sản phẩm mẫu (số lượng):',
      '0',
    ])
      assert.ok(contents.includes(value), value);
    for (const boldField of [
      'unit_name',
      'representative_name',
      'representative_title',
      'contact_address',
      'phone',
      'email',
      'product_name',
      'classification_continuation',
      'sample_quantity',
    ]) {
      assert.equal(find(template, boldField).fontName, 'Times New Roman Bold', boldField);
      assert.equal(find(template, boldField).readOnly, true, boldField);
    }
    assert.ok(template.schemas.flat().every((field) => field.readOnly));
    assert.equal(find(template, 'page_number_2'), undefined);
    assert.equal(find(template, 'page_number_3'), undefined);
    for (const regularLabel of [
      'unit_name_label',
      'representative_name_label',
      'product_name_label',
      'classification_label',
      'sample_quantity_label',
    ]) {
      assert.equal(find(template, regularLabel).fontName, 'Times New Roman', regularLabel);
    }
    assert.equal(find(template, 'footnote'), undefined);
    assert.equal(find(template, 'footnote_rule'), undefined);
    assert.equal(find(template, 'footnote_marker'), undefined);
    assert.equal(find(template, 'classification_note_number'), undefined);
    assert.equal(find(template, 'declaration_1'), undefined);
    const declaration = find(template, 'declaration');
    assert.equal(declaration.alignment, 'justify');
    assert.equal(declaration.position.x, 20);
    assert.equal(declaration.width, 170);
    assert.equal(find(template, 'section_1').position.x, 20);
    assert.equal(find(template, 'classification_continuation').position.x, 20);
    assert.equal(find(template, 'classification_continuation').width, 170);
    assert.ok(
      !contents.includes(
        'Theo Phụ lục I về Danh mục phân loại sản phẩm tham gia đánh giá, phân hạng sản phẩm OCOP.',
      ),
    );
    const classificationField = find(template, 'classification_continuation');
    const registrationLabel = find(template, 'registration_label');
    assert.ok(
      classificationField.position.y + classificationField.height <= registrationLabel.position.y,
      'classification_continuation must not overlap registration_label',
    );
    assert.equal(find(template, 'form_region').content, 'của tỉnh Tỉnh Giả Lập năm 2026');
    assert.ok(!contents.includes(fixture.registrant.fullName));
    assert.ok(!contents.includes(fixture.locality!.provinceName));
    assert.ok(!contents.includes('OCOP-000123'));
    assert.equal(find(template, 'commune_heading').content, 'DÀNH CHO ỦY BAN NHÂN DÂN CẤP XÃ');
    assert.equal(find(template, 'province_heading'), undefined);
    const provinceTemplate = await buildRegistrationTemplate(fixture, font, {
      managementLevel: 'PROVINCE',
    });
    assert.equal(
      find(provinceTemplate, 'province_heading').content,
      'DÀNH CHO CƠ QUAN QUẢN LÝ OCOP CẤP TỈNH',
    );
    assert.equal(find(provinceTemplate, 'province_heading').position.y, 33.44);
    assert.equal(find(provinceTemplate, 'commune_heading'), undefined);
    await assertRegistrationTextFits(provinceTemplate, font);
    for (const name of [
      'signature_date',
      'representative_signature_title',
      'representative_signature_note',
    ])
      assert.equal(find(template, name).content, find(base(), name).content);
    assert.ok(template.schemas.flat().every((field) => field.type !== 'image'));
    await assertRegistrationTextFits(template, font);
  },
);

it(
  'marks exactly the selected registration checkbox, no mark when absent, missing fields stay dotted and draft mark only on drafts',
  needsFonts,
  async () => {
    const boxes = {
      FIRST: 'registration_first_box',
      UPGRADE: 'registration_upgrade_box',
      REASSESSMENT: 'registration_reassessment_box',
    };
    for (const registrationType of [...Object.values(PRODUCT_REGISTRATION_TYPE), undefined]) {
      const data = structuredClone(fixture);
      data.formData.registrationType = registrationType;
      const template = await buildRegistrationTemplate(data, font);
      const marks = template.schemas
        .flat()
        .filter((field) => field.name === 'registration_selected_mark');
      assert.equal(marks.length, registrationType ? 1 : 0);
      if (registrationType) {
        const box = find(template, boxes[registrationType]);
        assert.equal(marks[0].type, 'svg');
        assert.ok(String(marks[0].content).includes('<svg'));
        assert.ok(marks[0].position.x >= box.position.x);
        assert.ok(marks[0].position.y >= box.position.y);
        assert.ok(marks[0].position.x + marks[0].width <= box.position.x + box.width);
      }
    }
    const missing = structuredClone(fixture);
    missing.isDraft = true;
    missing.formData = {};
    const template = await buildRegistrationTemplate(missing, font);
    assert.equal(find(template, 'draft_mark').content, 'BẢN NHÁP');
    assert.equal(find(template, 'email').fontName, 'Times New Roman');
    assert.ok(find(template, 'email').content!.startsWith('Email:...'));
    assert.ok(!find(template, 'form_region').content!.includes(fixture.locality!.provinceName));
    assert.ok(!printed(template).includes(fixture.registrant.email));
  },
);

it(
  'renders long Mục 3 categories and long unit/address values directly in bold on page 1 without Xem phụ lục',
  needsFonts,
  async () => {
    const data = structuredClone(fixture);
    data.formData.entityName =
      'Hợp tác xã Nông nghiệp và Dịch vụ Tổng hợp Chế biến Đặc sản Vùng cao Tỉnh Cao Bằng';
    data.formData.contactAddress =
      'Số 128, Đường Hoàng Đình Giong, Phường Hợp Giang, Thành phố Cao Bằng, Tỉnh Cao Bằng';
    data.category.classification = [
      'SẢN PHẨM THỰC PHẨM',
      'Thực phẩm chế biến',
      'Chế biến từ thịt, thủy sản, trứng, sữa, các sản phẩm từ mật ong, mật khác và nông sản thực phẩm khác',
    ];
    const template = await buildRegistrationTemplate(data, font);
    assert.equal(template.schemas.length, 2);
    const contents = printed(template);
    assert.ok(!contents.includes('Xem phụ lục'));
    assert.equal(find(template, 'unit_name').content, data.formData.entityName);
    assert.equal(find(template, 'unit_name').fontName, 'Times New Roman Bold');
    assert.equal(find(template, 'contact_address').content, data.formData.contactAddress);
    assert.equal(
      find(template, 'classification_continuation').content,
      data.category.classification.join(' · '),
    );
    assert.equal(find(template, 'classification_continuation').fontName, 'Times New Roman Bold');
    const cls = find(template, 'classification_continuation');
    const reg = find(template, 'registration_label');
    const box = find(template, 'registration_first_box');
    const mark = find(template, 'registration_selected_mark');
    assert.ok(cls.position.y + cls.height <= reg.position.y);
    assert.ok(mark.position.y >= box.position.y && mark.position.y <= box.position.y + box.height);
    assert.deepEqual(template.schemas[1], (await ordinary()).schemas[1]);
    await assertRegistrationTextFits(template, font);
  },
);

it(
  'includes only requested internal-code and authorized attachment appendices and blocks remote image URLs',
  needsFonts,
  async () => {
    const data = structuredClone(fixture);
    data.product.codeFromCurrentProduct = true;
    data.attachments = [
      { id: 'synthetic-image', fileName: 'ảnh-giả-lập.png', type: 'IMAGE' },
      { id: 'synthetic-evidence', fileName: 'minh-chứng-giả-lập.pdf', type: 'EVIDENCE' },
    ];
    const png =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jkbsAAAAASUVORK5CYII=';
    const template = await buildRegistrationTemplate(data, font, {
      includeAttachments: true,
      includeInternalCode: true,
      images: [{ id: 'synthetic-image', data: png }],
    });
    const contents = printed(template);
    assert.ok(contents.includes('Mã hồ sơ hiện tại'));
    assert.ok(contents.includes('OCOP-000123'));
    assert.ok(contents.includes(data.attachments[1].fileName));
    assert.equal(template.schemas.flat().filter((field) => field.type === 'image').length, 1);
    const changed = structuredClone(template);
    changed.schemas.flat().find((field) => field.type === 'image')!.content =
      'https://example.invalid/private.png';
    assert.throws(() => validateRegistrationLayout(changed, template));
    for (const selected of [
      { id: 'synthetic-image', data: 'https://example.invalid/remote.png' },
      { id: 'not-in-print-data', data: png },
      { id: 'synthetic-evidence', data: png },
    ])
      await assert.rejects(
        () =>
          buildRegistrationTemplate(data, font, { includeAttachments: true, images: [selected] }),
        /cấp quyền/,
      );
    await assertRegistrationTextFits(template, font);
  },
);

it(
  'rejects a narrow edited text block using actual font metrics and exports locked fields to true A4 vector PDF',
  needsFonts,
  async () => {
    const template = await ordinary();
    const narrow = structuredClone(template);
    find(narrow, 'unit_name').width = 20;
    validateRegistrationLayout(narrow, template);
    await assert.rejects(() => assertRegistrationTextFits(narrow, font), /thiếu chỗ/);
    const bytes = await generate({
      template,
      inputs: [buildRegistrationPdfInputs(template)],
      options: { font },
      plugins: { text, line, rectangle, image, svg },
    });
    const pdf = await PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(), 2);
    const embeddedImages = pdf.context
      .enumerateIndirectObjects()
      .filter(
        ([, value]) =>
          (value as { dict?: { get?: (k: unknown) => unknown } }).dict
            ?.get?.(PDFName.of('Subtype'))
            ?.toString() === '/Image',
      );
    assert.equal(embeddedImages.length, 0);
    for (const page of pdf.getPages()) {
      assert.ok(Math.abs(page.getWidth() - (210 * 72) / 25.4) < 0.02);
      assert.ok(Math.abs(page.getHeight() - (297 * 72) / 25.4) < 0.02);
    }
  },
);

it(
  'keeps all 34 administrative provinces on 1 line of form_region without overflowing',
  needsFonts,
  async () => {
    for (const province of ADMINISTRATIVE_PROVINCES) {
      const data = structuredClone(fixture);
      data.formData.provinceName = province.name_with_type;
      const template = await buildRegistrationTemplate(data, font);
      assert.equal(template.schemas.length, 2, province.name_with_type);
      const region = find(template, 'form_region').content ?? '';
      assert.equal(region, `của tỉnh ${province.name_with_type} năm 2026`, province.name_with_type);
      await assertRegistrationTextFits(template, font);
    }
  },
);

it(
  'preserves edited layout across appendix toggles and swaps page 2 management level',
  needsFonts,
  async () => {
    const edited = structuredClone(await ordinary());
    find(edited, 'national_title').position = { x: 18, y: 22 };
    const swapped = applyRegistrationManagementLevel(edited, 'PROVINCE');
    assert.deepEqual(find(swapped, 'national_title').position, { x: 18, y: 22 });
    assert.equal(find(swapped, 'commune_heading'), undefined);
    assert.equal(find(swapped, 'province_heading').position.y, 33.44);
    const nextBaseline = await buildRegistrationTemplate(fixture, font, {
      includeInternalCode: true,
      managementLevel: 'PROVINCE',
    });
    const merged = mergeRegistrationAppendices(edited, nextBaseline);
    assert.equal(merged.schemas.length, 3);
    assert.deepEqual(find(merged, 'national_title').position, { x: 18, y: 22 });
    assert.equal(find(merged, 'commune_heading'), undefined);
    assert.equal(
      find(merged, 'province_heading').content,
      'DÀNH CHO CƠ QUAN QUẢN LÝ OCOP CẤP TỈNH',
    );
  },
);
