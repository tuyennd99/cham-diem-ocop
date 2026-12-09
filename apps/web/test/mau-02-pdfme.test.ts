import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'node:test';
import type { RegistrationPrintData } from '@ocop/shared';
import type { Font, Template } from '@pdfme/common';
import { generate } from '@pdfme/generator';
import { PDFDocument, PDFName } from '@pdfme/pdf-lib';
import { line, rectangle, svg, text } from '@pdfme/schemas';
import { parseAdminProductPrintSearch } from '../src/lib/admin-search';
import { buildMau02Template } from '../src/lib/mau-02-pdfme';
import {
  assertPdfmeTextFits,
  buildPdfmeInputs,
  printedSchemaText,
  validateA4PdfmeLayout,
} from '../src/lib/pdfme-a4';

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

const fixture: RegistrationPrintData = {
  kind: 'REGISTRATION',
  generatedAt: '2026-12-07T00:00:00.000Z',
  isDraft: false,
  hasSubmissionSnapshot: true,
  product: {
    id: 'synthetic-mau02-product',
    codeNumber: 123,
    name: 'Rau xanh giả lập',
    description: 'Sản phẩm đạt tiêu chuẩn VietGAP, đóng gói túi lưới 500 g.',
    status: 'SUBMITTED',
    submittedAt: '2026-12-07T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  registrant: {
    id: 'synthetic-owner',
    fullName: 'Tài khoản khác đại diện',
    email: 'account@example.invalid',
    phone: '0999999999',
  },
  category: {
    id: 'synthetic-category',
    name: 'Rau, củ, quả, hạt tươi',
    classification: ['Thực phẩm', 'Rau củ quả', 'Rau, củ, quả, hạt tươi'],
  },
  locality: {
    id: 'synthetic-locality',
    code: 'XP00004',
    name: 'Xã Ba Vì',
    provinceName: 'Thành phố Hà Nội',
  },
  formData: {
    entityName: 'Hợp tác xã Giả Lập',
    representativeName: 'Nguyễn Minh An',
    representativeTitle: 'Giám đốc',
    contactAddress: 'Thôn 1, Xã Ba Vì, Thành phố Hà Nội',
    provinceName: 'Thành phố Hà Nội',
    localityName: 'Xã Ba Vì',
    localityCode: 'XP00004',
    assessmentYear: 2026,
    phone: '0900000001',
    email: 'synthetic@example.invalid',
    sampleQuantity: 2,
    declarationAccepted: true,
  },
  attachments: [],
};

const find = (template: Template, name: string) =>
  template.schemas.flat().find((field) => field.name === name);

const allText = (template: Template) =>
  template.schemas
    .flat()
    .filter((field) => field.type === 'text')
    .map((field) => printedSchemaText(field))
    .join('\n');

it('parses mau-02 in registration print search', () => {
  assert.equal(parseAdminProductPrintSearch({ form: 'mau-02' }).form, 'mau-02');
});

it(
  'builds exact 3-page A4 Mẫu số 02 vector PDF with Parts I–IV, 15 evidence rows, repeated header on page 3, bold fields, and SVG/vector checkboxes',
  needsFonts,
  async () => {
    const template = await buildMau02Template(fixture, font);
    assert.equal(template.schemas.length, 3);
    assert.deepEqual(template.basePdf, { width: 210, height: 297, padding: [0, 0, 0, 0] });
    assert.ok(template.schemas.flat().every((field) => field.readOnly));
    await assertPdfmeTextFits(template, font);

    const textJoined = allText(template).replace(/\s+/gu, ' ');
    assert.ok(!textJoined.includes('Mẫu số 02: Báo cáo tự đánh giá về sản phẩm'));
    for (const expected of [
      'BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM',
      '(Dành cho chủ thể có sản phẩm đăng ký)',
      'Phần I',
      'THÔNG TIN CHUNG',
      '1. Tên chủ thể:',
      'Hợp tác xã Giả Lập',
      '2. Loại hình tổ chức:',
      '3. Địa chỉ:',
      'Thôn 1, Xã Ba Vì, Thành phố Hà Nội',
      '4. Điện thoại:',
      '0900000001',
      'Email:',
      'synthetic@example.invalid',
      '- Họ tên:',
      'Nguyễn Minh An',
      'Rau xanh giả lập',
      'Sản phẩm đạt tiêu chuẩn VietGAP, đóng gói túi lưới 500 g.',
      'a) Giấy đăng ký kinh doanh:',
      'b) Đã công bố chất lượng sản phẩm theo quy định:',
      'c) Đã có các điều kiện sản xuất theo quy định:',
      '(đối với các sản phẩm bắt buộc theo quy định)',
      'd) Đã có đăng ký sở hữu trí tuệ:',
      '+ Bằng độc quyền kiểu dáng công nghiệp:',
      '+ Giấy chứng nhận bản quyền tác giả',
      '+ Khác (ghi rõ):',
      '8. Lịch sử hình thành của chủ thể',
      '9. Cơ cấu tổ chức của chủ thể:',
      'Phần II',
      'KẾT QUẢ THỰC HIỆN PHƯƠNG ÁN SẢN XUẤT KINH DOANH',
      'Phần III',
      'ĐÁNH GIÁ KẾT QUẢ THỰC HIỆN THEO BỘ TIÊU CHÍ SẢN PHẨM OCOP',
      'Giấy đăng ký kinh doanh',
      'Giải thưởng của sản phẩm, bình chọn của các tổ chức uy tín trong nước và quốc tế…',
      'Đối với sản phẩm đăng ký đánh giá, phân hạng lại:',
      'Phần IV',
      'KẾ HOẠCH SẢN XUẤT, KINH DOANH',
      'ĐẠI DIỆN THEO PHÁP LUẬT CỦA CƠ SỞ',
      '(Ký, họ tên, đóng dấu)',
    ]) {
      assert.ok(textJoined.includes(expected), `Missing expected text: ${expected}`);
    }

    // Never leak account phone/email when checking form fields
    assert.ok(!textJoined.includes(fixture.registrant.email));
    assert.ok(!textJoined.includes(fixture.registrant.phone!));
    assert.equal(find(template, 'draft_mark'), undefined);

    // Bold fields
    for (const boldField of [
      'entity_name',
      'contact_address',
      'phone',
      'email',
      'representative_name',
      'product_name',
    ]) {
      assert.equal(find(template, boldField)?.fontName, 'Times New Roman Bold', boldField);
    }

    // 15 evidence rows + repeated header on page 3
    for (let i = 1; i <= 15; i++) {
      assert.ok(find(template, `tbl_r${i}_content`), `Missing table row ${i}`);
    }
    assert.ok(find(template, 'p2_h_tt'));
    assert.ok(find(template, 'p3_h_tt'));
    assert.ok(template.schemas[1].some((f) => f.name === 'p2_h_tt'));
    assert.ok(template.schemas[2].some((f) => f.name === 'p3_h_tt'));

    // Vector boxes & SVG checkmark
    const boxes = template.schemas.flat().filter((f) => f.type === 'rectangle');
    assert.equal(boxes.length, 11);
    assert.equal(template.schemas.flat().filter((f) => f.type === 'svg').length, 1);

    // Export real 3-page A4 vector PDF
    const bytes = await generate({
      template,
      inputs: [buildPdfmeInputs(template)],
      options: { font },
      plugins: { text, line, rectangle, svg },
    });
    const pdf = await PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(), 3);
    for (const page of pdf.getPages()) {
      assert.ok(Math.abs(page.getWidth() - (210 * 72) / 25.4) < 0.02);
      assert.ok(Math.abs(page.getHeight() - (297 * 72) / 25.4) < 0.02);
    }
    const images = pdf.context
      .enumerateIndirectObjects()
      .filter(
        ([, value]) =>
          (value as { dict?: { get?: (k: unknown) => unknown } }).dict
            ?.get?.(PDFName.of('Subtype'))
            ?.toString() === '/Image',
      );
    assert.equal(images.length, 0);

    // Locked-content validation
    const tampered = structuredClone(template);
    find(tampered, 'entity_name')!.content = 'Sửa trái phép';
    assert.throws(() => validateA4PdfmeLayout(tampered, template), /khóa/);
  },
);

it(
  'keeps dotted blanks when fields are missing, stamps BẢN NHÁP on drafts, and routes 10,000-char description to continuation pages without losing text',
  needsFonts,
  async () => {
    const empty = structuredClone(fixture);
    empty.isDraft = true;
    empty.product.name = '';
    empty.product.description = null;
    empty.formData = {};
    const emptyTemplate = await buildMau02Template(empty, font);
    assert.equal(emptyTemplate.schemas.length, 3);
    assert.equal(find(emptyTemplate, 'draft_mark')?.content, 'BẢN NHÁP');
    assert.ok(!allText(emptyTemplate).includes(empty.registrant.email));
    await assertPdfmeTextFits(emptyTemplate, font);

    const longDesc = Array.from(
      { length: 120 },
      (_, idx) =>
        `Đoạn ${idx + 1}: Quy trình sản xuất nông sản hữu cơ khép kín bảo đảm an toàn thực phẩm và truy xuất nguồn gốc rõ ràng.`,
    ).join(' ');
    assert.ok(longDesc.length >= 10000, `Expected >= 10000 chars, got ${longDesc.length}`);

    const longData = structuredClone(fixture);
    longData.product.name = 'Sản phẩm OCOP có mô tả 10.000 ký tự *đặc biệt*';
    longData.product.description = longDesc;
    const longTemplate = await buildMau02Template(longData, font);
    assert.ok(
      longTemplate.schemas.length > 3,
      'Long description must spill onto continuation pages',
    );
    assert.equal(
      find(longTemplate, 'product_description_continuation_note')?.content,
      '(Mô tả chi tiết xem trang tiếp nối)',
    );
    assert.ok(
      longTemplate.schemas[0].some((f) => f.name === 'p1_org_heading'),
      'Items 8 & 9 must stay on Page 1',
    );
    assert.ok(
      longTemplate.schemas[2].some((f) => f.name === 'p3_signature_note'),
      'Page 3 signature must stay on Page 3',
    );
    const contText = longTemplate.schemas
      .slice(3)
      .flat()
      .filter((f) => f.name.startsWith('desc_cont_body_'))
      .map((f) => f.content ?? '')
      .join('\n')
      .replace(/\s+/gu, '');
    assert.equal(
      contText,
      longDesc.replace(/\s+/gu, ''),
      'Every character of 10,000-char description must be preserved',
    );
    await assertPdfmeTextFits(longTemplate, font);
  },
);
