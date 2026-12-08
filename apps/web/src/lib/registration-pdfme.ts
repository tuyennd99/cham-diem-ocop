import { PRODUCT_REGISTRATION_TYPE, type RegistrationPrintData } from '@ocop/shared';
import type { Font, Schema, Template } from '@pdfme/common';
import type { TextSchema } from '@pdfme/schemas/types';
import { measureTextHeight } from '@pdfme/schemas/utils';
import {
  A4_BASE_PDF,
  assertPdfmeTextFits,
  assertPrintFontsLoaded,
  buildPdfmeInputs,
  createFontMeasurer,
  createTextSchema,
  getTemplatePlacements,
  MAX_PDFME_PAGES,
  MM_PER_PT,
  PAGE_SAFE_BOTTOM,
  REGISTRATION_FONT_NAMES,
  validateA4PdfmeLayout,
} from './pdfme-a4';
import { displayProductCode } from './print-format';
import vectorTemplate from './registration-pdfme-template.json' with { type: 'json' };

export { REGISTRATION_FONT_NAMES };

const ALLOWED_IMAGE_DATA_URI = /^data:image\/(?:png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/u;
const CHECKMARK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 13l4.5 4.5L19 7" fill="none" stroke="#000000" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export type RegistrationManagementLevel = 'COMMUNE' | 'PROVINCE';

export interface RegistrationPdfmeOptions {
  includeInternalCode?: boolean;
  includeAttachments?: boolean;
  images?: Array<{ id: string; data: string }>;
  managementLevel?: RegistrationManagementLevel;
}

function textField(
  name: string,
  content: string,
  x: number,
  y: number,
  width: number,
  height: number,
  bold = false,
): TextSchema {
  return createTextSchema(name, content, x, y, width, height, {
    fontName: bold ? 'Times New Roman Bold' : 'Times New Roman',
  });
}

/** Map every schema's current content so pdfme generate() prints both editable and newly added blocks. */
export const buildRegistrationPdfInputs = buildPdfmeInputs;

function buildManagementFields(managementLevel: RegistrationManagementLevel): Schema[] {
  const managementPage = structuredClone(vectorTemplate.schemas[1] ?? []) as Schema[];
  for (const field of managementPage) field.readOnly = true;
  const communeHeading = managementPage.find((item) => item.name === 'commune_heading');
  const provinceHeading = managementPage.find((item) => item.name === 'province_heading');
  const shiftUp =
    communeHeading && provinceHeading
      ? Math.round((provinceHeading.position.y - communeHeading.position.y) * 100) / 100
      : 0;
  const filtered = managementPage.filter((item) =>
    managementLevel === 'PROVINCE'
      ? !item.name.startsWith('commune_')
      : !item.name.startsWith('province_'),
  );
  if (managementLevel === 'PROVINCE' && shiftUp > 0) {
    for (const item of filtered) {
      if (item.name.startsWith('province_')) {
        item.position.y = Math.round((item.position.y - shiftUp) * 100) / 100;
      }
    }
  }
  return filtered;
}

const isManagementLevelField = (name: string) =>
  name.startsWith('commune_') || name.startsWith('province_');

/** Synchronously swap Page 2's commune/province receipt section without rebuilding Page 1. */
export function applyRegistrationManagementLevel(
  template: Template,
  managementLevel: RegistrationManagementLevel,
): Template {
  const next = structuredClone(template);
  const page1 = (next.schemas[1] ?? []).filter((field) => !isManagementLevelField(field.name));
  const swapped = buildManagementFields(managementLevel).filter((field) =>
    isManagementLevelField(field.name),
  );
  next.schemas[1] = [...page1, ...swapped];
  return next;
}

/** Pure conversion: the endpoint has already resolved the submission snapshot. */
export async function buildRegistrationTemplate(
  data: RegistrationPrintData,
  font: Font,
  options: RegistrationPdfmeOptions = {},
): Promise<Template> {
  assertPrintFontsLoaded(font);
  const template: Template = {
    basePdf: structuredClone(A4_BASE_PDF),
    schemas: structuredClone(vectorTemplate.schemas),
    pdfmeVersion: vectorTemplate.pdfmeVersion,
  };
  for (const field of template.schemas.flat()) {
    field.readOnly = true;
  }

  template.schemas[1] = buildManagementFields(options.managementLevel ?? 'COMMUNE');

  const page0 = template.schemas[0];
  const fields = new Map(page0.map((field) => [field.name, field]));
  const originalYs = new Map(page0.map((field) => [field, field.position.y]));
  const measurer = createFontMeasurer(font);
  const { cache, measure, measureSingleLineWidth, dottedLeader, fitTextHeight, wrap } = measurer;

  function shiftBelow(thresholdOriginalY: number, deltaY: number) {
    if (deltaY <= 0.01) return;
    for (const item of page0) {
      const baseY = originalYs.get(item);
      if (baseY !== undefined && baseY > thresholdOriginalY + 0.01) {
        item.position.y = Math.round((item.position.y + deltaY) * 100) / 100;
      }
    }
  }

  const { formData } = data;
  const filledValueFields: Array<{
    schema: TextSchema;
    baseHeight: number;
    originalY: number;
  }> = [];

  const region = fields.get('form_region') as TextSchema;
  const regionOriginalY = originalYs.get(region)!;
  const provinceValue = String(formData.provinceName ?? '').trim();
  const yearValue = String(formData.assessmentYear ?? '').trim();
  region.content = `của tỉnh ${provinceValue || '...'} năm ${yearValue || '...'}`;
  region.lineHeight = 1.15;
  const regionBaseHeight = region.height;
  shiftBelow(regionOriginalY, await fitTextHeight(region, regionBaseHeight));
  filledValueFields.push({
    schema: region,
    baseHeight: regionBaseHeight,
    originalY: regionOriginalY,
  });

  const rows: Array<Array<[string, string]>> = [
    [['unit_name', String(formData.entityName ?? '').trim()]],
    [['representative_name', String(formData.representativeName ?? '').trim()]],
    [['representative_title', String(formData.representativeTitle ?? '').trim()]],
    [['contact_address', String(formData.contactAddress ?? '').trim()]],
    [
      ['phone', String(formData.phone ?? '').trim()],
      ['email', String(formData.email ?? '').trim()],
    ],
    [['product_name', String(data.product.name ?? '').trim()]],
  ];

  async function applyBoldValueRow(entries: Array<[string, string]>) {
    let rowExtra = 0;
    let rowOriginalY = 0;
    for (const [name, value] of entries) {
      const field = fields.get(name) as TextSchema;
      const baseHeight = field.height;
      rowOriginalY = originalYs.get(field)!;
      const prefix = (field.content ?? '').replace(/\.+$/u, '');
      if (!value) {
        field.content = await dottedLeader(prefix, field);
        continue;
      }
      const labelWidth = await measureSingleLineWidth(prefix, field);
      const labelSchema: TextSchema = {
        ...structuredClone(field),
        name: `${name}_label`,
        content: prefix,
        width: labelWidth,
        fontName: 'Times New Roman',
        readOnly: true,
      };
      const gap = 1.2;
      const valueX = Math.round((field.position.x + labelWidth + gap) * 100) / 100;
      const valueWidth = Math.max(20, Math.round((field.width - labelWidth - gap) * 100) / 100);
      const fieldIndex = page0.indexOf(field);
      page0.splice(fieldIndex, 0, labelSchema);
      originalYs.set(labelSchema, rowOriginalY);

      field.position.x = valueX;
      field.width = valueWidth;
      field.fontName = 'Times New Roman Bold';
      field.lineHeight = 1.15;
      field.content = value;
      const extra = await fitTextHeight(field, baseHeight);
      if (extra > rowExtra) rowExtra = extra;
      filledValueFields.push({ schema: field, baseHeight, originalY: rowOriginalY });
    }
    shiftBelow(rowOriginalY, rowExtra);
  }

  for (const row of rows) {
    await applyBoldValueRow(row);
  }

  const classification = (
    data.category.classification.filter(Boolean).join(' · ') || data.category.name
  ).trim();
  const classificationField = fields.get('classification_continuation') as TextSchema;
  const classificationOriginalY = originalYs.get(classificationField)!;
  const classificationBaseHeight = classificationField.height;
  if (classification) {
    classificationField.fontName = 'Times New Roman Bold';
    classificationField.lineHeight = 1.15;
    classificationField.content = classification;
    const extra = await fitTextHeight(classificationField, classificationBaseHeight);
    shiftBelow(classificationOriginalY, extra);
    filledValueFields.push({
      schema: classificationField,
      baseHeight: classificationBaseHeight,
      originalY: classificationOriginalY,
    });
  } else {
    classificationField.content = await dottedLeader('', classificationField);
  }

  await applyBoldValueRow([
    [
      'sample_quantity',
      formData.sampleQuantity === undefined || formData.sampleQuantity === null
        ? ''
        : String(formData.sampleQuantity).trim(),
    ],
  ]);

  // If extreme multi-line values push Page 1 past the A4 bottom margin, shrink only wrapped value fields.
  const pageBottom = () => Math.max(...page0.map((item) => item.position.y + item.height));
  if (pageBottom() > PAGE_SAFE_BOTTOM) {
    for (const fontSize of [11.5, 10.5, 9.5, 8.5, 8]) {
      let reducedAny = false;
      for (const entry of filledValueFields) {
        if (entry.schema.height <= entry.baseHeight + 0.05) continue;
        if (entry.schema.fontSize <= fontSize) continue;
        const previousHeight = entry.schema.height;
        entry.schema.fontSize = fontSize;
        entry.schema.height = entry.baseHeight;
        await fitTextHeight(entry.schema, entry.baseHeight);
        const delta = entry.schema.height - previousHeight;
        if (delta < -0.01) {
          reducedAny = true;
          for (const item of page0) {
            const baseY = originalYs.get(item);
            if (baseY !== undefined && baseY > entry.originalY + 0.01) {
              item.position.y = Math.round((item.position.y + delta) * 100) / 100;
            }
          }
        }
      }
      if (!reducedAny || pageBottom() <= PAGE_SAFE_BOTTOM) break;
    }
  }

  const selectedBox = {
    [PRODUCT_REGISTRATION_TYPE.FIRST]: 'registration_first_box',
    [PRODUCT_REGISTRATION_TYPE.UPGRADE]: 'registration_upgrade_box',
    [PRODUCT_REGISTRATION_TYPE.REASSESSMENT]: 'registration_reassessment_box',
  }[formData.registrationType!];
  if (selectedBox) {
    const box = fields.get(selectedBox)!;
    const inset = 0.4;
    page0.push({
      name: 'registration_selected_mark',
      type: 'svg',
      readOnly: true,
      content: CHECKMARK_SVG,
      position: { x: box.position.x + inset, y: box.position.y + inset },
      width: Math.max(2, box.width - inset * 2),
      height: Math.max(2, box.height - inset * 2),
      registrationBoxName: selectedBox,
    });
  }
  if (data.isDraft) {
    page0.push({
      ...textField('draft_mark', 'BẢN NHÁP', 164, 18, 36, 6, true),
      fontSize: 11,
    });
  }

  let appendixPage: Schema[] | null = null;
  let y = 0;
  let sequence = 0;
  function newAppendix(title: string) {
    if (template.schemas.length >= MAX_PDFME_PAGES)
      throw new Error('Nội dung vượt giới hạn 50 trang A4; không tạo PDF thiếu dữ liệu.');
    appendixPage = [];
    template.schemas.push(appendixPage);
    appendixPage.push(textField(`appendix_title_${++sequence}`, title, 20, 20, 170, 8, true));
    y = 34;
  }

  async function appendText(label: string, value: string, title: string) {
    const schema = textField('', '', 20, 0, 170, 1);
    const lines = await wrap(value, schema);
    const lineHeight = Math.max(
      (await measure('Ag', schema)).heights[0],
      schema.fontSize * schema.lineHeight * MM_PER_PT,
    );
    let offset = 0;
    while (offset < lines.length) {
      if (!appendixPage || y + 22 + lineHeight > 275) newAppendix(title);
      const heading = textField(
        `appendix_label_${++sequence}`,
        `${label}${offset ? ' (tiếp)' : ''}`,
        20,
        y,
        170,
        8,
        true,
      );
      const labelHeight = await measureTextHeight({
        value: heading.content!,
        schema: heading,
        font,
        _cache: cache,
      });
      heading.height = Math.max(8, labelHeight + 1);
      if (y + heading.height + lineHeight + 3 > 275) newAppendix(title);
      heading.position.y = y;
      appendixPage!.push(heading);
      y += heading.height + 1;
      const count = Math.min(lines.length - offset, Math.floor((275 - y - 2) / lineHeight));
      const content = lines.slice(offset, offset + count).join('\n');
      const height = count * lineHeight + 1;
      appendixPage!.push({
        ...schema,
        name: `appendix_value_${++sequence}`,
        content,
        position: { x: 20, y },
        height,
      });
      y += height + 4;
      offset += count;
    }
  }

  if (options.includeAttachments) {
    const title = 'PHỤ LỤC ẢNH VÀ DANH SÁCH TỆP';
    newAppendix(title);
    if (!data.attachments.length) await appendText('Danh sách tệp', 'Chưa có tệp đính kèm.', title);
    for (const [index, attachment] of data.attachments.entries()) {
      await appendText(
        `Tệp ${index + 1}`,
        `${attachment.fileName}\nLoại: ${attachment.type === 'IMAGE' ? 'Ảnh sản phẩm' : 'Tài liệu minh chứng'}`,
        title,
      );
    }
    const seenImages = new Set<string>();
    for (const image of options.images ?? []) {
      const attachment = data.attachments.find(
        (item) => item.id === image.id && item.type === 'IMAGE',
      );
      if (!attachment || seenImages.has(image.id) || !ALLOWED_IMAGE_DATA_URI.test(image.data)) {
        throw new Error('Ảnh phụ lục phải là dữ liệu PNG/JPEG đã được cấp quyền của hồ sơ.');
      }
      seenImages.add(image.id);
      await appendText('Ảnh sản phẩm', attachment.fileName, title);
      if (y + 135 > 275) newAppendix(title);
      appendixPage!.push({
        name: `attachment_image_${++sequence}`,
        type: 'image',
        readOnly: true,
        content: image.data,
        position: { x: 20, y },
        width: 170,
        height: 130,
        objectFit: 'contain',
        objectPosition: 'center center',
      });
      y += 135;
    }
  }
  if (options.includeInternalCode && (data.product.code || data.product.codeNumber != null)) {
    const title = 'THÔNG TIN MÃ HỒ SƠ NỘI BỘ';
    newAppendix(title);
    await appendText(
      data.product.codeFromCurrentProduct ? 'Mã hồ sơ hiện tại' : 'Mã hồ sơ',
      displayProductCode(data.product),
      title,
    );
    await appendText('Tên sản phẩm', data.product.name, title);
  }
  return validateRegistrationLayout(template, template);
}

/** Reject changes to business text, filenames, image bytes, identity or visibility. */
export function validateRegistrationLayout(candidate: unknown, baseline: Template): Template {
  const safe = validateA4PdfmeLayout(candidate, baseline);
  const originals = new Map(baseline.schemas.flat().map((field) => [field.name, field]));
  const placements = getTemplatePlacements(safe);
  const anchor = placements.get('registration_label')!;
  const originalAnchor = originals.get('registration_label')!;
  const dx = anchor.field.position.x - originalAnchor.position.x;
  const dy = anchor.field.position.y - originalAnchor.position.y;
  // A checkbox moved beside another label changes its meaning, even with locked text.
  for (const original of originals.values()) {
    if (!original.name.startsWith('registration_')) continue;
    const moved = placements.get(original.name)!;
    if (
      moved.pageIndex !== anchor.pageIndex ||
      Math.abs(moved.field.position.x - original.position.x - dx) > 0.2 ||
      Math.abs(moved.field.position.y - original.position.y - dy) > 0.2
    )
      throw new Error('Các loại đăng ký và dấu chọn phải di chuyển cùng nhóm để giữ đúng ý nghĩa.');
  }
  const mark = placements.get('registration_selected_mark');
  if (mark) {
    const box = placements.get(String(mark.field.registrationBoxName))!;
    if (
      !box ||
      mark.pageIndex !== box.pageIndex ||
      mark.field.position.x < box.field.position.x - 0.2 ||
      mark.field.position.y < box.field.position.y - 0.2 ||
      mark.field.position.x + mark.field.width > box.field.position.x + box.field.width + 0.2 ||
      mark.field.position.y + mark.field.height > box.field.position.y + box.field.height + 0.2
    )
      throw new Error('Dấu chọn phải nằm trong đúng ô loại đăng ký của hồ sơ.');
  }
  return safe;
}

const isDynamicAppendixField = (name: string) =>
  name.startsWith('appendix_') || name.startsWith('attachment_image_');

/** Keep edited main-form pages when appendices or management-level sections change. */
export function mergeRegistrationAppendices(current: Template, nextBaseline: Template): Template {
  const nextNames = new Set(nextBaseline.schemas.flat().map((field) => field.name));
  const preservedPages = current.schemas.map((page) =>
    page.filter((field) => !isDynamicAppendixField(field.name) && nextNames.has(field.name)),
  );
  while (preservedPages.length > 2 && preservedPages[preservedPages.length - 1].length === 0) {
    preservedPages.pop();
  }
  const preservedNames = new Set(preservedPages.flat().map((field) => field.name));
  if (preservedPages.length < 2) preservedPages.push([]);
  for (const field of nextBaseline.schemas[1] ?? []) {
    if (!isDynamicAppendixField(field.name) && !preservedNames.has(field.name)) {
      preservedPages[1].push(structuredClone(field));
    }
  }
  const appendixPages = nextBaseline.schemas
    .map((page) => page.filter((field) => isDynamicAppendixField(field.name)))
    .filter((page) => page.length > 0);
  const merged: Template = {
    ...structuredClone(nextBaseline),
    schemas: [...structuredClone(preservedPages), ...structuredClone(appendixPages)],
  };
  return validateRegistrationLayout(merged, nextBaseline);
}

/** Use the same font metrics as the PDF renderer before exporting PDF. */
export const assertRegistrationTextFits = assertPdfmeTextFits;
