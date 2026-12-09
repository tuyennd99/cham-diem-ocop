import type { Font, Schema, Template } from '@pdfme/common';

const EMBEDDED_FONT_FACE_STYLES: ReadonlyArray<{
  key: string;
  weight: number;
  style: 'normal' | 'italic';
}> = [
  { key: 'Times New Roman', weight: 400, style: 'normal' },
  { key: 'Times New Roman Bold', weight: 700, style: 'normal' },
  { key: 'Times New Roman Italic', weight: 400, style: 'italic' },
  { key: 'Times New Roman Bold Italic', weight: 700, style: 'italic' },
];

function bytesToBase64(data: Uint8Array | ArrayBuffer | string): string | null {
  if (typeof data === 'string') return null;
  const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : data;
  if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) return null;
  if (typeof Buffer !== 'undefined') {
    return Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function buildEmbeddedFontCss(font?: Font): string {
  if (!font) return '';
  const rules: string[] = [];
  for (const spec of EMBEDDED_FONT_FACE_STYLES) {
    const entry = font[spec.key];
    if (!entry) continue;
    const b64 = bytesToBase64(entry.data);
    if (!b64) continue;
    rules.push(
      `@font-face{font-family:'OcopPrintSerif';src:url('data:font/ttf;base64,${b64}') format('truetype');font-weight:${spec.weight};font-style:${spec.style};font-display:block;}`,
    );
  }
  return rules.join('');
}

interface BorderSides {
  top?: number;
  right?: number;
  bottom?: number;
  left?: number;
}

type PrintableSchema = Schema & {
  content?: string;
  fontName?: string;
  fontSize?: number;
  lineHeight?: number;
  alignment?: string;
  verticalAlignment?: string;
  fontColor?: string;
  backgroundColor?: string;
  color?: string;
  borderColor?: string;
  borderWidth?: number | BorderSides;
  padding?: BorderSides;
  textFormat?: string;
};

function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, '&amp;')
    .replace(/</gu, '&lt;')
    .replace(/>/gu, '&gt;')
    .replace(/"/gu, '&quot;')
    .replace(/'/gu, '&#39;');
}

const INLINE_MARKDOWN_ESCAPABLE = new Set(['\\', '*', '_', '[', ']', '`']);

function renderInlineMarkdown(raw: string): string {
  const escapedChars: string[] = [];
  let tokenized = '';
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === '\\' && i + 1 < raw.length && INLINE_MARKDOWN_ESCAPABLE.has(raw[i + 1])) {
      escapedChars.push(raw[i + 1]);
      tokenized += `\uE000${escapedChars.length - 1}\uE001`;
      i += 1;
    } else {
      tokenized += raw[i];
    }
  }
  const html = escapeHtml(tokenized)
    .replace(/\*\*\*([^*]+)\*\*\*/gu, '<strong><em>$1</em></strong>')
    .replace(/\*\*([^*]+)\*\*/gu, '<strong>$1</strong>')
    .replace(/\*([^*]+)\*/gu, '<em>$1</em>');
  return html.replace(/\uE000(\d+)\uE001/gu, (_, idx: string) =>
    escapeHtml(escapedChars[Number(idx)] ?? ''),
  );
}

function renderTextContent(content: string, isInlineMarkdown: boolean): string {
  if (!isInlineMarkdown) return escapeHtml(content);
  return renderInlineMarkdown(content);
}

function formatBorderCss(borderWidth: number | BorderSides | undefined, color: string): string {
  if (!borderWidth) return '';
  if (typeof borderWidth === 'number') {
    return borderWidth > 0 ? `border:${borderWidth}mm solid ${color};` : '';
  }
  const parts: string[] = [];
  if (borderWidth.top) parts.push(`border-top:${borderWidth.top}mm solid ${color};`);
  if (borderWidth.right) parts.push(`border-right:${borderWidth.right}mm solid ${color};`);
  if (borderWidth.bottom) parts.push(`border-bottom:${borderWidth.bottom}mm solid ${color};`);
  if (borderWidth.left) parts.push(`border-left:${borderWidth.left}mm solid ${color};`);
  return parts.join('');
}

function formatPaddingCss(padding: BorderSides | undefined): string {
  if (!padding) return '';
  const top = padding.top ?? 0;
  const right = padding.right ?? 0;
  const bottom = padding.bottom ?? 0;
  const left = padding.left ?? 0;
  if (!top && !right && !bottom && !left) return '';
  return `padding:${top}mm ${right}mm ${bottom}mm ${left}mm;`;
}

function renderSchemaElement(raw: Schema): string {
  const schema = raw as PrintableSchema;
  const x = schema.position?.x ?? 0;
  const y = schema.position?.y ?? 0;
  const w = schema.width ?? 0;
  const h = schema.height ?? 0;
  const basePos = `position:absolute;left:${x}mm;top:${y}mm;width:${w}mm;height:${h}mm;box-sizing:border-box;`;

  if (schema.type === 'line') {
    const color = schema.color || '#000000';
    return `<div style="${basePos}background:${escapeHtml(color)};"></div>`;
  }

  if (schema.type === 'rectangle') {
    const borderColor = escapeHtml(schema.borderColor || '#000000');
    const borderCss = formatBorderCss(schema.borderWidth, borderColor);
    const bgCss = schema.color ? `background:${escapeHtml(schema.color)};` : '';
    return `<div style="${basePos}${borderCss}${bgCss}"></div>`;
  }

  if (schema.type === 'svg' && schema.content) {
    const src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(schema.content)}`;
    return `<img src="${src}" alt="" style="${basePos}display:block;object-fit:contain;" />`;
  }

  if (schema.type === 'image' && schema.content) {
    return `<img src="${escapeHtml(schema.content)}" alt="" style="${basePos}display:block;object-fit:contain;" />`;
  }

  if (schema.type === 'text') {
    const fontName = schema.fontName ?? 'Times New Roman';
    const isBold = fontName.includes('Bold');
    const isItalic = fontName.includes('Italic');
    const fontSize = schema.fontSize ?? 12;
    const lineHeight = schema.lineHeight ?? 1.15;
    const align = schema.alignment ?? 'left';
    const color = escapeHtml(schema.fontColor || '#000000');
    const borderColor = escapeHtml(schema.borderColor || '#000000');
    const borderCss = formatBorderCss(schema.borderWidth, borderColor);
    const padCss = formatPaddingCss(schema.padding);
    const bgCss = schema.backgroundColor ? `background:${escapeHtml(schema.backgroundColor)};` : '';
    const vAlign =
      schema.verticalAlignment === 'middle'
        ? 'display:flex;align-items:center;'
        : schema.verticalAlignment === 'bottom'
          ? 'display:flex;align-items:flex-end;'
          : '';
    const innerHtml = renderTextContent(
      schema.content ?? '',
      schema.textFormat === 'inline-markdown',
    );
    const textStyle = `font-family:'OcopPrintSerif','Times New Roman',Times,serif;font-size:${fontSize}pt;line-height:${lineHeight};font-weight:${isBold ? 700 : 400};font-style:${isItalic ? 'italic' : 'normal'};text-align:${align};color:${color};white-space:pre-wrap;overflow-wrap:break-word;word-break:break-word;`;
    if (vAlign) {
      return `<div style="${basePos}${borderCss}${padCss}${bgCss}${vAlign}"><div style="width:100%;${textStyle}">${innerHtml}</div></div>`;
    }
    return `<div style="${basePos}${borderCss}${padCss}${bgCss}${textStyle}">${innerHtml}</div>`;
  }

  return '';
}

/** Build a standalone A4 HTML document from a validated pdfme template for direct browser printing without PDF download. */
export function buildPdfmePrintHtml(template: Template, title: string, font?: Font): string {
  const fontFaceCss = buildEmbeddedFontCss(font);
  const pagesHtml = template.schemas
    .map((pageSchemas, idx) => {
      const isLast = idx === template.schemas.length - 1;
      const breakStyle = isLast
        ? 'break-after:auto;page-break-after:auto;'
        : 'break-after:page;page-break-after:always;';
      const items = pageSchemas.map(renderSchemaElement).join('');
      return `<section class="a4-page" style="position:relative;width:210mm;height:297mm;overflow:hidden;background:#fff;${breakStyle}">${items}</section>`;
    })
    .join('');

  return `<!doctype html>
<html lang="vi">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  ${fontFaceCss}
  @page { size: 210mm 297mm; margin: 0; }
  html, body {
    margin: 0;
    padding: 0;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
</style>
</head>
<body>${pagesHtml}</body>
</html>`;
}
