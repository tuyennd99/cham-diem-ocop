import type { RegistrationPrintData } from '@ocop/shared';
import type { Font, Schema, Template } from '@pdfme/common';
import type { TextSchema } from '@pdfme/schemas/types';
import {
  A4_BASE_PDF,
  assertPrintFontsLoaded,
  createFontMeasurer,
  createTextSchema,
  PAGE_SAFE_BOTTOM,
  validateA4PdfmeLayout,
  type StyledSegment,
} from './pdfme-a4';

interface NormalizedAdminName {
  prefix: string;
  bare: string;
}

const COMMUNE_PREFIX_RE = /^(Xã|Phường|Đặc\s*khu|Thị\s*trấn)\s+/iu;
const PROVINCE_PREFIX_RE = /^(Thành\s*phố|TP\.?|Tỉnh)\s+/iu;

function stripRepeatedPrefix(raw: string, pattern: RegExp): NormalizedAdminName | null {
  let remaining = raw.trim().replace(/\s+/gu, ' ');
  if (!remaining) return null;
  let detectedPrefix = '';
  while (true) {
    const match = pattern.exec(remaining);
    if (!match) break;
    if (!detectedPrefix) detectedPrefix = match[1];
    const next = remaining.slice(match[0].length).trim();
    if (!next) break;
    remaining = next;
  }
  return { prefix: detectedPrefix, bare: remaining };
}

export function normalizeMau03Commune(raw: string | null | undefined): {
  hasValue: boolean;
  header: string;
  proposal: string;
  signature: string;
} {
  const parsed = stripRepeatedPrefix(String(raw ?? ''), COMMUNE_PREFIX_RE);
  if (!parsed) {
    return {
      hasValue: false,
      header: 'ỦY BAN NHÂN DÂN XÃ/PHƯỜNG....',
      proposal: 'xã....',
      signature: 'T.M ỦY BAN NHÂN DÂN XÃ....',
    };
  }
  const rawPrefix = parsed.prefix.replace(/\s+/gu, ' ').toLowerCase();
  const levelLower =
    rawPrefix === 'phường'
      ? 'phường'
      : rawPrefix === 'đặc khu'
        ? 'đặc khu'
        : rawPrefix === 'thị trấn'
          ? 'thị trấn'
          : 'xã';
  const levelUpper = levelLower.toLocaleUpperCase('vi-VN');
  const bareUpper = parsed.bare.toLocaleUpperCase('vi-VN');
  return {
    hasValue: true,
    header: `ỦY BAN NHÂN DÂN ${levelUpper} ${bareUpper}`,
    proposal: `${levelLower} ${parsed.bare}`,
    signature: `T.M ỦY BAN NHÂN DÂN ${levelUpper} ${bareUpper}`,
  };
}

export function normalizeMau03Province(raw: string | null | undefined): {
  hasValue: boolean;
  proposal: string;
} {
  const parsed = stripRepeatedPrefix(String(raw ?? ''), PROVINCE_PREFIX_RE);
  if (!parsed) {
    return { hasValue: false, proposal: 'tỉnh....' };
  }
  const rawPrefix = parsed.prefix.replace(/\s+/gu, ' ').toLowerCase();
  const levelLower =
    rawPrefix === 'thành phố' || rawPrefix === 'tp' || rawPrefix === 'tp.' ? 'thành phố' : 'tỉnh';
  return {
    hasValue: true,
    proposal: `${levelLower} ${parsed.bare}`,
  };
}

interface Mau03Scale {
  headerFontSize: number;
  titleFontSize: number;
  subtitleFontSize: number;
  headingFontSize: number;
  bodyFontSize: number;
  valueFontSize: number;
  lineHeight: number;
  rowGap: number;
  sectionGap: number;
  itemGap: number;
}

const MAU_03_SCALES: Mau03Scale[] = [
  {
    headerFontSize: 11.5,
    titleFontSize: 13.5,
    subtitleFontSize: 13.0,
    headingFontSize: 12.6,
    bodyFontSize: 12.4,
    valueFontSize: 12.4,
    lineHeight: 1.2,
    rowGap: 1.8,
    sectionGap: 4.5,
    itemGap: 1.8,
  },
  {
    headerFontSize: 11.2,
    titleFontSize: 13.0,
    subtitleFontSize: 12.4,
    headingFontSize: 12.0,
    bodyFontSize: 11.6,
    valueFontSize: 11.0,
    lineHeight: 1.15,
    rowGap: 1.4,
    sectionGap: 3.5,
    itemGap: 1.4,
  },
  {
    headerFontSize: 10.8,
    titleFontSize: 12.4,
    subtitleFontSize: 11.8,
    headingFontSize: 11.4,
    bodyFontSize: 10.8,
    valueFontSize: 9.8,
    lineHeight: 1.12,
    rowGap: 1.1,
    sectionGap: 2.8,
    itemGap: 1.1,
  },
  {
    headerFontSize: 10.4,
    titleFontSize: 11.8,
    subtitleFontSize: 11.2,
    headingFontSize: 10.8,
    bodyFontSize: 10.0,
    valueFontSize: 8.8,
    lineHeight: 1.08,
    rowGap: 0.9,
    sectionGap: 2.2,
    itemGap: 0.9,
  },
  {
    headerFontSize: 9.8,
    titleFontSize: 11.2,
    subtitleFontSize: 10.6,
    headingFontSize: 10.2,
    bodyFontSize: 9.2,
    valueFontSize: 8.0,
    lineHeight: 1.05,
    rowGap: 0.7,
    sectionGap: 1.8,
    itemGap: 0.7,
  },
];

async function renderMau03Page(
  data: RegistrationPrintData,
  measurer: ReturnType<typeof createFontMeasurer>,
  scale: Mau03Scale,
): Promise<Schema[]> {
  const { measureSingleLineWidth, dottedLeader, fitTextHeight, layoutInlineParagraph } = measurer;
  const { formData } = data;
  const communeRaw =
    String(formData.localityName ?? '').trim() || String(data.locality?.name ?? '').trim();
  const provinceRaw =
    String(formData.provinceName ?? '').trim() || String(data.locality?.provinceName ?? '').trim();
  const commune = normalizeMau03Commune(communeRaw);
  const province = normalizeMau03Province(provinceRaw);
  const entityName = String(formData.entityName ?? '').trim();
  const contactAddress = String(formData.contactAddress ?? '').trim();
  const representativeName = String(formData.representativeName ?? '').trim();
  const productName = String(data.product.name ?? '').trim();

  const page: Schema[] = [];
  let y = 22;

  if (data.isDraft) {
    page.push(
      createTextSchema('draft_mark', 'BẢN NHÁP', 164, 13, 36, 5.5, {
        fontName: 'Times New Roman Bold',
        fontSize: 11,
        lineHeight: 1.1,
      }),
    );
  }

  // Top administrative header: Left = UBND XÃ/PHƯỜNG, Right = Quốc hiệu & Tiêu ngữ
  const communeHeader = createTextSchema('commune_header', commune.header, 20, y, 78, 5.5, {
    fontName: 'Times New Roman Bold',
    fontSize: scale.headerFontSize,
    alignment: 'center',
    lineHeight: 1.15,
  });
  await fitTextHeight(communeHeader, 5.5);
  const communeRuleWidth = Math.min(
    46,
    Math.max(
      28,
      Math.round((await measureSingleLineWidth(commune.header, communeHeader)) * 0.45 * 100) / 100,
    ),
  );
  const communeRuleY = Math.round((y + communeHeader.height + 0.6) * 100) / 100;
  const communeRule: Schema = {
    name: 'commune_rule',
    type: 'line',
    position: { x: Math.round((20 + (78 - communeRuleWidth) / 2) * 100) / 100, y: communeRuleY },
    width: communeRuleWidth,
    height: 0.2,
    color: '#000000',
    readOnly: true,
    content: '',
  };

  const nationalTitle = createTextSchema(
    'national_title',
    'CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM',
    102,
    y,
    88,
    5.5,
    {
      fontName: 'Times New Roman Bold',
      fontSize: scale.headerFontSize,
      alignment: 'center',
      lineHeight: 1.15,
    },
  );
  await fitTextHeight(nationalTitle, 5.5);
  const sloganY = Math.round((y + nationalTitle.height + 0.6) * 100) / 100;
  const nationalSlogan = createTextSchema(
    'national_slogan',
    'Độc lập - Tự do - Hạnh phúc',
    102,
    sloganY,
    88,
    5.5,
    {
      fontName: 'Times New Roman Bold',
      fontSize: scale.headerFontSize + 0.3,
      alignment: 'center',
      lineHeight: 1.15,
    },
  );
  await fitTextHeight(nationalSlogan, 5.5);
  const sloganWidth = await measureSingleLineWidth(nationalSlogan.content ?? '', nationalSlogan);
  const mottoRuleWidth = Math.min(70, Math.max(48, Math.round(sloganWidth * 100) / 100));
  const mottoRuleY = Math.round((sloganY + nationalSlogan.height + 0.6) * 100) / 100;
  const mottoRule: Schema = {
    name: 'motto_rule',
    type: 'line',
    position: { x: Math.round((102 + (88 - mottoRuleWidth) / 2) * 100) / 100, y: mottoRuleY },
    width: mottoRuleWidth,
    height: 0.2,
    color: '#000000',
    readOnly: true,
    content: '',
  };

  page.push(communeHeader, communeRule, nationalTitle, nationalSlogan, mottoRule);
  y = Math.round((Math.max(communeRuleY, mottoRuleY) + scale.sectionGap * 1.6) * 100) / 100;

  // Report Title
  const reportTitle = createTextSchema('form_title', 'BÁO CÁO', 20, y, 170, 6.5, {
    fontName: 'Times New Roman Bold',
    fontSize: scale.titleFontSize,
    alignment: 'center',
    lineHeight: 1.15,
  });
  await fitTextHeight(reportTitle, 6.5);
  page.push(reportTitle);
  y = Math.round((y + reportTitle.height + 0.8) * 100) / 100;

  const reportSubtitle = createTextSchema(
    'form_subtitle',
    'Đánh giá một số nội dung của hồ sơ đăng ký tham gia đánh giá, phân hạng sản phẩm OCOP',
    31,
    y,
    148,
    11,
    {
      fontName: 'Times New Roman Bold',
      fontSize: scale.subtitleFontSize,
      alignment: 'center',
      lineHeight: 1.18,
    },
  );
  await fitTextHeight(reportSubtitle, 10);
  page.push(reportSubtitle);
  y = Math.round((y + reportSubtitle.height + scale.sectionGap * 1.4) * 100) / 100;

  // Phần I
  const part1Heading = createTextSchema(
    'section_1_heading',
    'I. THÔNG TIN CHUNG VỀ HỒ SƠ SẢN PHẨM',
    20,
    y,
    170,
    6,
    {
      fontName: 'Times New Roman Bold',
      fontSize: scale.headingFontSize,
      lineHeight: 1.15,
    },
  );
  await fitTextHeight(part1Heading, 5.8);
  page.push(part1Heading);
  y = Math.round((y + part1Heading.height + scale.rowGap) * 100) / 100;

  async function addLabeledRow(name: string, label: string, value: string) {
    const baseSchema = createTextSchema(name, label, 20, y, 170, 5.5, {
      fontName: 'Times New Roman',
      fontSize: scale.bodyFontSize,
      lineHeight: scale.lineHeight,
    });
    if (!value) {
      baseSchema.content = await dottedLeader(`${label} `, baseSchema);
      await fitTextHeight(baseSchema, 5.5);
      page.push(baseSchema);
      y = Math.round((y + baseSchema.height + scale.rowGap) * 100) / 100;
      return;
    }
    const labelWidth = await measureSingleLineWidth(label, baseSchema);
    const labelSchema = createTextSchema(`${name}_label`, label, 20, y, labelWidth, 5.5, {
      fontName: 'Times New Roman',
      fontSize: scale.bodyFontSize,
      lineHeight: scale.lineHeight,
    });
    await fitTextHeight(labelSchema, 5.5);
    const gap = 1.2;
    const valueX = Math.round((20 + labelWidth + gap) * 100) / 100;
    const valueWidth = Math.max(24, Math.round((190 - valueX) * 100) / 100);
    const valueSchema = createTextSchema(name, value, valueX, y, valueWidth, 5.5, {
      fontName: 'Times New Roman Bold',
      fontSize: scale.valueFontSize,
      lineHeight: 1.15,
    });
    await fitTextHeight(valueSchema, 5.5);
    page.push(labelSchema, valueSchema);
    y =
      Math.round((y + Math.max(labelSchema.height, valueSchema.height) + scale.rowGap) * 100) / 100;
  }

  await addLabeledRow('entity_name', '1. Tên chủ thể:', entityName);
  await addLabeledRow('organization_type', '2. Loại hình tổ chức:', '');
  await addLabeledRow('contact_address', '3. Địa chỉ:', contactAddress);

  const repHeading = createTextSchema(
    'representative_heading',
    '4. Tên người đại diện pháp luật:',
    20,
    y,
    170,
    5.5,
    {
      fontName: 'Times New Roman',
      fontSize: scale.bodyFontSize,
      lineHeight: scale.lineHeight,
    },
  );
  await fitTextHeight(repHeading, 5.5);
  page.push(repHeading);
  y = Math.round((y + repHeading.height + scale.rowGap) * 100) / 100;

  await addLabeledRow('representative_name', '- Họ tên:', representativeName);

  const genderProbe = createTextSchema('gender_ethnicity', '', 20, y, 170, 5.5, {
    fontName: 'Times New Roman',
    fontSize: scale.bodyFontSize,
    lineHeight: scale.lineHeight,
  });
  const genderHalf = await dottedLeader('- Giới tính:', { ...genderProbe, width: 64 });
  genderProbe.content = await dottedLeader(`${genderHalf}(Nam/nữ); Dân tộc: `, genderProbe);
  await fitTextHeight(genderProbe, 5.5);
  page.push(genderProbe);
  y = Math.round((y + genderProbe.height + scale.rowGap) * 100) / 100;

  await addLabeledRow('permanent_address', '- Địa chỉ thường trú:', '');
  await addLabeledRow('product_name', '5. Sản phẩm đăng ký đánh giá:', productName);

  y = Math.round((y + scale.sectionGap * 0.7) * 100) / 100;

  // Phần II
  const part2Heading = createTextSchema(
    'section_2_heading',
    'II. ĐÁNH GIÁ MỘT SỐ NỘI DUNG CỦA HỒ SƠ SẢN PHẨM',
    20,
    y,
    170,
    6,
    {
      fontName: 'Times New Roman Bold',
      fontSize: scale.headingFontSize,
      lineHeight: 1.15,
    },
  );
  await fitTextHeight(part2Heading, 5.8);
  page.push(part2Heading);
  y = Math.round((y + part2Heading.height + scale.rowGap) * 100) / 100;

  const part2Items: Array<{ name: string; title: string; guidance: string }> = [
    {
      name: 'part2_1',
      title: '1. Về sử dụng nguyên liệu địa phương: ',
      guidance:
        '(Nội dung thể hiện rõ mô tả của chủ thể và đánh giá về tình hình sử dụng nguyên liệu thực tế của chủ thể trên địa bàn xã).',
    },
    {
      name: 'part2_2',
      title: '2. Về sử dụng lao động địa phương: ',
      guidance:
        '(Nội dung thể hiện rõ mô tả của chủ thể và đánh giá về tình hình sử dụng thực tế về lao động địa phương của chủ thể trên địa bàn xã).',
    },
    {
      name: 'part2_3',
      title: '3. Nguồn gốc ý tưởng sản phẩm: ',
      guidance:
        '(Nhận xét về nguồn gốc sản phẩm (truyền thống, sản phẩm mới) của chủ thể dựa trên thực tế của địa phương).',
    },
    {
      name: 'part2_4',
      title: '4. Bản sắc/trí tuệ địa phương: ',
      guidance:
        '(Đánh giá các giá trị văn hóa, tri thức bản địa (giống, nguyên liệu, điều kiện sản xuất), kinh nghiệm sản xuất của cộng đồng và phương thức sản xuất đặc trưng của địa phương, tạo nên sự khác biệt của sản phẩm).',
    },
  ];

  for (const item of part2Items) {
    const { schemas, bottomY } = await layoutInlineParagraph(
      item.name,
      [
        { text: item.title, fontName: 'Times New Roman' },
        { text: item.guidance, fontName: 'Times New Roman Italic' },
      ],
      {
        x: 20,
        y,
        width: 170,
        firstLineIndent: 7,
        fontSize: scale.bodyFontSize,
        lineHeight: scale.lineHeight,
      },
    );
    page.push(...schemas);
    y = Math.round((bottomY + scale.itemGap) * 100) / 100;
  }

  y = Math.round((y + scale.sectionGap * 0.5) * 100) / 100;

  // Proposal sentence
  const proposalSegments: StyledSegment[] = [
    { text: 'Ủy ban nhân dân ', fontName: 'Times New Roman' },
    {
      text: commune.proposal,
      fontName: commune.hasValue ? 'Times New Roman Bold' : 'Times New Roman',
    },
    { text: ' đề nghị Ủy ban nhân dân ', fontName: 'Times New Roman' },
    {
      text: province.proposal,
      fontName: province.hasValue ? 'Times New Roman Bold' : 'Times New Roman',
    },
    {
      text: productName
        ? ' đánh giá, phân hạng sản phẩm OCOP cho sản phẩm '
        : ' đánh giá, phân hạng sản phẩm OCOP cho sản phẩm',
      fontName: 'Times New Roman',
    },
    {
      text: productName || '....',
      fontName: productName ? 'Times New Roman Bold' : 'Times New Roman',
    },
    { text: ' của ', fontName: 'Times New Roman' },
    {
      text: entityName ? `${entityName}.` : '.....',
      fontName: entityName ? 'Times New Roman Bold' : 'Times New Roman',
    },
  ];

  const proposal = await layoutInlineParagraph('proposal', proposalSegments, {
    x: 20,
    y,
    width: 170,
    firstLineIndent: 7,
    fontSize: scale.bodyFontSize,
    lineHeight: scale.lineHeight,
  });
  page.push(...proposal.schemas);
  y = Math.round((proposal.bottomY + scale.sectionGap * 1.1) * 100) / 100;

  // Signature block (bottom right)
  const signatureTitle = createTextSchema('signature_title', commune.signature, 96, y, 94, 5.5, {
    fontName: 'Times New Roman Bold',
    fontSize: scale.headingFontSize,
    alignment: 'center',
    lineHeight: 1.15,
  });
  await fitTextHeight(signatureTitle, 5.5);
  const sigNoteY = Math.round((y + signatureTitle.height + 0.6) * 100) / 100;
  const signatureNote = createTextSchema(
    'signature_note',
    '(Ký tên và đóng dấu)',
    96,
    sigNoteY,
    94,
    5.5,
    {
      fontName: 'Times New Roman Italic',
      fontSize: scale.bodyFontSize,
      alignment: 'center',
      lineHeight: 1.15,
    },
  );
  await fitTextHeight(signatureNote, 5.5);
  page.push(signatureTitle, signatureNote);

  return page;
}

/** Build the 1-page A4 Mẫu số 03 (UBND cấp xã assessment report) pdfme template. */
export async function buildMau03Template(
  data: RegistrationPrintData,
  font: Font,
): Promise<Template> {
  assertPrintFontsLoaded(font);
  const measurer = createFontMeasurer(font);
  let chosenPage: Schema[] | null = null;

  for (const scale of MAU_03_SCALES) {
    const page = await renderMau03Page(data, measurer, scale);
    const bottom = Math.max(...page.map((field) => field.position.y + field.height));
    chosenPage = page;
    if (bottom <= PAGE_SAFE_BOTTOM) break;
  }

  if (!chosenPage) {
    throw new Error('Không thể dựng mẫu A4 cho Mẫu số 03.');
  }
  const finalBottom = Math.max(...chosenPage.map((field) => field.position.y + field.height));
  if (finalBottom > 297) {
    throw new Error('Nội dung quá dài vượt khổ 1 trang A4 của Mẫu số 03.');
  }

  const template: Template = {
    basePdf: structuredClone(A4_BASE_PDF),
    schemas: [chosenPage],
    pdfmeVersion: '6.2.8',
  };
  return validateA4PdfmeLayout(template, template);
}
