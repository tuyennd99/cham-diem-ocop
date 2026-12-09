import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { it } from 'node:test';
import type { RegistrationPrintData } from '@ocop/shared';
import type { Font, Template } from '@pdfme/common';
import { generate } from '@pdfme/generator';
import { PDFDocument, PDFName } from '@pdfme/pdf-lib';
import { line, rectangle, text } from '@pdfme/schemas';
import { parseAdminProductPrintSearch } from '../src/lib/admin-search';
import {
  buildMau03Template,
  normalizeMau03Commune,
  normalizeMau03Province,
} from '../src/lib/mau-03-pdfme';
import { assertPdfmeTextFits, buildPdfmeInputs, validateA4PdfmeLayout } from '../src/lib/pdfme-a4';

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
    id: 'synthetic-mau03-product',
    codeNumber: 123,
    name: 'Rau xanh giả lập',
    description: null,
    status: 'SUBMITTED',
    submittedAt: '2026-12-07T00:00:00.000Z',
    createdAt: '2026-12-01T00:00:00.000Z',
  },
  registrant: {
    id: 'synthetic-owner',
    fullName: 'Người nộp tài khoản',
    email: 'account@example.invalid',
    phone: '0900000000',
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

const printedLines = (template: Template) =>
  template.schemas
    .flat()
    .filter((field) => field.type === 'text')
    .map((field) => field.content ?? '');

function assertNoOverlappingBoxes(template: Template) {
  const fields = template.schemas[0] ?? [];
  for (let i = 0; i < fields.length; i++) {
    const a = fields[i];
    if (a.type === 'line') continue;
    for (let j = i + 1; j < fields.length; j++) {
      const b = fields[j];
      if (b.type === 'line') continue;
      const overlapX =
        Math.min(a.position.x + a.width, b.position.x + b.width) -
        Math.max(a.position.x, b.position.x);
      const overlapY =
        Math.min(a.position.y + a.height, b.position.y + b.height) -
        Math.max(a.position.y, b.position.y);
      assert.ok(
        overlapX <= 0.1 || overlapY <= 0.1,
        `Fields ${a.name} and ${b.name} overlap (dx=${overlapX.toFixed(2)}, dy=${overlapY.toFixed(2)})`,
      );
    }
  }
}

it('deduplicates commune and province administrative prefixes without repetition', () => {
  assert.deepEqual(normalizeMau03Commune('Xã Ba Vì'), {
    hasValue: true,
    header: 'ỦY BAN NHÂN DÂN XÃ BA VÌ',
    proposal: 'xã Ba Vì',
    signature: 'T.M ỦY BAN NHÂN DÂN XÃ BA VÌ',
  });
  assert.deepEqual(normalizeMau03Commune('Phường Hợp Giang'), {
    hasValue: true,
    header: 'ỦY BAN NHÂN DÂN PHƯỜNG HỢP GIANG',
    proposal: 'phường Hợp Giang',
    signature: 'T.M ỦY BAN NHÂN DÂN PHƯỜNG HỢP GIANG',
  });
  assert.deepEqual(normalizeMau03Commune('Đặc khu Phú Quốc'), {
    hasValue: true,
    header: 'ỦY BAN NHÂN DÂN ĐẶC KHU PHÚ QUỐC',
    proposal: 'đặc khu Phú Quốc',
    signature: 'T.M ỦY BAN NHÂN DÂN ĐẶC KHU PHÚ QUỐC',
  });
  assert.deepEqual(normalizeMau03Commune('Xã Xã Ba Vì'), {
    hasValue: true,
    header: 'ỦY BAN NHÂN DÂN XÃ BA VÌ',
    proposal: 'xã Ba Vì',
    signature: 'T.M ỦY BAN NHÂN DÂN XÃ BA VÌ',
  });
  assert.deepEqual(normalizeMau03Commune(''), {
    hasValue: false,
    header: 'ỦY BAN NHÂN DÂN XÃ/PHƯỜNG....',
    proposal: 'xã....',
    signature: 'T.M ỦY BAN NHÂN DÂN XÃ....',
  });
  assert.deepEqual(normalizeMau03Province('Tỉnh Cao Bằng'), {
    hasValue: true,
    proposal: 'tỉnh Cao Bằng',
  });
  assert.deepEqual(normalizeMau03Province('Cao Bằng'), {
    hasValue: true,
    proposal: 'tỉnh Cao Bằng',
  });
  assert.deepEqual(normalizeMau03Province('Thành phố Hồ Chí Minh'), {
    hasValue: true,
    proposal: 'thành phố Hồ Chí Minh',
  });
  assert.deepEqual(normalizeMau03Province('TP. Hà Nội'), {
    hasValue: true,
    proposal: 'thành phố Hà Nội',
  });
  assert.deepEqual(normalizeMau03Province(null), {
    hasValue: false,
    proposal: 'tỉnh....',
  });
});

it('parses registration print form search param defaulting to undefined (Mẫu 01)', () => {
  assert.equal(parseAdminProductPrintSearch({}).form, undefined);
  assert.equal(parseAdminProductPrintSearch({ form: 'mau-01' }).form, 'mau-01');
  assert.equal(parseAdminProductPrintSearch({ form: 'mau-03' }).form, 'mau-03');
  assert.equal(parseAdminProductPrintSearch({ form: 'invalid' }).form, undefined);
});

it(
  'builds exact 1-page A4 Mẫu số 03 vector PDF with verbatim headings, fixed II.4 bracket, bold fields, and dotted uncollected fields',
  needsFonts,
  async () => {
    const template = await buildMau03Template(fixture, font);
    assert.equal(template.schemas.length, 1);
    assert.deepEqual(template.basePdf, { width: 210, height: 297, padding: [0, 0, 0, 0] });
    assert.ok(template.schemas.flat().every((field) => field.readOnly));
    await assertPdfmeTextFits(template, font);
    assertNoOverlappingBoxes(template);

    const joined = printedLines(template).join(' ').replace(/\s+/gu, ' ');
    assert.ok(!printedLines(template).some((line) => line.trim() === '8'));
    for (const expected of [
      'ỦY BAN NHÂN DÂN XÃ BA VÌ',
      'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
      'Độc lập - Tự do - Hạnh phúc',
      'BÁO CÁO',
      'Đánh giá một số nội dung của hồ sơ đăng ký tham gia đánh giá, phân hạng sản phẩm OCOP',
      'I. THÔNG TIN CHUNG VỀ HỒ SƠ SẢN PHẨM',
      '1. Tên chủ thể:',
      'Hợp tác xã Giả Lập',
      '2. Loại hình tổ chức:',
      '3. Địa chỉ:',
      'Thôn 1, Xã Ba Vì, Thành phố Hà Nội',
      '4. Tên người đại diện pháp luật:',
      '- Họ tên:',
      'Nguyễn Minh An',
      '(Nam/nữ); Dân tộc:',
      '- Địa chỉ thường trú:',
      '5. Sản phẩm đăng ký đánh giá:',
      'Rau xanh giả lập',
      'II. ĐÁNH GIÁ MỘT SỐ NỘI DUNG CỦA HỒ SƠ SẢN PHẨM',
      '1. Về sử dụng nguyên liệu địa phương:',
      '2. Về sử dụng lao động địa phương:',
      '3. Nguồn gốc ý tưởng sản phẩm:',
      '4. Bản sắc/trí tuệ địa phương:',
      '(Đánh giá các giá trị văn hóa, tri thức bản địa (giống, nguyên liệu, điều kiện sản xuất), kinh nghiệm sản xuất của cộng đồng và phương thức sản xuất đặc trưng của địa phương, tạo nên sự khác biệt của sản phẩm).',
      'Ủy ban nhân dân xã Ba Vì đề nghị Ủy ban nhân dân thành phố Hà Nội đánh giá, phân hạng sản phẩm OCOP cho sản phẩm Rau xanh giả lập của Hợp tác xã Giả Lập.',
      'T.M ỦY BAN NHÂN DÂN XÃ BA VÌ',
      '(Ký tên và đóng dấu)',
    ]) {
      assert.ok(joined.includes(expected), `Missing expected text: ${expected}`);
    }

    for (const boldField of [
      'commune_header',
      'entity_name',
      'contact_address',
      'representative_name',
      'product_name',
      'signature_title',
    ]) {
      assert.equal(find(template, boldField)?.fontName, 'Times New Roman Bold', boldField);
    }
    assert.equal(find(template, 'draft_mark'), undefined);

    // Export real PDF and check dimensions, embedded fonts, 0 raster images
    const bytes = await generate({
      template,
      inputs: [buildPdfmeInputs(template)],
      options: { font },
      plugins: { text, line, rectangle },
    });
    const pdf = await PDFDocument.load(bytes);
    assert.equal(pdf.getPageCount(), 1);
    const page = pdf.getPages()[0];
    assert.ok(Math.abs(page.getWidth() - (210 * 72) / 25.4) < 0.02);
    assert.ok(Math.abs(page.getHeight() - (297 * 72) / 25.4) < 0.02);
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
    const edited = structuredClone(template);
    find(edited, 'entity_name')!.content = 'Sửa trái phép';
    assert.throws(() => validateA4PdfmeLayout(edited, template), /khóa/);
  },
);

it(
  'keeps dotted placeholders when fields or locality are absent, adds BẢN NHÁP only on drafts, and compacts long data onto 1 A4 page',
  needsFonts,
  async () => {
    const empty = structuredClone(fixture);
    empty.isDraft = true;
    empty.locality = null;
    empty.product.name = '';
    empty.formData = {};
    const emptyTemplate = await buildMau03Template(empty, font);
    assert.equal(emptyTemplate.schemas.length, 1);
    assert.equal(find(emptyTemplate, 'draft_mark')?.content, 'BẢN NHÁP');
    const emptyJoined = printedLines(emptyTemplate).join(' ').replace(/\s+/gu, ' ');
    assert.ok(emptyJoined.includes('ỦY BAN NHÂN DÂN XÃ/PHƯỜNG....'));
    assert.ok(
      emptyJoined.includes(
        'Ủy ban nhân dân xã.... đề nghị Ủy ban nhân dân tỉnh.... đánh giá, phân hạng sản phẩm OCOP cho sản phẩm.... của .....',
      ),
    );
    assert.ok(emptyJoined.includes('T.M ỦY BAN NHÂN DÂN XÃ....'));
    await assertPdfmeTextFits(emptyTemplate, font);
    assertNoOverlappingBoxes(emptyTemplate);

    const longData = structuredClone(fixture);
    longData.formData.localityName = 'Đặc khu Bạch Long Vĩ';
    longData.formData.provinceName = 'Thành phố Hải Phòng';
    longData.formData.entityName =
      'Hợp tác xã Nông nghiệp và Dịch vụ Tổng hợp Chế biến Đặc sản Vùng cao Tây Bắc - Chi nhánh Đặc khu Bạch Long Vĩ';
    longData.formData.contactAddress =
      'Số 128, Đường Hoàng Đình Giong, Khu dân cư trung tâm, Đặc khu Bạch Long Vĩ, Thành phố Hải Phòng';
    longData.product.name =
      'Sản phẩm Rau củ quả hữu cơ đặc sản vùng biển đảo đóng gói tiêu chuẩn xuất khẩu chất lượng cao năm 2026';
    const longTemplate = await buildMau03Template(longData, font);
    assert.equal(longTemplate.schemas.length, 1);
    const longJoined = printedLines(longTemplate).join(' ').replace(/\s+/gu, ' ');
    assert.ok(longJoined.includes('ỦY BAN NHÂN DÂN ĐẶC KHU BẠCH LONG VĨ'));
    assert.ok(
      longJoined.includes(
        'Ủy ban nhân dân đặc khu Bạch Long Vĩ đề nghị Ủy ban nhân dân thành phố Hải Phòng',
      ),
    );
    assert.ok(longJoined.includes(longData.formData.entityName));
    assert.ok(longJoined.includes(longData.formData.contactAddress));
    assert.ok(longJoined.includes(longData.product.name));
    await assertPdfmeTextFits(longTemplate, font);
    assertNoOverlappingBoxes(longTemplate);
  },
);
