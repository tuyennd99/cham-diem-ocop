import type { Font, Schema, Template } from '@pdfme/common';
import { getDynamicLayoutForText } from '@pdfme/schemas/texts';
import type { TextSchema } from '@pdfme/schemas/types';
import { measureTextHeight } from '@pdfme/schemas/utils';

export const REGISTRATION_FONT_NAMES = [
  'Times New Roman',
  'Times New Roman Bold',
  'Times New Roman Italic',
  'Times New Roman Bold Italic',
] as const;

export const A4_BASE_PDF = {
  width: 210,
  height: 297,
  padding: [0, 0, 0, 0] as [number, number, number, number],
};

export const MAX_PDFME_PAGES = 50;
export const MM_PER_PT = 25.4 / 72;
export const PAGE_SAFE_BOTTOM = 286;
export const CHECKMARK_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M5 13l4.5 4.5L19 7" fill="none" stroke="#000000" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function escapeInlineMarkdown(value: string): string {
  return value.replace(/[\\*_[\]`]/gu, (ch) => `\\${ch}`);
}

export function printedSchemaText(field: Schema): string {
  const raw = typeof field.content === 'string' ? field.content : '';
  if ((field as { textFormat?: string }).textFormat !== 'inline-markdown') return raw;
  return raw
    .replace(/\\([\\*_[\]`])/gu, '$1')
    .replace(/\*\*([^*]+)\*\*/gu, '$1')
    .replace(/\*([^*]+)\*/gu, '$1');
}

export interface StyledSegment {
  text: string;
  fontName?: (typeof REGISTRATION_FONT_NAMES)[number];
}

export function assertPrintFontsLoaded(font: Font): void {
  for (const name of REGISTRATION_FONT_NAMES) {
    if (!font[name]) throw new Error(`Chưa nạp phông chữ ${name}.`);
  }
}

export function buildPdfmeInputs(template: Template): Record<string, string> {
  return Object.fromEntries(
    template.schemas
      .flat()
      .map((field) => [field.name, typeof field.content === 'string' ? field.content : '']),
  );
}

export function createTextSchema(
  name: string,
  content: string,
  x: number,
  y: number,
  width: number,
  height: number,
  options: {
    fontName?: (typeof REGISTRATION_FONT_NAMES)[number];
    fontSize?: number;
    alignment?: 'left' | 'center' | 'right' | 'justify';
    lineHeight?: number;
  } = {},
): TextSchema {
  return {
    name,
    type: 'text',
    readOnly: true,
    content,
    position: { x, y },
    width,
    height,
    fontName: options.fontName ?? 'Times New Roman',
    fontSize: options.fontSize ?? 12.8,
    alignment: options.alignment ?? 'left',
    verticalAlignment: 'top',
    lineHeight: options.lineHeight ?? 1.2,
    characterSpacing: 0,
    fontColor: '#000000',
    backgroundColor: '',
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    fontVariantFallback: 'error',
  };
}

export function createFontMeasurer(font: Font) {
  const cache = new Map<string | number, unknown>();

  const measure = (value: string, schema: TextSchema) =>
    getDynamicLayoutForText(value, {
      schema: { ...schema, height: 0.001, overflow: 'expand' },
      basePdf: A4_BASE_PDF,
      options: { font },
      _cache: cache,
    });

  const oneLine = async (value: string, schema: TextSchema) =>
    !/[\r\n]/u.test(value) && (await measure(value, schema)).heights.length === 1;

  async function measureSingleLineWidth(label: string, schema: TextSchema): Promise<number> {
    if (!label) return 0;
    let low = 1;
    let high = Math.max(schema.width, 190);
    for (let step = 0; step < 14; step++) {
      const mid = (low + high) / 2;
      if (await oneLine(label, { ...schema, width: mid })) high = mid;
      else low = mid;
    }
    return Math.ceil((high + 0.5) * 100) / 100;
  }

  async function dottedLeader(prefix: string, schema: TextSchema): Promise<string> {
    const measuring = { ...schema, width: schema.width - 0.8 };
    let low = 0;
    let high = 512;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      if (await oneLine(prefix + '.'.repeat(mid), measuring)) low = mid;
      else high = mid - 1;
    }
    return prefix + '.'.repeat(low);
  }

  async function fitTextHeight(schema: TextSchema, baseHeight: number): Promise<number> {
    const measured = await measureTextHeight({
      value: schema.content ?? '',
      schema,
      font,
      _cache: cache,
    });
    const nextHeight = Math.max(baseHeight, Math.ceil((measured + 0.6) * 100) / 100);
    const extra = Math.max(0, nextHeight - schema.height);
    schema.height = nextHeight;
    return extra;
  }

  async function wrap(value: string, schema: TextSchema): Promise<string[]> {
    const lines: string[] = [];
    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    for (const paragraph of value.replace(/\r\n?/gu, '\n').split('\n')) {
      const chars = Array.from(segmenter.segment(paragraph), (part) => part.segment);
      if (!chars.length) lines.push('');
      let offset = 0;
      while (offset < chars.length) {
        let low = 1;
        let high = chars.length - offset;
        while (low < high) {
          const mid = Math.ceil((low + high) / 2);
          if (await oneLine(chars.slice(offset, offset + mid).join(''), schema)) low = mid;
          else high = mid - 1;
        }
        if (!(await oneLine(chars.slice(offset, offset + low).join(''), schema)))
          throw new Error('Có ký tự không vừa khổ trang A4.');
        let end = offset + low;
        if (end < chars.length) {
          for (let index = end - 1; index > offset; index--) {
            if (/\s/u.test(chars[index])) {
              end = index + 1;
              break;
            }
          }
        }
        lines.push(chars.slice(offset, end).join(''));
        offset = end;
      }
    }
    return lines;
  }

  /** Lay out mixed regular/bold/italic inline runs across wrapped lines without overlap. */
  async function layoutInlineParagraph(
    prefix: string,
    segments: StyledSegment[],
    options: {
      x: number;
      y: number;
      width: number;
      firstLineIndent?: number;
      fontSize?: number;
      lineHeight?: number;
    },
  ): Promise<{ schemas: TextSchema[]; bottomY: number }> {
    const fontSize = options.fontSize ?? 12.5;
    const lineHeight = options.lineHeight ?? 1.25;
    const indent = options.firstLineIndent ?? 0;
    const baseSchema = createTextSchema('', '', options.x, options.y, options.width, 6, {
      fontSize,
      lineHeight,
    });
    const measuredSingleH = await measureTextHeight({
      value: 'Ấg',
      schema: baseSchema,
      font,
      _cache: cache,
    });
    const boxHeight = Math.max(
      Math.round(fontSize * lineHeight * MM_PER_PT * 100) / 100,
      Math.ceil((measuredSingleH + 0.05) * 100) / 100,
    );
    const lineAdvance = boxHeight;

    type Token = { text: string; fontName: (typeof REGISTRATION_FONT_NAMES)[number] };
    const tokens: Token[] = [];
    for (const seg of segments) {
      const fn = seg.fontName ?? 'Times New Roman';
      for (const part of seg.text.split(/(\s+)/u)) {
        if (part) tokens.push({ text: part, fontName: fn });
      }
    }

    const lines: Token[][] = [];
    let currentLine: Token[] = [];
    let currentMaxWidth = options.width - indent;
    let currentUsed = 0;

    const pushLine = () => {
      while (currentLine.length > 0 && /^\s+$/u.test(currentLine[currentLine.length - 1].text)) {
        currentLine.pop();
      }
      if (currentLine.length > 0) lines.push(currentLine);
      currentLine = [];
      currentMaxWidth = options.width;
      currentUsed = 0;
    };

    const segmenter = new Intl.Segmenter('vi', { granularity: 'grapheme' });
    const splitWordToWidth = async (word: string, fontName: Token['fontName'], maxW: number) => {
      const chars = Array.from(segmenter.segment(word), (part) => part.segment);
      const chunks: string[] = [];
      let offset = 0;
      while (offset < chars.length) {
        let low = 1;
        let high = chars.length - offset;
        while (low < high) {
          const mid = Math.ceil((low + high) / 2);
          const candidate = chars.slice(offset, offset + mid).join('');
          if (await oneLine(candidate, { ...baseSchema, fontName, width: maxW })) low = mid;
          else high = mid - 1;
        }
        chunks.push(chars.slice(offset, offset + low).join(''));
        offset += low;
      }
      return chunks;
    };

    for (const token of tokens) {
      const isSpace = /^\s+$/u.test(token.text);
      if (isSpace && currentLine.length === 0) continue;
      const runWidth = await measureSingleLineWidth(token.text, {
        ...baseSchema,
        fontName: token.fontName,
        width: currentMaxWidth + 20,
      });
      if (currentUsed + runWidth <= currentMaxWidth || isSpace) {
        if (isSpace && currentUsed + runWidth > currentMaxWidth) {
          pushLine();
          continue;
        }
        currentLine.push(token);
        currentUsed += runWidth;
        continue;
      }
      if (currentLine.length > 0) {
        pushLine();
      }
      const lineWidth = await measureSingleLineWidth(token.text, {
        ...baseSchema,
        fontName: token.fontName,
        width: currentMaxWidth + 20,
      });
      if (lineWidth <= currentMaxWidth) {
        currentLine.push(token);
        currentUsed = lineWidth;
      } else {
        const chunks = await splitWordToWidth(token.text, token.fontName, currentMaxWidth - 0.6);
        for (const [idx, chunk] of chunks.entries()) {
          currentLine.push({ text: chunk, fontName: token.fontName });
          if (idx < chunks.length - 1) pushLine();
          else {
            currentUsed = await measureSingleLineWidth(chunk, {
              ...baseSchema,
              fontName: token.fontName,
              width: currentMaxWidth,
            });
          }
        }
      }
    }
    if (currentLine.length > 0) pushLine();

    const schemas: TextSchema[] = [];
    let seq = 0;
    for (const [lineIdx, lineTokens] of lines.entries()) {
      const y = Math.round((options.y + lineIdx * lineAdvance) * 100) / 100;
      const lineStartX = options.x + (lineIdx === 0 ? indent : 0);
      const maxX = options.x + options.width;
      // Merge consecutive tokens with the same fontName
      const merged: Token[] = [];
      for (const tok of lineTokens) {
        const prev = merged[merged.length - 1];
        if (prev && prev.fontName === tok.fontName) {
          prev.text += tok.text;
        } else {
          merged.push({ ...tok });
        }
      }
      const spaceWidth = Math.max(
        0.55,
        Math.round(
          ((await measureSingleLineWidth('a b', {
            ...baseSchema,
            fontName: 'Times New Roman',
            width: options.width,
          })) -
            (await measureSingleLineWidth('ab', {
              ...baseSchema,
              fontName: 'Times New Roman',
              width: options.width,
            })) -
            0.45) *
            100,
        ) / 100,
      );
      let cursorX = lineStartX;
      for (const [runIdx, run] of merged.entries()) {
        const hasLeadingSpace = runIdx > 0 && /^\s/u.test(run.text);
        const hasTrailingSpace = runIdx < merged.length - 1 && /\s$/u.test(run.text);
        const clean = run.text.trim();
        if (!clean) {
          cursorX = Math.round((cursorX + spaceWidth) * 100) / 100;
          continue;
        }
        if (hasLeadingSpace) {
          cursorX = Math.round((cursorX + spaceWidth) * 100) / 100;
        }
        const x = Math.round(cursorX * 100) / 100;
        const measuredW = await measureSingleLineWidth(clean, {
          ...baseSchema,
          fontName: run.fontName,
          width: options.width,
        });
        const remainingW = Math.max(1, Math.round((maxX - x) * 100) / 100);
        const boxW = Math.min(remainingW, Math.max(1, Math.round(measuredW * 100) / 100));
        schemas.push(
          createTextSchema(`${prefix}_${++seq}`, clean, x, y, boxW, boxHeight, {
            fontName: run.fontName,
            fontSize,
            lineHeight,
          }),
        );
        cursorX = Math.round((x + boxW + (hasTrailingSpace ? spaceWidth : 0)) * 100) / 100;
      }
    }

    const bottomY =
      lines.length > 0
        ? Math.round((options.y + (lines.length - 1) * lineAdvance + boxHeight) * 100) / 100
        : options.y;
    return { schemas, bottomY };
  }

  return {
    cache,
    measure,
    oneLine,
    measureSingleLineWidth,
    dottedLeader,
    fitTextHeight,
    wrap,
    layoutInlineParagraph,
  };
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  !!value && typeof value === 'object' && !Array.isArray(value);

function equal(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (!isRecord(a) || !isRecord(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((value, index) => equal(value, b[index]))
    );
  }
  return (
    Object.keys(a).length === Object.keys(b).length &&
    Object.keys(a).every((key) => Object.hasOwn(b, key) && equal(a[key], b[key]))
  );
}

function finite(value: unknown, min: number, max: number, label: string): asserts value is number {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
    throw new Error(`${label} không hợp lệ.`);
}

const editable = new Set([
  'position',
  'width',
  'height',
  'fontName',
  'fontSize',
  'lineHeight',
  'characterSpacing',
  'alignment',
  'verticalAlignment',
]);

/** Reject changes to business text, filenames, image bytes, identity or visibility on any A4 template. */
export function validateA4PdfmeLayout(candidate: unknown, baseline: Template): Template {
  if (!isRecord(candidate) || !equal(candidate.basePdf, A4_BASE_PDF))
    throw new Error('Phải giữ nguyên khổ giấy A4.');
  for (const key of new Set([...Object.keys(candidate), ...Object.keys(baseline)])) {
    if (
      key !== 'schemas' &&
      (!Object.hasOwn(baseline, key) || !equal(candidate[key], baseline[key]))
    )
      throw new Error('Không được đổi cấu hình mẫu gốc.');
  }
  if (
    !Array.isArray(candidate.schemas) ||
    !candidate.schemas.length ||
    candidate.schemas.length > MAX_PDFME_PAGES ||
    candidate.schemas.some((page) => !Array.isArray(page))
  )
    throw new Error('Mẫu phải có từ 1 đến 50 trang A4.');

  const originals = new Map(baseline.schemas.flat().map((field) => [field.name, field]));
  const seen = new Set<string>();
  for (const field of candidate.schemas.flat()) {
    if (
      !isRecord(field) ||
      typeof field.name !== 'string' ||
      !originals.has(field.name) ||
      seen.has(field.name)
    )
      throw new Error('Không được thêm hoặc nhân đôi khối nội dung.');
    seen.add(field.name);
    const original = originals.get(field.name)!;
    for (const key of new Set([...Object.keys(field), ...Object.keys(original)])) {
      if (
        (!editable.has(key) ||
          (field.type !== 'text' && !['position', 'width', 'height'].includes(key))) &&
        (!Object.hasOwn(original, key) || !equal(field[key], original[key]))
      )
        throw new Error('Nội dung, định danh và cách hiển thị của phiếu được khóa.');
    }
    if (!isRecord(field.position) || Object.keys(field.position).sort().join(',') !== 'x,y')
      throw new Error('Vị trí khối không hợp lệ.');
    finite(field.position.x, 0, 210, 'Vị trí ngang');
    finite(field.position.y, 0, 297, 'Vị trí dọc');
    const minWidth =
      field.type === 'text'
        ? Math.min(original.width, 8)
        : field.type === 'image'
          ? 10
          : field.type === 'rectangle' || field.type === 'svg'
            ? 2
            : 0.05;
    finite(field.width, minWidth, 210, 'Chiều rộng');
    finite(
      field.height,
      field.type === 'line'
        ? 0.05
        : field.type === 'image'
          ? 10
          : field.type === 'rectangle' || field.type === 'svg'
            ? 2
            : 0.5,
      297,
      'Chiều cao',
    );
    if (field.position.x + field.width > 210.001 || field.position.y + field.height > 297.001)
      throw new Error('Khối nội dung phải nằm trọn trong trang A4.');
    if (field.type === 'text') {
      const allowedFonts: readonly string[] = REGISTRATION_FONT_NAMES;
      if (typeof field.fontName !== 'string' || !allowedFonts.includes(field.fontName))
        throw new Error('Chỉ dùng bộ phông chữ đã nạp cho biểu mẫu.');
      finite(field.fontSize, Math.min(Number(original.fontSize), 8), 28, 'Cỡ chữ');
      finite(field.lineHeight, 1, 2, 'Giãn dòng');
      finite(field.characterSpacing, 0, 2, 'Giãn chữ');
      if (
        !['left', 'center', 'right', 'justify'].includes(String(field.alignment)) ||
        !['top', 'middle', 'bottom'].includes(String(field.verticalAlignment))
      )
        throw new Error('Căn chỉnh không hợp lệ.');
      const lines = String(field.content).split('\n').length;
      if (field.height + 0.01 < lines * field.fontSize * field.lineHeight * MM_PER_PT)
        throw new Error('Chiều cao không đủ hiển thị nội dung.');
    }
  }
  if (seen.size !== originals.size) throw new Error('Không được xóa khối nội dung.');
  return structuredClone(candidate) as Template;
}

/** Use the same font metrics as the PDF renderer before exporting PDF. */
export async function assertPdfmeTextFits(template: Template, font: Font): Promise<void> {
  const cache = new Map<string | number, unknown>();
  for (const field of template.schemas.flat()) {
    if (field.type !== 'text') continue;
    const height = await measureTextHeight({
      value: field.content ?? '',
      schema: field as TextSchema,
      font,
      _cache: cache,
    });
    if (height > field.height + 0.05)
      throw new Error(
        `Khối “${field.name}” thiếu chỗ hiển thị; hãy tăng chiều rộng hoặc chiều cao.`,
      );
  }
}

export function getTemplatePlacements(template: Template) {
  return new Map(
    (template.schemas as Schema[][]).flatMap((page, pageIndex) =>
      page.map((field) => [field.name, { field, pageIndex }] as const),
    ),
  );
}
