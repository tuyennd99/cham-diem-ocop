import type { RegistrationPrintData } from '@ocop/shared';
import type { Font, Schema, Template } from '@pdfme/common';
import type { TextSchema } from '@pdfme/schemas/types';
import { measureTextHeight } from '@pdfme/schemas/utils';
import {
  A4_BASE_PDF,
  assertPrintFontsLoaded,
  CHECKMARK_SVG,
  createFontMeasurer,
  createTextSchema,
  escapeInlineMarkdown,
  MAX_PDFME_PAGES,
  MM_PER_PT,
  PAGE_SAFE_BOTTOM,
  validateA4PdfmeLayout,
} from './pdfme-a4';

const EVIDENCE_ROWS: ReadonlyArray<{ content: string; requirement: string }> = [
  {
    content: 'Giấy đăng ký kinh doanh',
    requirement:
      'Bản sao chứng minh hoạt động kinh doanh hợp pháp (đối với các đơn vị/cá nhân có đăng ký kinh doanh)',
  },
  {
    content: 'Giấy chứng nhận cơ sở đủ điều kiện sản xuất',
    requirement: 'Bản sao (đối với sản phẩm cần phải có giấy chứng nhận theo quy định hiện hành)',
  },
  {
    content: 'Nguồn gốc nguyên liệu, vùng nguyên liệu, liên kết chuỗi',
    requirement:
      'Bản sao tài liệu: Giấy xác nhận an toàn thực phẩm đối với vùng nguyên liệu, hợp đồng mua bán/hợp đồng nguyên tắc, thỏa thuận liên kết, thanh lý hợp đồng, hóa đơn chứng từ hợp lệ… chứng minh nguồn gốc nguyên liệu, liên kết chuỗi.',
  },
  {
    content: 'Bảo vệ môi trường, sử dụng công nghệ theo hướng bền vững',
    requirement:
      'Bản sao hồ sơ, thủ tục về môi trường theo quy định; hình ảnh minh chứng về thực hiện giải pháp bảo vệ môi trường; hình ảnh, mô tả công nghệ sử dụng theo hướng bền vững.',
  },
  {
    content: 'Sử dụng lao động địa phương',
    requirement:
      'Danh sách lao động đóng bảo hiểm có xác nhận của chủ thể, bao gồm cả nơi thường trú.',
  },
  {
    content: 'Tăng trưởng sản xuất kinh doanh',
    requirement:
      '- Bản sao Tài liệu minh chứng kết quả phân loại hợp tác xã hoặc báo cáo tài chính 2 năm gần nhất.\n- Bản sao Báo cáo tài chính của chủ thể 2 năm gần nhất.',
  },
  {
    content: 'Sở hữu trí tuệ',
    requirement:
      'Minh chứng thể hiện Đơn đăng ký nhãn hiệu đã được cơ quan có thẩm quyền chấp nhận hoặc công bố.\nBản sao Giấy chứng nhận đăng ký nhãn hiệu; văn bằng ghi nhận quyền sử dụng chỉ dẫn địa lý, nhãn hiệu tập thể, nhãn hiệu chứng nhận; Bằng sáng chế, Bằng độc quyền kiểu dáng công nghiệp,...',
  },
  {
    content: 'Phát triển thị trường, hoạt động quảng bá, xúc tiến thương mại',
    requirement:
      'Bản sao tài liệu: Hợp đồng, cam kết, ký gửi, đặt hàng, biên nhận, hóa đơn, chứng từ để minh chứng xác nhận về phân phối sản phẩm, xuất khẩu sản phẩm, hoạt động xúc tiến thương mại...',
  },
  {
    content: 'Quảng bá sản phẩm',
    requirement: 'Tài liệu minh chứng về website, hoạt động quảng bá.',
  },
  {
    content: 'Câu chuyện về sản phẩm',
    requirement: 'Bản sao tờ rơi, hình ảnh, phim, ghi âm… minh chứng về câu chuyện của sản phẩm',
  },
  {
    content: 'Công bố chất lượng sản phẩm',
    requirement: 'Bản sao tài liệu, chứng minh chất lượng sản phẩm được công bố',
  },
  {
    content:
      'Phiếu kết quả kiểm nghiệm chỉ tiêu chất lượng, an toàn thực phẩm theo tiêu chuẩn công bố',
    requirement: 'Bản sao tài liệu chứng minh đạt tiêu chuẩn chất lượng, an toàn thực phẩm.',
  },
  {
    content: 'Mã số mã vạch, tem truy xuất nguồn gốc,',
    requirement: 'Bản sao tài liệu, chứng minh mã, tem, sở hữu thương hiệu...',
  },
  {
    content: 'Hệ thống quản lý chất lượng tiên tiến, kiểm soát chất lượng',
    requirement:
      'Bản sao tài liệu: chứng nhận Hệ thống quản lý chất lượng tiên tiến, chứng minh hệ thống quản lý đạt tiêu chuẩn',
  },
  {
    content: 'Giải thưởng của sản phẩm, bình chọn của các tổ chức uy tín trong nước và quốc tế…',
    requirement: 'Bản sao tài liệu, minh chứng về các thành tích, giải thưởng, bình chọn...',
  },
];

function richTextField(
  name: string,
  content: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: {
    fontSize?: number;
    lineHeight?: number;
    alignment?: 'left' | 'center' | 'right' | 'justify';
  } = {},
): Schema {
  return {
    ...createTextSchema(name, content, x, y, width, height, {
      fontName: 'Times New Roman',
      fontSize: options.fontSize ?? 12.2,
      lineHeight: options.lineHeight ?? 1.18,
      alignment: options.alignment ?? 'left',
    }),
    textFormat: 'inline-markdown',
    fontVariants: {
      bold: 'Times New Roman Bold',
      italic: 'Times New Roman Italic',
      boldItalic: 'Times New Roman Bold Italic',
    },
  };
}

function emptyCheckbox(name: string, x: number, y: number): Schema {
  return {
    name,
    type: 'rectangle',
    readOnly: true,
    content: '',
    position: { x, y },
    width: 3.3,
    height: 3.3,
    borderWidth: 0.25,
    borderColor: '#000000',
    color: '',
  };
}

function tableCell(
  name: string,
  content: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: {
    bold?: boolean;
    alignment?: 'left' | 'center' | 'right' | 'justify';
    fontSize?: number;
    lineHeight?: number;
    lastColumn?: boolean;
    bottomRow?: boolean;
  } = {},
): TextSchema {
  return {
    ...createTextSchema(name, content, x, y, width, height, {
      fontName: options.bold ? 'Times New Roman Bold' : 'Times New Roman',
      fontSize: options.fontSize ?? 10.8,
      lineHeight: options.lineHeight ?? 1.15,
      alignment: options.alignment ?? 'left',
    }),
    verticalAlignment: 'middle',
    borderColor: '#000000',
    borderWidth: {
      top: 0.12,
      right: options.lastColumn ? 0.12 : 0,
      bottom: options.bottomRow ? 0.12 : 0,
      left: 0.12,
    },
    padding: { top: 0.9, right: 1.4, bottom: 0.9, left: 1.4 },
  };
}

interface CheckboxRowSpec {
  key: string;
  label: string;
  rich?: boolean;
  hasBox: boolean;
}

const PAGE1_CHECKBOX_ROWS: ReadonlyArray<CheckboxRowSpec> = [
  { key: 'a', label: 'a) Giấy đăng ký kinh doanh:', hasBox: true },
  { key: 'b', label: 'b) Đã công bố chất lượng sản phẩm theo quy định:', hasBox: true },
  { key: 'c', label: 'c) Đã có các điều kiện sản xuất theo quy định:', hasBox: false },
  {
    key: 'c1',
    label:
      '- Giấy chứng nhận cơ sở đủ điều kiện vệ sinh an toàn thực phẩm theo quy định của pháp luật cho sản xuất sản phẩm:',
    hasBox: true,
  },
  {
    key: 'c2',
    label:
      '- Giấy chứng nhận cơ sở đủ điều kiện sản xuất bắt buộc theo quy định cho sản phẩm *(đối với các sản phẩm bắt buộc theo quy định)*:',
    rich: true,
    hasBox: true,
  },
  { key: 'd', label: 'd) Đã có đăng ký sở hữu trí tuệ:', hasBox: true },
  { key: 'd1', label: '+ Giấy chứng nhận đăng ký nhãn hiệu:', hasBox: true },
  {
    key: 'd2',
    label:
      '+ Văn bản ghi nhận quyền sử dụng chỉ dẫn địa lý, nhãn hiệu tập thể, nhãn hiệu chứng nhận:',
    hasBox: true,
  },
  { key: 'd3', label: '+ Bằng sáng chế', hasBox: true },
  { key: 'd4', label: '+ Bằng độc quyền kiểu dáng công nghiệp:', hasBox: true },
  { key: 'd5', label: '+ Giấy chứng nhận bản quyền tác giả', hasBox: true },
  { key: 'd6', label: '+ Khác (ghi rõ): ..............................', hasBox: true },
];

/** Build the 3-page A4 Mẫu số 02 (Báo cáo tự đánh giá) pdfme template + continuation pages for long descriptions. */
export async function buildMau02Template(
  data: RegistrationPrintData,
  font: Font,
): Promise<Template> {
  assertPrintFontsLoaded(font);
  const measurer = createFontMeasurer(font);
  const { cache, measure, measureSingleLineWidth, dottedLeader, fitTextHeight, wrap } = measurer;

  const { formData } = data;
  const entityName = String(formData.entityName ?? '').trim();
  const contactAddress = String(formData.contactAddress ?? '').trim();
  const phoneValue = String(formData.phone ?? '').trim();
  const emailValue = String(formData.email ?? '').trim();
  const representativeName = String(formData.representativeName ?? '').trim();
  const productName = String(data.product.name ?? '').trim();
  const productDescription = String(data.product.description ?? '').trim();

  async function buildCheckboxRows(
    rows: ReadonlyArray<CheckboxRowSpec>,
    startY: number,
    fontSize: number,
    lineHeight: number,
    gap: number,
    prefix: string,
  ): Promise<{ schemas: Schema[]; bottomY: number }> {
    const out: Schema[] = [];
    let cy = startY;
    for (const row of rows) {
      const schema = row.rich
        ? (richTextField(`${prefix}_${row.key}`, row.label, 20, cy, 170, 5, {
            fontSize,
            lineHeight,
          }) as TextSchema)
        : createTextSchema(`${prefix}_${row.key}`, row.label, 20, cy, 170, 5, {
            fontSize,
            lineHeight,
          });
      if (!row.hasBox) {
        await fitTextHeight(schema, 5);
        out.push(schema);
        cy = Math.round((cy + schema.height + gap) * 100) / 100;
        continue;
      }

      const plainLabel = row.rich ? row.label.replace(/\*/gu, '') : row.label;
      const lines = await wrap(plainLabel, { ...schema, width: 170 });
      const lastLine = lines[lines.length - 1] ?? '';
      const lastLineW = await measureSingleLineWidth(lastLine, { ...schema, width: 170 });
      const boxGap = 1.6;
      const needsWrapForBox = lastLineW + boxGap + 3.3 > 170;
      const textWidth = needsWrapForBox ? 162 : 170;
      schema.width = textWidth;
      await fitTextHeight(schema, 5);
      const finalLines = await wrap(plainLabel, schema);
      const finalLastLine = finalLines[finalLines.length - 1] ?? '';
      const finalLastW = await measureSingleLineWidth(finalLastLine, schema);
      const singleLineAdvance = Math.round(fontSize * lineHeight * MM_PER_PT * 100) / 100;
      const boxX = Math.min(186.5, Math.round((20 + finalLastW + boxGap) * 100) / 100);
      const boxY =
        Math.round(
          (cy +
            (finalLines.length - 1) * singleLineAdvance +
            Math.max(0.4, (singleLineAdvance - 3.3) / 2)) *
            100,
        ) / 100;

      out.push(schema, emptyCheckbox(`${prefix}_${row.key}_box`, boxX, boxY));
      cy = Math.round((cy + Math.max(schema.height, boxY - cy + 3.3) + gap) * 100) / 100;
    }
    return { schemas: out, bottomY: cy };
  }

  async function renderPage1(scale: {
    bodySize: number;
    valueSize: number;
    lineHeight: number;
    rowGap: number;
    checkGap: number;
  }): Promise<{ page: Schema[]; bottomY: number; descriptionOverflowed: boolean }> {
    const page: Schema[] = [];
    let y = 15;

    if (data.isDraft) {
      page.push(
        createTextSchema('draft_mark', 'BẢN NHÁP', 164, 9, 36, 5.5, {
          fontName: 'Times New Roman Bold',
          fontSize: 11,
          lineHeight: 1.1,
        }),
      );
    }

    const formTitle = createTextSchema(
      'form_title',
      'BÁO CÁO TỰ ĐÁNH GIÁ VỀ SẢN PHẨM',
      20,
      y,
      170,
      6.0,
      { fontName: 'Times New Roman Bold', fontSize: 13.2, alignment: 'center', lineHeight: 1.15 },
    );
    await fitTextHeight(formTitle, 5.8);
    page.push(formTitle);
    y = Math.round((y + formTitle.height + 0.5) * 100) / 100;

    const formSubtitle = createTextSchema(
      'form_subtitle',
      '(Dành cho chủ thể có sản phẩm đăng ký)',
      20,
      y,
      170,
      5.5,
      { fontName: 'Times New Roman Italic', fontSize: 12.0, alignment: 'center', lineHeight: 1.15 },
    );
    await fitTextHeight(formSubtitle, 5.5);
    page.push(formSubtitle);
    y = Math.round((y + formSubtitle.height + 2.2) * 100) / 100;

    const part1Label = createTextSchema('section_1_label', 'Phần I', 20, y, 170, 5.5, {
      fontName: 'Times New Roman Bold',
      fontSize: 12.2,
      alignment: 'center',
      lineHeight: 1.15,
    });
    await fitTextHeight(part1Label, 5.5);
    page.push(part1Label);
    y = Math.round((y + part1Label.height + 0.3) * 100) / 100;

    const part1Title = createTextSchema('section_1_title', 'THÔNG TIN CHUNG', 20, y, 170, 5.8, {
      fontName: 'Times New Roman Bold',
      fontSize: 12.4,
      alignment: 'center',
      lineHeight: 1.15,
    });
    await fitTextHeight(part1Title, 5.5);
    page.push(part1Title);
    y = Math.round((y + part1Title.height + 1.8) * 100) / 100;

    async function addLabeledRow(
      entries: Array<{ name: string; label: string; value: string; x: number; width: number }>,
    ) {
      let maxRowH = 0;
      for (const entry of entries) {
        const base = createTextSchema(entry.name, entry.label, entry.x, y, entry.width, 5.2, {
          fontName: 'Times New Roman',
          fontSize: scale.bodySize,
          lineHeight: scale.lineHeight,
        });
        if (!entry.value) {
          base.content = await dottedLeader(`${entry.label} `, base);
          await fitTextHeight(base, 5.2);
          page.push(base);
          maxRowH = Math.max(maxRowH, base.height);
          continue;
        }
        const labelW = await measureSingleLineWidth(entry.label, base);
        const labelSchema = createTextSchema(
          `${entry.name}_label`,
          entry.label,
          entry.x,
          y,
          labelW,
          5.2,
          { fontName: 'Times New Roman', fontSize: scale.bodySize, lineHeight: scale.lineHeight },
        );
        await fitTextHeight(labelSchema, 5.2);
        const gap = 1.2;
        const valX = Math.round((entry.x + labelW + gap) * 100) / 100;
        const valW = Math.max(18, Math.round((entry.x + entry.width - valX) * 100) / 100);
        const valSchema = createTextSchema(entry.name, entry.value, valX, y, valW, 5.2, {
          fontName: 'Times New Roman Bold',
          fontSize: scale.valueSize,
          lineHeight: 1.15,
        });
        await fitTextHeight(valSchema, 5.2);
        page.push(labelSchema, valSchema);
        maxRowH = Math.max(maxRowH, labelSchema.height, valSchema.height);
      }
      y = Math.round((y + maxRowH + scale.rowGap) * 100) / 100;
    }

    await addLabeledRow([
      { name: 'entity_name', label: '1. Tên chủ thể:', value: entityName, x: 20, width: 170 },
    ]);
    await addLabeledRow([
      { name: 'organization_type', label: '2. Loại hình tổ chức:', value: '', x: 20, width: 170 },
    ]);
    await addLabeledRow([
      { name: 'contact_address', label: '3. Địa chỉ:', value: contactAddress, x: 20, width: 170 },
    ]);
    await addLabeledRow([
      { name: 'phone', label: '4. Điện thoại:', value: phoneValue, x: 20, width: 84 },
      { name: 'email', label: 'Email:', value: emailValue, x: 106, width: 84 },
    ]);

    const repHeading = createTextSchema(
      'representative_heading',
      '5. Tên người đại diện pháp luật:',
      20,
      y,
      170,
      5.2,
      { fontSize: scale.bodySize, lineHeight: scale.lineHeight },
    );
    await fitTextHeight(repHeading, 5.2);
    page.push(repHeading);
    y = Math.round((y + repHeading.height + scale.rowGap) * 100) / 100;

    await addLabeledRow([
      {
        name: 'representative_name',
        label: '- Họ tên:',
        value: representativeName,
        x: 20,
        width: 170,
      },
    ]);

    const genderProbe = createTextSchema('gender_ethnicity', '', 20, y, 170, 5.2, {
      fontSize: scale.bodySize,
      lineHeight: scale.lineHeight,
    });
    const genderHalf = await dottedLeader('- Giới tính:', { ...genderProbe, width: 64 });
    genderProbe.content = await dottedLeader(`${genderHalf}(Nam/nữ); Dân tộc: `, genderProbe);
    await fitTextHeight(genderProbe, 5.2);
    page.push(genderProbe);
    y = Math.round((y + genderProbe.height + scale.rowGap) * 100) / 100;

    await addLabeledRow([
      { name: 'permanent_address', label: '- Địa chỉ thường trú:', value: '', x: 20, width: 170 },
    ]);

    const estab1 = createTextSchema('establishment_date', '', 20, y, 170, 5.2, {
      fontSize: scale.bodySize,
      lineHeight: scale.lineHeight,
    });
    const estabHalf = await dottedLeader('6. Ngày thành lập/đăng ký kinh doanh:', {
      ...estab1,
      width: 102,
    });
    estab1.content = `${estabHalf} Số giấy đăng ký (nếu có):`;
    await fitTextHeight(estab1, 5.2);
    page.push(estab1);
    y = Math.round((y + estab1.height + scale.rowGap * 0.6) * 100) / 100;

    const estab2 = createTextSchema('business_reg_number', '', 20, y, 170, 5.2, {
      fontSize: scale.bodySize,
      lineHeight: scale.lineHeight,
    });
    estab2.content = await dottedLeader('', estab2);
    await fitTextHeight(estab2, 5.2);
    page.push(estab2);
    y = Math.round((y + estab2.height + scale.rowGap) * 100) / 100;

    // 7. Tên sản phẩm/dịch vụ, mô tả về quy cách sản phẩm, tiêu chuẩn:
    const item7Heading = createTextSchema(
      'product_spec_heading',
      '7. Tên sản phẩm/dịch vụ, mô tả về quy cách sản phẩm, tiêu chuẩn:',
      20,
      y,
      170,
      5.2,
      { fontSize: scale.bodySize, lineHeight: scale.lineHeight },
    );
    await fitTextHeight(item7Heading, 5.2);
    page.push(item7Heading);
    y = Math.round((y + item7Heading.height + scale.rowGap * 0.7) * 100) / 100;

    // Measure bottom checkbox + Mục 8 & 9 block height first so we know exact Mục 7 safe height budget!
    async function buildItems8And9(
      startY: number,
    ): Promise<{ schemas: Schema[]; bottomY: number }> {
      const out: Schema[] = [];
      let cy = startY;
      const dotGap = Math.max(0.5, scale.rowGap * 0.65);

      const item8Heading = createTextSchema(
        'p1_history_heading',
        '8. Lịch sử hình thành của chủ thể (nêu các giai đoạn hình thành và phát triển):',
        20,
        cy,
        170,
        5.0,
        { fontSize: scale.bodySize, lineHeight: scale.lineHeight },
      );
      await fitTextHeight(item8Heading, 5.0);
      out.push(item8Heading);
      cy = Math.round((cy + item8Heading.height + dotGap) * 100) / 100;

      for (const idx of [1, 2]) {
        const dot = createTextSchema(`p1_history_dot_${idx}`, '', 20, cy, 170, 4.8, {
          fontSize: scale.bodySize,
          lineHeight: scale.lineHeight,
        });
        dot.content = await dottedLeader('', dot);
        await fitTextHeight(dot, 4.8);
        out.push(dot);
        cy = Math.round((cy + dot.height + dotGap) * 100) / 100;
      }

      const item9Heading = createTextSchema(
        'p1_org_heading',
        '9. Cơ cấu tổ chức của chủ thể:',
        20,
        cy,
        170,
        5.0,
        { fontSize: scale.bodySize, lineHeight: scale.lineHeight },
      );
      await fitTextHeight(item9Heading, 5.0);
      out.push(item9Heading);
      cy = Math.round((cy + item9Heading.height + dotGap) * 100) / 100;

      const orgDot = createTextSchema('p1_org_dot', '', 20, cy, 170, 4.8, {
        fontSize: scale.bodySize,
        lineHeight: scale.lineHeight,
      });
      orgDot.content = await dottedLeader('', orgDot);
      await fitTextHeight(orgDot, 4.8);
      out.push(orgDot);
      cy = Math.round((cy + orgDot.height) * 100) / 100;

      return { schemas: out, bottomY: cy };
    }

    const checkHeaderLeft = createTextSchema('check_guide_left', 'Đánh dấu (', 20, 0, 26, 5.2, {
      fontSize: scale.bodySize,
      lineHeight: scale.lineHeight,
    });
    const leftCheckW = await measureSingleLineWidth('Đánh dấu (', checkHeaderLeft);
    const checkProbe = await buildCheckboxRows(
      PAGE1_CHECKBOX_ROWS,
      6.5,
      scale.bodySize,
      scale.lineHeight,
      scale.checkGap,
      'probe',
    );
    const items89Probe = await buildItems8And9(checkProbe.bottomY + 0.5);
    const bottomBlockHeight = items89Probe.bottomY + 1.5;
    const item7MaxBottom = Math.round((PAGE_SAFE_BOTTOM - bottomBlockHeight) * 100) / 100;

    let descriptionOverflowed = false;
    if (!productName && !productDescription) {
      for (const idx of [1, 2]) {
        const dotLine = createTextSchema(`product_spec_blank_${idx}`, '', 20, y, 170, 5.2, {
          fontSize: scale.bodySize,
          lineHeight: scale.lineHeight,
        });
        dotLine.content = await dottedLeader('', dotLine);
        await fitTextHeight(dotLine, 5.2);
        page.push(dotLine);
        y = Math.round((y + dotLine.height + scale.rowGap * 0.6) * 100) / 100;
      }
    } else {
      if (productName) {
        const prodNameSchema = createTextSchema('product_name', productName, 20, y, 170, 5.2, {
          fontName: 'Times New Roman Bold',
          fontSize: scale.valueSize,
          lineHeight: 1.15,
        });
        await fitTextHeight(prodNameSchema, 5.2);
        page.push(prodNameSchema);
        y = Math.round((y + prodNameSchema.height + scale.rowGap * 0.6) * 100) / 100;
      }
      if (productDescription) {
        const descSchema = createTextSchema(
          'product_description',
          productDescription,
          20,
          y,
          170,
          5.2,
          {
            fontName: 'Times New Roman',
            fontSize: Math.min(scale.bodySize, 11.6),
            lineHeight: 1.15,
          },
        );
        await fitTextHeight(descSchema, 5.2);
        if (y + descSchema.height <= item7MaxBottom) {
          page.push(descSchema);
          y = Math.round((y + descSchema.height + scale.rowGap) * 100) / 100;
        } else {
          descriptionOverflowed = true;
          const noteSchema = createTextSchema(
            'product_description_continuation_note',
            '(Mô tả chi tiết xem trang tiếp nối)',
            20,
            y,
            170,
            5.2,
            {
              fontName: 'Times New Roman Italic',
              fontSize: Math.min(scale.bodySize, 11.6),
              lineHeight: 1.15,
            },
          );
          await fitTextHeight(noteSchema, 5.2);
          page.push(noteSchema);
          y = Math.round((y + noteSchema.height + scale.rowGap) * 100) / 100;
        }
      }
    }

    y = Math.round((y + 1.2) * 100) / 100;

    // Đánh dấu (✓) vào mục tương ứng:
    const guideLeft = createTextSchema('check_guide_left', 'Đánh dấu (', 20, y, leftCheckW, 5.2, {
      fontSize: scale.bodySize,
      lineHeight: scale.lineHeight,
    });
    await fitTextHeight(guideLeft, 5.2);
    const markW = 3.2;
    const markX = Math.round((20 + leftCheckW + 0.3) * 100) / 100;
    const guideMark: Schema = {
      name: 'check_guide_svg',
      type: 'svg',
      readOnly: true,
      content: CHECKMARK_SVG,
      position: { x: markX, y: Math.round((y + 0.8) * 100) / 100 },
      width: markW,
      height: markW,
    };
    const rightX = Math.round((markX + markW + 0.3) * 100) / 100;
    const guideRight = createTextSchema(
      'check_guide_right',
      ') vào mục tương ứng:',
      rightX,
      y,
      Math.max(40, Math.round((190 - rightX) * 100) / 100),
      5.2,
      { fontSize: scale.bodySize, lineHeight: scale.lineHeight },
    );
    await fitTextHeight(guideRight, 5.2);
    page.push(guideLeft, guideMark, guideRight);
    y =
      Math.round((y + Math.max(guideLeft.height, guideRight.height) + scale.checkGap) * 100) / 100;

    const checks = await buildCheckboxRows(
      PAGE1_CHECKBOX_ROWS,
      y,
      scale.bodySize,
      scale.lineHeight,
      scale.checkGap,
      'p1_check',
    );
    page.push(...checks.schemas);

    const items89 = await buildItems8And9(Math.round((checks.bottomY + 0.5) * 100) / 100);
    page.push(...items89.schemas);

    return { page, bottomY: items89.bottomY, descriptionOverflowed };
  }

  const page1Scales = [
    { bodySize: 11.4, valueSize: 11.2, lineHeight: 1.12, rowGap: 1.0, checkGap: 0.9 },
    { bodySize: 10.8, valueSize: 10.6, lineHeight: 1.08, rowGap: 0.8, checkGap: 0.7 },
    { bodySize: 10.2, valueSize: 10.0, lineHeight: 1.06, rowGap: 0.65, checkGap: 0.55 },
    { bodySize: 9.6, valueSize: 9.2, lineHeight: 1.04, rowGap: 0.5, checkGap: 0.45 },
    { bodySize: 9.0, valueSize: 8.6, lineHeight: 1.02, rowGap: 0.4, checkGap: 0.35 },
  ];

  let page1Result: Awaited<ReturnType<typeof renderPage1>> | null = null;
  for (const scale of page1Scales) {
    const res = await renderPage1(scale);
    page1Result = res;
    if (res.bottomY <= PAGE_SAFE_BOTTOM) break;
  }
  if (!page1Result || page1Result.bottomY > 297) {
    throw new Error('Nội dung phần thông tin chung vượt khổ trang 1 của Mẫu số 02.');
  }

  // ==================== PAGE 2 ====================
  const page2: Schema[] = [];
  let y2 = 18;

  // Phần II
  const part2Label = createTextSchema('p2_section2_label', 'Phần II', 20, y2, 170, 5.2, {
    fontName: 'Times New Roman Bold',
    fontSize: 12.2,
    alignment: 'center',
    lineHeight: 1.15,
  });
  await fitTextHeight(part2Label, 5.2);
  page2.push(part2Label);
  y2 = Math.round((y2 + part2Label.height + 0.3) * 100) / 100;

  const part2Title = createTextSchema(
    'p2_section2_title',
    'KẾT QUẢ THỰC HIỆN PHƯƠNG ÁN SẢN XUẤT KINH DOANH',
    20,
    y2,
    170,
    5.4,
    { fontName: 'Times New Roman Bold', fontSize: 12.4, alignment: 'center', lineHeight: 1.15 },
  );
  await fitTextHeight(part2Title, 5.4);
  page2.push(part2Title);
  y2 = Math.round((y2 + part2Title.height + 1.8) * 100) / 100;

  const part2Paragraphs = [
    'Nội dung yêu cầu: Đánh giá kết quả triển khai phương án sản xuất, kinh doanh của chủ thể theo Phương án sản xuất, kinh doanh khi tham gia OCOP.',
    'Lưu ý: trình bày rõ một số nội dung sau:',
    '- Tổ chức vùng nguyên liệu, công nghệ sản xuất, sơ chế, chế biến, đóng gói sản phẩm của chủ thể.',
    '- Sự thay đổi về chất lượng sản phẩm: chất lượng, tiêu chuẩn chất lượng, bao bì, nhãn mác, hình thức đóng gói,...',
    '- Thị trường phân phối sản phẩm.',
    '- Kết quả sản xuất, kinh doanh: doanh thu, lợi nhuận.',
  ];
  for (const [idx, text] of part2Paragraphs.entries()) {
    const p = createTextSchema(`p2_part2_p_${idx + 1}`, text, 26, y2, 164, 5.0, {
      fontSize: 11.8,
      lineHeight: 1.15,
    });
    await fitTextHeight(p, 5.0);
    page2.push(p);
    y2 = Math.round((y2 + p.height + 1.0) * 100) / 100;
  }

  y2 = Math.round((y2 + 1.5) * 100) / 100;

  // Phần III
  const part3Label = createTextSchema('p2_section3_label', 'Phần III', 20, y2, 170, 5.2, {
    fontName: 'Times New Roman Bold',
    fontSize: 12.2,
    alignment: 'center',
    lineHeight: 1.15,
  });
  await fitTextHeight(part3Label, 5.2);
  page2.push(part3Label);
  y2 = Math.round((y2 + part3Label.height + 0.3) * 100) / 100;

  const part3Title = createTextSchema(
    'p2_section3_title',
    'ĐÁNH GIÁ KẾT QUẢ THỰC HIỆN THEO BỘ TIÊU CHÍ SẢN PHẨM OCOP',
    20,
    y2,
    170,
    5.4,
    { fontName: 'Times New Roman Bold', fontSize: 12.4, alignment: 'center', lineHeight: 1.15 },
  );
  await fitTextHeight(part3Title, 5.4);
  page2.push(part3Title);
  y2 = Math.round((y2 + part3Title.height + 1.8) * 100) / 100;

  const part3Bullets = [
    '- Căn cứ vào Bộ tiêu chí đánh giá, phân hạng sản phẩm OCOP tương ứng với sản phẩm đăng ký, chủ thể tự đánh giá về kết quả (điểm số) có thể đạt theo thứ tự từng tiêu chí.',
    '- Mô tả, chứng minh về kết quả tương ứng (mô tả, tài liệu minh chứng cho nội dung mô tả, được sắp xếp theo thứ tự các chỉ tiêu trong Bộ tiêu chí).',
    '- Tài liệu minh chứng kèm theo vào phụ lục của Báo cáo, tham khảo hướng dẫn theo bảng dưới đây:',
  ];
  for (const [idx, text] of part3Bullets.entries()) {
    const p = createTextSchema(`p2_part3_p_${idx + 1}`, text, 26, y2, 164, 5.0, {
      fontSize: 11.8,
      lineHeight: 1.15,
    });
    await fitTextHeight(p, 5.0);
    page2.push(p);
    y2 = Math.round((y2 + p.height + 1.0) * 100) / 100;
  }

  y2 = Math.round((y2 + 1.2) * 100) / 100;

  // Measure all 15 table rows with real font metrics
  const COL_X = [20, 32, 88] as const;
  const COL_W = [12, 56, 102] as const;
  const TABLE_FONT_SIZE = 10.6;
  const TABLE_LINE_HEIGHT = 1.14;

  async function measureCellHeight(text: string, width: number, bold = false): Promise<number> {
    const probe = tableCell('probe', text, 0, 0, width, 1, {
      bold,
      fontSize: TABLE_FONT_SIZE,
      lineHeight: TABLE_LINE_HEIGHT,
    });
    const measured = await measureTextHeight({ value: text, schema: probe, font, _cache: cache });
    return Math.max(6.4, Math.ceil((measured + 2.2) * 100) / 100);
  }

  const headerH = Math.max(
    await measureCellHeight('TT', COL_W[0], true),
    await measureCellHeight('Nội dung', COL_W[1], true),
    await measureCellHeight('Yêu cầu', COL_W[2], true),
  );
  const rowHeights = await Promise.all(
    EVIDENCE_ROWS.map(async (row) =>
      Math.max(
        await measureCellHeight('-', COL_W[0]),
        await measureCellHeight(row.content, COL_W[1]),
        await measureCellHeight(row.requirement, COL_W[2]),
      ),
    ),
  );

  function pushTableHeader(targetPage: Schema[], yTop: number, prefix: string): number {
    targetPage.push(
      tableCell(`${prefix}_h_tt`, 'TT', COL_X[0], yTop, COL_W[0], headerH, {
        bold: true,
        alignment: 'center',
        fontSize: TABLE_FONT_SIZE,
        lineHeight: TABLE_LINE_HEIGHT,
      }),
      tableCell(`${prefix}_h_content`, 'Nội dung', COL_X[1], yTop, COL_W[1], headerH, {
        bold: true,
        alignment: 'center',
        fontSize: TABLE_FONT_SIZE,
        lineHeight: TABLE_LINE_HEIGHT,
      }),
      tableCell(`${prefix}_h_req`, 'Yêu cầu', COL_X[2], yTop, COL_W[2], headerH, {
        bold: true,
        alignment: 'center',
        fontSize: TABLE_FONT_SIZE,
        lineHeight: TABLE_LINE_HEIGHT,
        lastColumn: true,
      }),
    );
    return Math.round((yTop + headerH) * 100) / 100;
  }

  function pushTableRow(
    targetPage: Schema[],
    rowIdx: number,
    yTop: number,
    height: number,
    bottomRow: boolean,
  ): number {
    const row = EVIDENCE_ROWS[rowIdx];
    targetPage.push(
      tableCell(`tbl_r${rowIdx + 1}_tt`, '-', COL_X[0], yTop, COL_W[0], height, {
        alignment: 'center',
        fontSize: TABLE_FONT_SIZE,
        lineHeight: TABLE_LINE_HEIGHT,
        bottomRow,
      }),
      tableCell(`tbl_r${rowIdx + 1}_content`, row.content, COL_X[1], yTop, COL_W[1], height, {
        alignment: 'left',
        fontSize: TABLE_FONT_SIZE,
        lineHeight: TABLE_LINE_HEIGHT,
        bottomRow,
      }),
      tableCell(`tbl_r${rowIdx + 1}_req`, row.requirement, COL_X[2], yTop, COL_W[2], height, {
        alignment: 'left',
        fontSize: TABLE_FONT_SIZE,
        lineHeight: TABLE_LINE_HEIGHT,
        lastColumn: true,
        bottomRow,
      }),
    );
    return Math.round((yTop + height) * 100) / 100;
  }

  y2 = pushTableHeader(page2, y2, 'p2');
  let splitRowIndex = 0;
  while (splitRowIndex < EVIDENCE_ROWS.length && y2 + rowHeights[splitRowIndex] <= 284) {
    const nextFits =
      splitRowIndex + 1 < EVIDENCE_ROWS.length &&
      y2 + rowHeights[splitRowIndex] + rowHeights[splitRowIndex + 1] <= 284;
    y2 = pushTableRow(page2, splitRowIndex, y2, rowHeights[splitRowIndex], !nextFits);
    splitRowIndex++;
  }

  // ==================== PAGE 3 ====================
  const page3: Schema[] = [];
  let y3 = 18;
  y3 = pushTableHeader(page3, y3, 'p3');
  for (let idx = splitRowIndex; idx < EVIDENCE_ROWS.length; idx++) {
    const isLast = idx === EVIDENCE_ROWS.length - 1;
    y3 = pushTableRow(page3, idx, y3, rowHeights[idx], isLast);
  }
  y3 = Math.round((y3 + 4.5) * 100) / 100;

  const reevalNote = createTextSchema(
    'p3_reeval_note',
    'Đối với sản phẩm đăng ký đánh giá, phân hạng lại: Cần rà soát, cập nhật những nội dung mới và đánh giá về những thay đổi, kết quả đạt được sau 3 năm được công nhận OCOP: về nguyên liệu, công nghệ sử dụng, bao bì, nhãn mác, công bố chất lượng, thị trường tiêu thụ, sản lượng, doanh thu; bổ sung các giấy tờ minh chứng pháp lý có thời hạn;....',
    26,
    y3,
    164,
    24,
    { fontSize: 11.8, lineHeight: 1.18 },
  );
  await fitTextHeight(reevalNote, 18);
  page3.push(reevalNote);
  y3 = Math.round((y3 + reevalNote.height + 4.0) * 100) / 100;

  const part4Label = createTextSchema('p3_section4_label', 'Phần IV', 20, y3, 170, 5.5, {
    fontName: 'Times New Roman Bold',
    fontSize: 12.2,
    alignment: 'center',
    lineHeight: 1.15,
  });
  await fitTextHeight(part4Label, 5.2);
  page3.push(part4Label);
  y3 = Math.round((y3 + part4Label.height + 0.3) * 100) / 100;

  const part4Title = createTextSchema(
    'p3_section4_title',
    'KẾ HOẠCH SẢN XUẤT, KINH DOANH',
    20,
    y3,
    170,
    5.8,
    { fontName: 'Times New Roman Bold', fontSize: 12.4, alignment: 'center', lineHeight: 1.15 },
  );
  await fitTextHeight(part4Title, 5.4);
  page3.push(part4Title);
  y3 = Math.round((y3 + part4Title.height + 2.4) * 100) / 100;

  const part4Prompt = createTextSchema(
    'p3_plan_prompt',
    'Trình bày những định hướng, kế hoạch của chủ sở hữu trong thời gian tới về phát triển sản phẩm, tổ chức sản xuất, thị trường.',
    26,
    y3,
    164,
    11,
    { fontSize: 11.8, lineHeight: 1.18 },
  );
  await fitTextHeight(part4Prompt, 9);
  page3.push(part4Prompt);
  y3 = Math.round((y3 + part4Prompt.height + 6.5) * 100) / 100;

  const sigDate = createTextSchema(
    'p3_signature_date',
    '…...., ngày…… tháng…… năm……',
    88,
    y3,
    102,
    5.5,
    { fontName: 'Times New Roman Italic', fontSize: 12.0, alignment: 'center', lineHeight: 1.15 },
  );
  await fitTextHeight(sigDate, 5.2);
  page3.push(sigDate);
  y3 = Math.round((y3 + sigDate.height + 0.6) * 100) / 100;

  const sigTitle = createTextSchema(
    'p3_signature_title',
    'ĐẠI DIỆN THEO PHÁP LUẬT CỦA CƠ SỞ',
    88,
    y3,
    102,
    5.8,
    { fontName: 'Times New Roman Bold', fontSize: 12.2, alignment: 'center', lineHeight: 1.15 },
  );
  await fitTextHeight(sigTitle, 5.4);
  page3.push(sigTitle);
  y3 = Math.round((y3 + sigTitle.height + 0.5) * 100) / 100;

  const sigNote = createTextSchema(
    'p3_signature_note',
    '(Ký, họ tên, đóng dấu)',
    88,
    y3,
    102,
    5.5,
    { fontName: 'Times New Roman Italic', fontSize: 12.0, alignment: 'center', lineHeight: 1.15 },
  );
  await fitTextHeight(sigNote, 5.2);
  page3.push(sigNote);
  y3 = Math.round((y3 + sigNote.height) * 100) / 100;

  if (y3 > PAGE_SAFE_BOTTOM) {
    throw new Error('Nội dung trang 3 của Mẫu số 02 vượt khổ trang A4.');
  }

  const schemas: Schema[][] = [page1Result.page, page2, page3];

  // ==================== CONTINUATION PAGES FOR LONG DESCRIPTION ====================
  if (page1Result.descriptionOverflowed && productDescription) {
    let seq = 0;
    const bodyProbe = createTextSchema('', '', 20, 0, 170, 1, {
      fontName: 'Times New Roman',
      fontSize: 12.0,
      lineHeight: 1.2,
    });
    const lines = await wrap(productDescription, bodyProbe);
    const lineHeightMm = Math.max(
      (await measure('Ấg', bodyProbe)).heights[0],
      bodyProbe.fontSize * bodyProbe.lineHeight * MM_PER_PT,
    );

    let offset = 0;
    while (offset < lines.length) {
      if (schemas.length >= MAX_PDFME_PAGES) {
        throw new Error('Nội dung mô tả vượt giới hạn 50 trang A4; không tạo PDF thiếu dữ liệu.');
      }
      const contPage: Schema[] = [];
      schemas.push(contPage);
      let cy = 20;

      const contTitle = createTextSchema(
        `desc_cont_title_${++seq}`,
        seq === 1
          ? 'TIẾP NỐI MỤC 7 — MÔ TẢ CHI TIẾT SẢN PHẨM'
          : 'TIẾP NỐI MỤC 7 — MÔ TẢ CHI TIẾT SẢN PHẨM (tiếp)',
        20,
        cy,
        170,
        6,
        { fontName: 'Times New Roman Bold', fontSize: 12.8, lineHeight: 1.15 },
      );
      await fitTextHeight(contTitle, 6);
      contPage.push(contTitle);
      cy = Math.round((cy + contTitle.height + 2.5) * 100) / 100;

      if (seq === 1 && productName) {
        const label = richTextField(
          `desc_cont_product_${seq}`,
          `Tên sản phẩm: **${escapeInlineMarkdown(productName)}**`,
          20,
          cy,
          170,
          5.8,
          { fontSize: 12.2, lineHeight: 1.15 },
        ) as TextSchema;
        await fitTextHeight(label, 5.8);
        contPage.push(label);
        cy = Math.round((cy + label.height + 3.0) * 100) / 100;
      }

      const count = Math.max(1, Math.floor((276 - cy) / lineHeightMm));
      const chunk = lines.slice(offset, offset + count).join('\n');
      const bodySchema = createTextSchema(`desc_cont_body_${seq}`, chunk, 20, cy, 170, 5.8, {
        fontName: 'Times New Roman',
        fontSize: 12.0,
        lineHeight: 1.2,
      });
      await fitTextHeight(bodySchema, 5.8);
      contPage.push(bodySchema);
      offset += count;
    }
  }

  const template: Template = {
    basePdf: structuredClone(A4_BASE_PDF),
    schemas,
    pdfmeVersion: '6.2.8',
  };
  return validateA4PdfmeLayout(template, template);
}
