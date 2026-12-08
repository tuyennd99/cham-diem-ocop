import type {
  BlankCriteriaPrintData,
  CriteriaPrintProductHeader,
  EvaluationPrintData,
} from '@ocop/shared';
import type { Font, Schema, Template } from '@pdfme/common';
import type { TextSchema } from '@pdfme/schemas/types';
import { measureTextHeight } from '@pdfme/schemas/utils';
import { formatDateTime } from './admin-date';
import { findProvinceByNameOrCode } from './administrative-divisions';
import {
  findStaticCriteriaSetConfig,
  type OptionRow,
  type StaticCriteriaRow,
  type StaticCriteriaSetConfig,
} from './criteria-sets';
import {
  A4_BASE_PDF,
  assertPrintFontsLoaded,
  CHECKMARK_SVG,
  createFontMeasurer,
  createTextSchema,
  escapeInlineMarkdown,
  MM_PER_PT,
  validateA4PdfmeLayout,
} from './pdfme-a4';
import { formatExactScore } from './print-format';

const PAGE_LEFT = 16;
const LEFT_COL_WIDTH = 156;
const SCORE_COL_WIDTH = 22;
const TABLE_WIDTH = LEFT_COL_WIDTH + SCORE_COL_WIDTH;
const PAGE_TOP = 15.8;
const PAGE_BOTTOM = 283.0;
const CELL_PAD_V = 0.46;
const CELL_PAD_H = 2.0;
const OPTION_BOX_X_OFFSET = 2.1;
const OPTION_BOX_SIZE = 2.65;
const OPTION_CHECK_SIZE = 2.25;
const OPTION_TEXT_LEFT_PAD = 6.3;

const INLINE_FONT_VARIANTS = {
  bold: 'Times New Roman Bold',
  italic: 'Times New Roman Italic',
  boldItalic: 'Times New Roman Bold Italic',
};

const CRITERIA_ROW_RE = /^crit_row_(\d+)_(label|score|box|check)$/u;

export interface CriteriaTemplateBuildOptions {
  includeSummaryAppendix?: boolean;
}

export interface CriteriaTemplateBuildResult {
  template: Template;
  usedStaticConfig: boolean;
  historicalMismatchWarning?: string;
}

function stripProvincePrefixForLookup(value: string): string {
  return value.replace(/^(?:Thành phố|TP\.?|Tp\.?|Tỉnh)\s+/iu, '').trim();
}

export function resolveCriteriaProvinceCode(provinceName?: string | null): string | null {
  const trimmed = provinceName?.trim();
  if (!trimmed) return null;
  const direct = findProvinceByNameOrCode(trimmed);
  if (direct) return direct.code;
  const stripped = stripProvincePrefixForLookup(trimmed);
  return stripped ? (findProvinceByNameOrCode(stripped)?.code ?? null) : null;
}

export function normalizeCriteriaLocalityCode(localityCode?: string | null): string | null {
  const trimmed = localityCode?.trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(/^XP/iu, '').trim();
  return normalized || null;
}

export function resolveCriteriaProductSequence(
  codeNumber?: number | null,
  code?: string | null,
): string | null {
  if (typeof codeNumber === 'number' && Number.isFinite(codeNumber) && codeNumber >= 0) {
    return String(Math.trunc(codeNumber)).padStart(6, '0');
  }
  const match = code?.trim().match(/(\d+)/u);
  if (match?.[1]) {
    return match[1].padStart(6, '0');
  }
  return null;
}

export function formatCriteriaProductCode(
  product: Pick<
    CriteriaPrintProductHeader,
    'provinceName' | 'localityCode' | 'codeNumber' | 'code' | 'assessmentYear'
  >,
): string {
  const provinceCode = resolveCriteriaProvinceCode(product.provinceName) ?? '....';
  const wardCode = normalizeCriteriaLocalityCode(product.localityCode) ?? '.....';
  const sequence = resolveCriteriaProductSequence(product.codeNumber, product.code) ?? '......';
  const year =
    typeof product.assessmentYear === 'number' &&
    Number.isInteger(product.assessmentYear) &&
    product.assessmentYear >= 1900 &&
    product.assessmentYear <= 2199
      ? String(product.assessmentYear)
      : '....';
  return `${provinceCode}-${wardCode}-${sequence}-${year}`;
}

export function formatProductCodeFilename(
  product:
    | Pick<
        CriteriaPrintProductHeader,
        'provinceName' | 'localityCode' | 'codeNumber' | 'code' | 'assessmentYear'
      >
    | null
    | undefined,
  fallbackFilename: string,
): string {
  if (!product) return fallbackFilename;
  const formatted = formatCriteriaProductCode(product);
  if (formatted.includes('.')) {
    const rawCode = product.code
      ?.trim()
      .replace(/[^a-z0-9-]+/giu, '-')
      .replace(/^-+|-+$/gu, '');
    return rawCode ? `${rawCode}.pdf` : fallbackFilename;
  }
  return `${formatted}.pdf`;
}

export function normalizeCriteriaMatchText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFC')
    .replaceAll('…', '...')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function stripCriteriaStarMarkers(value: string): string {
  return value
    .replace(/[ \t]*\*{1,5}/gu, '')
    .replace(/[ \t]{2,}/gu, ' ')
    .trim();
}

function escapeOptionWithItalicParts(label: string, italicParts?: readonly string[]): string {
  const cleanedLabel = stripCriteriaStarMarkers(label);
  if (!italicParts?.length) {
    return escapeInlineMarkdown(cleanedLabel);
  }
  const cleanedParts = italicParts.map(stripCriteriaStarMarkers).filter(Boolean);
  let remaining = cleanedLabel;
  const tokens: string[] = [];
  while (remaining.length > 0) {
    let bestIndex = -1;
    let bestPart = '';
    for (const part of cleanedParts) {
      const idx = remaining.indexOf(part);
      if (idx !== -1 && (bestIndex === -1 || idx < bestIndex)) {
        bestIndex = idx;
        bestPart = part;
      }
    }
    if (bestIndex === -1) {
      tokens.push(escapeInlineMarkdown(remaining));
      break;
    }
    if (bestIndex > 0) {
      tokens.push(escapeInlineMarkdown(remaining.slice(0, bestIndex)));
    }
    tokens.push(`*${escapeInlineMarkdown(bestPart)}*`);
    remaining = remaining.slice(bestIndex + bestPart.length);
  }
  return tokens.join('');
}

function staticOptMatchesPoints(candidate: OptionRow, points: number): boolean {
  return (
    candidate.points === points ||
    (candidate.dbPoints !== undefined && candidate.dbPoints === points)
  );
}

function staticOptMatchesLabel(candidate: OptionRow, normalizedLabel: string): boolean {
  if (normalizeCriteriaMatchText(candidate.label) === normalizedLabel) {
    return true;
  }
  return (
    candidate.matchAliases?.some(
      (alias) => normalizeCriteriaMatchText(alias) === normalizedLabel,
    ) ?? false
  );
}

function findMatchingStaticOptions(
  staticOpts: readonly OptionRow[],
  dbOptions: ReadonlyArray<{ label: string; points: number }>,
): OptionRow[] | null {
  const candidates =
    dbOptions.length === staticOpts.length
      ? [...staticOpts]
      : staticOpts.filter((o) => o.points !== null);
  if (candidates.length !== dbOptions.length) {
    return null;
  }
  const remaining = [...candidates];
  const matched: OptionRow[] = [];
  for (const opt of dbOptions) {
    const normLabel = normalizeCriteriaMatchText(opt.label);
    const hits = remaining.filter(
      (candidate) =>
        staticOptMatchesPoints(candidate, opt.points) &&
        staticOptMatchesLabel(candidate, normLabel),
    );
    if (hits.length !== 1) return null;
    matched.push(hits[0]);
    remaining.splice(remaining.indexOf(hits[0]), 1);
  }
  return matched;
}

function isBlankSetCompatible(
  criteriaSet: BlankCriteriaPrintData['criteriaSet'],
  staticConfig: StaticCriteriaSetConfig,
): boolean {
  if (criteriaSet.maxScore !== 100 || !criteriaSet.criteria.length) return false;

  const staticCriterionScores = new Map<string, number>();
  const staticOptionsBySub = new Map<string, OptionRow[]>();
  for (const row of staticConfig.rows) {
    if (row.kind === 'criterion') {
      staticCriterionScores.set(row.code, row.score);
    } else if (row.kind === 'option') {
      const list = staticOptionsBySub.get(row.subCode) ?? [];
      list.push(row);
      staticOptionsBySub.set(row.subCode, list);
    }
  }

  const seenSubs = new Set<string>();
  for (const crit of criteriaSet.criteria) {
    if (staticCriterionScores.get(crit.code) !== crit.maxScore) return false;
    for (const sub of crit.subCriteria) {
      const staticOpts = staticOptionsBySub.get(sub.code);
      if (!staticOpts || !findMatchingStaticOptions(staticOpts, sub.options)) return false;
      seenSubs.add(sub.code);
    }
  }

  return seenSubs.size === staticOptionsBySub.size;
}

function mapEvaluationSelectionsToStatic(
  data: EvaluationPrintData,
  staticConfig: StaticCriteriaSetConfig,
): { matched: true; selectedOptions: Set<OptionRow> } | { matched: false } {
  if (!data.criteria.length) return { matched: false };

  const staticCriterionScores = new Map<string, number>();
  const staticOptionsBySub = new Map<string, OptionRow[]>();
  for (const row of staticConfig.rows) {
    if (row.kind === 'criterion') {
      staticCriterionScores.set(row.code, row.score);
    } else if (row.kind === 'option') {
      const list = staticOptionsBySub.get(row.subCode) ?? [];
      list.push(row);
      staticOptionsBySub.set(row.subCode, list);
    }
  }

  const selectedOptions = new Set<OptionRow>();
  const seenSubs = new Set<string>();

  for (const crit of data.criteria) {
    if (staticCriterionScores.get(crit.code) !== crit.maxScore) {
      return { matched: false };
    }
    for (const sub of crit.subCriteria) {
      const staticOpts = staticOptionsBySub.get(sub.code);
      if (!staticOpts) return { matched: false };
      seenSubs.add(sub.code);

      if (sub.options.length > 0) {
        const scorableOpts = staticOpts.filter((o) => o.points !== null);
        if (
          sub.options.length === staticOpts.length ||
          sub.options.length === scorableOpts.length
        ) {
          if (!findMatchingStaticOptions(staticOpts, sub.options)) {
            return { matched: false };
          }
        } else if (sub.options.length === 1) {
          const only = sub.options[0];
          const norm = normalizeCriteriaMatchText(only.label);
          const matches = scorableOpts.filter(
            (c) => staticOptMatchesPoints(c, only.points) && staticOptMatchesLabel(c, norm),
          );
          if (matches.length !== 1) return { matched: false };
        } else {
          return { matched: false };
        }
      }

      const hasSelection =
        crit.inScope &&
        (sub.selectedOptionId !== null || sub.selectedLabel !== null || sub.points !== null);
      if (hasSelection) {
        const resolvedLabel =
          sub.selectedLabel ??
          (sub.selectedOptionId
            ? (sub.options.find((o) => o.id === sub.selectedOptionId)?.label ?? null)
            : null);
        const selectedNorm = normalizeCriteriaMatchText(resolvedLabel);
        const candidates = staticOpts.filter((c) => {
          if (sub.points !== null && !staticOptMatchesPoints(c, sub.points)) return false;
          if (selectedNorm && !staticOptMatchesLabel(c, selectedNorm)) return false;
          return true;
        });
        if (candidates.length !== 1) return { matched: false };
        selectedOptions.add(candidates[0]);
      }
    }
  }

  if (seenSubs.size !== staticOptionsBySub.size) {
    return { matched: false };
  }

  return { matched: true, selectedOptions };
}

interface DynamicSelection {
  criterionName: string;
  sectionCode: string;
  sectionName: string;
  code: string;
  maxScore: number;
  inScope: boolean;
  subCriteria: ReadonlyArray<{
    code: string;
    content: string;
    selectedOptionId: string | null;
    selectedLabel: string | null;
    points: number | null;
    options: ReadonlyArray<{ id: string; label: string; points: number }>;
  }>;
}

function buildDynamicRowsConfig(
  title: string,
  subtitle: string,
  groups: readonly DynamicSelection[],
): {
  config: StaticCriteriaSetConfig;
  selectedOptions: Set<OptionRow>;
} {
  const rows: StaticCriteriaRow[] = [
    { kind: 'table-header', label: 'Các tiêu chí', score: 'Thang điểm' },
  ];
  const selectedOptions = new Set<OptionRow>();

  // Group criteria continuously by sectionCode while preserving order.
  let idx = 0;
  while (idx < groups.length) {
    const sectionCode = groups[idx].sectionCode;
    const sectionName = groups[idx].sectionName;
    const sectionItems: DynamicSelection[] = [];
    while (idx < groups.length && groups[idx].sectionCode === sectionCode) {
      sectionItems.push(groups[idx]);
      idx++;
    }
    const sectionMax = sectionItems.reduce((sum, item) => sum + item.maxScore, 0);
    rows.push({
      kind: 'section',
      code: sectionCode,
      label: `Phần ${sectionCode}:\n${sectionName.toUpperCase()} (${sectionMax} Điểm)`,
      score: sectionMax,
    });

    for (const crit of sectionItems) {
      const singleMatchingSub =
        crit.subCriteria.length === 1 && crit.subCriteria[0].code === crit.code
          ? crit.subCriteria[0]
          : null;

      rows.push({
        kind: 'criterion',
        code: crit.code,
        label: `${crit.code}. ${crit.criterionName}`,
        ...(singleMatchingSub?.content ? { hint: `(${singleMatchingSub.content})` } : {}),
        score: crit.maxScore,
      });

      for (const sub of crit.subCriteria) {
        if (!singleMatchingSub) {
          rows.push({
            kind: 'subcriterion',
            code: sub.code,
            label: `${sub.code}. ${sub.content}`,
            score: sub.options.length
              ? Math.max(...sub.options.map((o) => o.points))
              : crit.maxScore,
          });
        }
        for (const opt of sub.options) {
          const row: OptionRow = {
            kind: 'option',
            subCode: sub.code,
            label: opt.label,
            points: opt.points,
          };
          rows.push(row);
          if (crit.inScope) {
            const matchedById = sub.selectedOptionId !== null && opt.id === sub.selectedOptionId;
            const matchedByValue =
              sub.selectedOptionId === null &&
              sub.points === opt.points &&
              normalizeCriteriaMatchText(sub.selectedLabel) ===
                normalizeCriteriaMatchText(opt.label);
            if (matchedById || matchedByValue) {
              selectedOptions.add(row);
            }
          }
        }
      }
    }
  }

  const grandMax = groups.reduce((sum, item) => sum + item.maxScore, 0);
  rows.push({ kind: 'total', label: 'TỔNG CỘNG', score: grandMax });

  return {
    config: {
      order: 0,
      categoryKey: 'dynamic',
      title,
      groupSubtitle: subtitle,
      opinionBlankLines: 5,
      showStarFootnote: true,
      rows,
    },
    selectedOptions,
  };
}

interface PreparedTableRow {
  row: StaticCriteriaRow;
  leftSchema: TextSchema;
  scoreSchema: TextSchema;
  rowHeight: number;
  hasCheckbox: boolean;
  isChecked: boolean;
}

function makeTableCellSchema(
  name: string,
  content: string,
  x: number,
  width: number,
  options: {
    fontName?:
      | 'Times New Roman'
      | 'Times New Roman Bold'
      | 'Times New Roman Italic'
      | 'Times New Roman Bold Italic';
    alignment?: 'left' | 'center';
    padLeft?: number;
    inlineMarkdown?: boolean;
  } = {},
): TextSchema {
  return {
    name,
    type: 'text',
    readOnly: true,
    content: content || ' ',
    position: { x, y: 0 },
    width,
    height: 5,
    fontName: options.fontName ?? 'Times New Roman',
    fontSize: 12,
    alignment: options.alignment ?? 'left',
    verticalAlignment: 'middle',
    lineHeight: 1.135,
    characterSpacing: 0,
    fontColor: '#000000',
    backgroundColor: '',
    padding: {
      top: CELL_PAD_V,
      right: CELL_PAD_H,
      bottom: CELL_PAD_V,
      left: options.padLeft ?? CELL_PAD_H,
    },
    borderColor: '#000000',
    borderWidth: { top: 0.12, right: 0, bottom: 0, left: 0.12 },
    ...(options.inlineMarkdown
      ? {
          textFormat: 'inline-markdown',
          fontVariants: INLINE_FONT_VARIANTS,
          fontVariantFallback: 'error',
        }
      : { fontVariantFallback: 'error' }),
  } as TextSchema;
}

function makeCheckboxSchema(name: string, rowY: number, rowHeight: number): Schema {
  return {
    name,
    type: 'rectangle',
    readOnly: true,
    position: {
      x: Math.round((PAGE_LEFT + OPTION_BOX_X_OFFSET) * 100) / 100,
      y: Math.round((rowY + (rowHeight - OPTION_BOX_SIZE) / 2) * 100) / 100,
    },
    width: OPTION_BOX_SIZE,
    height: OPTION_BOX_SIZE,
    color: '',
    borderColor: '#000000',
    borderWidth: 0.22,
    radius: 0,
  } as Schema;
}

function makeCheckmarkSchema(name: string, rowY: number, rowHeight: number): Schema {
  const offset = (OPTION_BOX_SIZE - OPTION_CHECK_SIZE) / 2;
  return {
    name,
    type: 'svg',
    readOnly: true,
    content: CHECKMARK_SVG,
    position: {
      x: Math.round((PAGE_LEFT + OPTION_BOX_X_OFFSET + offset) * 100) / 100,
      y: Math.round((rowY + (rowHeight - OPTION_BOX_SIZE) / 2 + offset) * 100) / 100,
    },
    width: OPTION_CHECK_SIZE,
    height: OPTION_CHECK_SIZE,
  } as Schema;
}

async function prepareRow(
  rowIndex: number,
  row: StaticCriteriaRow,
  checked: boolean,
  font: Font,
  cache: Map<string | number, unknown>,
): Promise<PreparedTableRow> {
  const leftName = `crit_row_${rowIndex}_label`;
  const scoreName = `crit_row_${rowIndex}_score`;
  const scoreX = PAGE_LEFT + LEFT_COL_WIDTH;

  let leftSchema: TextSchema;
  let scoreText = ' ';
  let scoreBold = false;
  let scoreItalic = false;
  let hasCheckbox = false;

  switch (row.kind) {
    case 'table-header':
      leftSchema = makeTableCellSchema(leftName, row.label, PAGE_LEFT, LEFT_COL_WIDTH, {
        fontName: 'Times New Roman Bold',
        alignment: 'center',
      });
      scoreText = row.score;
      scoreBold = true;
      break;
    case 'section':
      leftSchema = makeTableCellSchema(leftName, row.label, PAGE_LEFT, LEFT_COL_WIDTH, {
        fontName: 'Times New Roman Bold',
        alignment: 'center',
      });
      scoreText = String(row.score);
      scoreBold = true;
      break;
    case 'criterion':
    case 'subcriterion': {
      const hintSeparator = row.hintSameLine ? ' ' : '\n';
      const content =
        `**${escapeInlineMarkdown(stripCriteriaStarMarkers(row.label))}**` +
        (row.regularSuffix
          ? escapeInlineMarkdown(stripCriteriaStarMarkers(row.regularSuffix))
          : '') +
        (row.hint
          ? `${hintSeparator}*${escapeInlineMarkdown(stripCriteriaStarMarkers(row.hint))}*`
          : '');
      leftSchema = makeTableCellSchema(leftName, content, PAGE_LEFT, LEFT_COL_WIDTH, {
        inlineMarkdown: true,
      });
      scoreText = String(row.score);
      scoreBold = true;
      break;
    }
    case 'note':
    case 'branch-note':
      leftSchema = makeTableCellSchema(
        leftName,
        stripCriteriaStarMarkers(row.label),
        PAGE_LEFT,
        LEFT_COL_WIDTH,
        {
          fontName: 'Times New Roman Italic',
        },
      );
      break;
    case 'branch-heading':
      leftSchema = makeTableCellSchema(
        leftName,
        stripCriteriaStarMarkers(row.label),
        PAGE_LEFT,
        LEFT_COL_WIDTH,
        {
          fontName: 'Times New Roman Bold',
        },
      );
      break;
    case 'option':
      hasCheckbox = true;
      leftSchema = makeTableCellSchema(
        leftName,
        escapeOptionWithItalicParts(row.label, row.italicParts),
        PAGE_LEFT,
        LEFT_COL_WIDTH,
        {
          padLeft: OPTION_TEXT_LEFT_PAD,
          inlineMarkdown: true,
        },
      );
      scoreText = row.points === null ? ' ' : String(row.points);
      scoreItalic = row.scoreItalic === true;
      break;
    case 'total':
      leftSchema = makeTableCellSchema(leftName, row.label, PAGE_LEFT, LEFT_COL_WIDTH, {
        fontName: 'Times New Roman Bold',
      });
      scoreText = String(row.score);
      scoreBold = true;
      break;
  }

  const scoreSchema = makeTableCellSchema(scoreName, scoreText, scoreX, SCORE_COL_WIDTH, {
    fontName: scoreBold
      ? scoreItalic
        ? 'Times New Roman Bold Italic'
        : 'Times New Roman Bold'
      : scoreItalic
        ? 'Times New Roman Italic'
        : 'Times New Roman',
    alignment: 'center',
  });
  (scoreSchema as TextSchema & { borderWidth: Record<string, number> }).borderWidth = {
    top: 0.12,
    right: 0.12,
    bottom: 0,
    left: 0.12,
  };

  const leftMeasured = await measureTextHeight({
    value: leftSchema.content ?? '',
    schema: leftSchema,
    font,
    _cache: cache,
  });
  const scoreMeasured = await measureTextHeight({
    value: scoreSchema.content ?? '',
    schema: scoreSchema,
    font,
    _cache: cache,
  });

  const minLineHeight = (schema: TextSchema) =>
    String(schema.content ?? '').split('\n').length *
    (schema.fontSize ?? 12) *
    (schema.lineHeight ?? 1.13) *
    MM_PER_PT;
  const minRow = row.kind === 'section' ? 9.4 : 5.0;
  const rowHeight =
    Math.ceil(
      Math.max(
        minRow,
        leftMeasured + 0.24,
        scoreMeasured + 0.24,
        minLineHeight(leftSchema) + 0.05,
        minLineHeight(scoreSchema) + 0.05,
      ) * 100,
    ) / 100;
  leftSchema.height = rowHeight;
  scoreSchema.height = rowHeight;

  return {
    row,
    leftSchema,
    scoreSchema,
    rowHeight,
    hasCheckbox,
    isChecked: hasCheckbox && checked,
  };
}

function collectEvaluationNotes(data: EvaluationPrintData): string[] {
  const lines: string[] = [];
  for (const crit of data.criteria) {
    if (!crit.inScope) continue;
    for (const sub of crit.subCriteria) {
      const note = sub.note?.trim();
      if (note) lines.push(`- ${sub.code}: ${note}`);
    }
  }
  return lines;
}

function createInlineHeaderField(
  name: string,
  label: string,
  value: string,
  y: number,
  font: Font,
  cache: Map<string | number, unknown>,
  dottedFallback: string | null = null,
): Promise<{ schema: TextSchema; height: number }> {
  return (async () => {
    const content =
      dottedFallback !== null
        ? dottedFallback
        : `${escapeInlineMarkdown(label)} **${escapeInlineMarkdown(value)}**`;
    const schema: TextSchema = {
      name,
      type: 'text',
      readOnly: true,
      content,
      position: { x: PAGE_LEFT, y },
      width: TABLE_WIDTH,
      height: 5,
      fontName: 'Times New Roman',
      fontSize: 12,
      alignment: 'left',
      verticalAlignment: 'top',
      lineHeight: 1.18,
      characterSpacing: 0,
      fontColor: '#000000',
      backgroundColor: '',
      padding: { top: 0, right: 0, bottom: 0, left: 0 },
      textFormat: 'inline-markdown',
      fontVariants: INLINE_FONT_VARIANTS,
      fontVariantFallback: 'error',
    } as TextSchema;
    const measured = await measureTextHeight({ value: content, schema, font, _cache: cache });
    const minLineH = content.split('\n').length * 12 * 1.18 * MM_PER_PT;
    const height = Math.ceil((Math.max(4.6, measured, minLineH) + 0.25) * 100) / 100;
    schema.height = height;
    return { schema, height };
  })();
}

async function appendSummaryAppendixPage(
  data: EvaluationPrintData,
  font: Font,
  cache: Map<string | number, unknown>,
): Promise<Schema[][]> {
  const appendixPages: Schema[][] = [];
  let currentPage: Schema[] = [];
  let y = 22;
  const pushLine = async (
    name: string,
    text: string,
    options: {
      bold?: boolean;
      italic?: boolean;
      size?: number;
      align?: 'left' | 'center';
      gap?: number;
    } = {},
  ) => {
    const size = options.size ?? 11.5;
    const schema = createTextSchema(name, text, PAGE_LEFT, y, TABLE_WIDTH, 6, {
      fontName: options.bold
        ? 'Times New Roman Bold'
        : options.italic
          ? 'Times New Roman Italic'
          : 'Times New Roman',
      fontSize: size,
      alignment: options.align ?? 'left',
      lineHeight: 1.35,
    });
    const measured = await measureTextHeight({ value: text, schema, font, _cache: cache });
    const minLineH = text.split('\n').length * size * 1.35 * MM_PER_PT;
    const h = Math.max(6, Math.ceil((Math.max(measured, minLineH) + 0.6) * 100) / 100);
    if (y + h > PAGE_BOTTOM && currentPage.length > 0) {
      appendixPages.push(currentPage);
      currentPage = [];
      y = 22;
      schema.position.y = y;
    }
    schema.height = h;
    currentPage.push(schema);
    y = Math.round((y + h + (options.gap ?? 3)) * 100) / 100;
  };

  await pushLine('appendix_title', 'PHỤ LỤC TÓM TẮT THÔNG TIN PHIẾU CHẤM', {
    bold: true,
    size: 13.5,
    align: 'center',
    gap: 6,
  });
  const rows: string[] = [
    `Sản phẩm: ${data.product.name}`,
    `Mã hồ sơ hệ thống: ${data.product.code ?? data.product.id}`,
    `Mã số sản phẩm: ${formatCriteriaProductCode(data.product)}`,
    `Phân loại / Bộ tiêu chí: ${data.criteriaSet.name ?? data.product.categoryName}`,
    `Giám khảo: ${data.judge.fullName}${data.judge.organizationUnitName ? ` (${data.judge.organizationUnitName})` : ''}`,
    `Phạm vi phân công: ${data.isPartialScope ? `Một phần (${data.scopeMaxScore} điểm)` : `Toàn bộ (${data.scopeMaxScore} điểm)`}`,
    `Tổng điểm thực đạt: ${formatExactScore(data.total)} / ${data.scopeMaxScore} điểm`,
    `Trạng thái phiếu: ${data.isDraft ? 'BẢN NHÁP — CHƯA NỘP' : `Đã nộp (${formatDateTime(data.submittedAt) || '—'})`}`,
  ];
  if (!data.isDraft && !data.historicalValuesVerified) {
    rows.push(
      'Lưu ý dữ liệu lịch sử: Phiếu được nộp trước thời điểm nâng cấp; một số trường đơn vị hoặc thời điểm có thể không đầy đủ.',
    );
  }
  for (let index = 0; index < rows.length; index++) {
    await pushLine(`appendix_item_${index + 1}`, rows[index]);
  }
  if (currentPage.length > 0) {
    appendixPages.push(currentPage);
  }
  return appendixPages;
}

export async function buildCriteriaPrintTemplate(
  input: BlankCriteriaPrintData | EvaluationPrintData,
  font: Font,
  options: CriteriaTemplateBuildOptions = {},
): Promise<CriteriaTemplateBuildResult> {
  assertPrintFontsLoaded(font);
  const measurer = createFontMeasurer(font);
  const cache = measurer.cache;

  const isEvaluation = input.kind === 'EVALUATION';
  const productHeader: CriteriaPrintProductHeader | null = isEvaluation
    ? input.product
    : (input.product ?? null);

  const staticCandidate = findStaticCriteriaSetConfig({
    categoryId: isEvaluation
      ? (input.criteriaSet.categoryId ?? input.product.categoryId)
      : input.criteriaSet.categoryId,
    categoryName: isEvaluation ? input.product.categoryName : input.criteriaSet.categoryName,
    criteriaSetName: input.criteriaSet.name,
  });

  let activeConfig: StaticCriteriaSetConfig;
  let selectedOptions = new Set<OptionRow>();
  let usedStaticConfig = false;
  let historicalMismatchWarning: string | undefined;

  if (!isEvaluation) {
    if (staticCandidate && isBlankSetCompatible(input.criteriaSet, staticCandidate)) {
      activeConfig = staticCandidate;
      usedStaticConfig = true;
    } else {
      const built = buildDynamicRowsConfig(
        input.criteriaSet.name ?? input.criteriaSet.categoryName,
        `(Sản phẩm: ${input.criteriaSet.categoryName})`,
        input.criteriaSet.criteria.map((c) => ({
          criterionName: c.name,
          sectionCode: c.sectionCode,
          sectionName: c.sectionName,
          code: c.code,
          maxScore: c.maxScore,
          inScope: true,
          subCriteria: c.subCriteria.map((s) => ({
            code: s.code,
            content: s.content,
            selectedOptionId: null,
            selectedLabel: null,
            points: null,
            options: s.options,
          })),
        })),
      );
      activeConfig = built.config;
    }
  } else {
    const mapped = staticCandidate ? mapEvaluationSelectionsToStatic(input, staticCandidate) : null;
    if (staticCandidate && mapped?.matched) {
      activeConfig = staticCandidate;
      selectedOptions = mapped.selectedOptions;
      usedStaticConfig = true;
    } else {
      if (staticCandidate && !mapped?.matched) {
        historicalMismatchWarning =
          'Cấu trúc tiêu chí hoặc phương án của phiếu lịch sử không khớp hoàn toàn với bộ tiêu chí chuẩn hiện hành; bản in chuyển sang dựng bảng hai cột trực tiếp từ dữ liệu phiếu để tránh tích nhầm.';
      }
      const built = buildDynamicRowsConfig(
        input.criteriaSet.name ?? input.product.categoryName,
        `(Sản phẩm: ${input.product.categoryName})`,
        input.criteria.map((c) => ({
          criterionName: c.name,
          sectionCode: c.sectionCode,
          sectionName: c.sectionName,
          code: c.code,
          maxScore: c.maxScore,
          inScope: c.inScope,
          subCriteria: c.subCriteria.map((s) => ({
            code: s.code,
            content: s.content,
            selectedOptionId: s.selectedOptionId,
            selectedLabel: s.selectedLabel,
            points: s.points,
            options: s.options,
          })),
        })),
      );
      activeConfig = built.config;
      selectedOptions = built.selectedOptions;
    }
  }

  const pages: Schema[][] = [[]];
  let currentPageIdx = 0;
  let y = PAGE_TOP;

  const pushHeaderText = async (
    name: string,
    text: string,
    cfg: {
      fontName?:
        | 'Times New Roman'
        | 'Times New Roman Bold'
        | 'Times New Roman Italic'
        | 'Times New Roman Bold Italic';
      fontSize: number;
      lineHeight: number;
      alignment?: 'left' | 'center' | 'right';
      x?: number;
      width?: number;
      gap?: number;
    },
  ) => {
    const x = cfg.x ?? PAGE_LEFT;
    const width = cfg.width ?? TABLE_WIDTH;
    const schema = createTextSchema(name, text, x, y, width, 5, {
      fontName: cfg.fontName ?? 'Times New Roman',
      fontSize: cfg.fontSize,
      lineHeight: cfg.lineHeight,
      alignment: cfg.alignment ?? 'left',
    });
    const measured = await measureTextHeight({ value: text, schema, font, _cache: cache });
    const minLineH = text.split('\n').length * cfg.fontSize * cfg.lineHeight * MM_PER_PT;
    schema.height = Math.ceil((Math.max(4.4, measured, minLineH) + 0.25) * 100) / 100;
    pages[currentPageIdx].push(schema);
    y = Math.round((y + schema.height + (cfg.gap ?? 0.5)) * 100) / 100;
  };

  if (isEvaluation && input.isDraft) {
    pages[0].push(
      createTextSchema('draft_mark', 'BẢN NHÁP', 154, 10, 36, 5.5, {
        fontName: 'Times New Roman Bold',
        fontSize: 12,
        alignment: 'right',
        lineHeight: 1.1,
      }),
    );
  }

  await pushHeaderText('header_title', activeConfig.title, {
    fontName: 'Times New Roman Bold',
    fontSize: 13,
    lineHeight: 1.18,
    gap: 0.4,
  });
  await pushHeaderText('header_subtitle', activeConfig.groupSubtitle, {
    fontName: 'Times New Roman',
    fontSize: 13,
    lineHeight: 1.18,
    gap: 0.8,
  });
  await pushHeaderText('header_divider', '----------------', {
    fontName: 'Times New Roman',
    fontSize: 12.5,
    lineHeight: 1.05,
    alignment: 'center',
    x: PAGE_LEFT + (TABLE_WIDTH - 50) / 2,
    width: 50,
    gap: 0.9,
  });

  const leaderBaseSchema: TextSchema = {
    name: 'leader_tmp',
    type: 'text',
    readOnly: true,
    content: '',
    position: { x: PAGE_LEFT, y: 0 },
    width: TABLE_WIDTH - 2.5,
    height: 5,
    fontName: 'Times New Roman',
    fontSize: 12,
    alignment: 'left',
    verticalAlignment: 'top',
    lineHeight: 1.18,
    characterSpacing: 0,
    fontColor: '#000000',
    backgroundColor: '',
    padding: { top: 0, right: 0, bottom: 0, left: 0 },
    textFormat: 'inline-markdown',
    fontVariants: INLINE_FONT_VARIANTS,
    fontVariantFallback: 'error',
  } as TextSchema;

  const appendInlineHeader = async (
    name: string,
    label: string,
    value: string | null | undefined,
    blankPrefix: string,
    gap = 0.35,
    exactBlank: string | null = null,
  ) => {
    const clean = value?.trim();
    const fallback = clean
      ? null
      : (exactBlank ?? (await measurer.dottedLeader(blankPrefix, leaderBaseSchema)));
    const { schema, height } = await createInlineHeaderField(
      name,
      label,
      clean ?? '',
      y,
      font,
      cache,
      fallback,
    );
    pages[currentPageIdx].push(schema);
    y = Math.round((y + height + gap) * 100) / 100;
  };

  await appendInlineHeader(
    'header_product_name',
    'Tên sản phẩm:',
    productHeader?.name,
    'Tên sản phẩm: ',
  );
  await appendInlineHeader(
    'header_product_code',
    'Mã số sản phẩm:',
    productHeader ? formatCriteriaProductCode(productHeader) : null,
    'Mã số sản phẩm: ',
    0.25,
    'Mã số sản phẩm: (T)-(X)-(STT)-20.......',
  );

  await pushHeaderText(
    'header_code_legend',
    'T: Mã tỉnh- X: Mã xã- STT: Số Thứ tự sản phẩm do xã lập thống kê - Năm đánh giá. Mã đơn vị hành chính theo Quyết định số 19/2025/QĐ-TTg ngày 30/6/2025',
    {
      fontName: 'Times New Roman Italic',
      fontSize: 12,
      lineHeight: 1.16,
      gap: 0.45,
    },
  );

  await appendInlineHeader(
    'header_entity_name',
    'Tên chủ thể sản xuất:',
    productHeader?.entityName,
    'Tên chủ thể sản xuất: ',
  );
  await appendInlineHeader(
    'header_phone',
    'Số điện thoại:',
    productHeader?.phone,
    'Số điện thoại: ',
  );
  await appendInlineHeader(
    'header_address',
    'Địa chỉ:',
    productHeader?.contactAddress,
    'Địa chỉ: ',
    0.45,
  );

  if (activeConfig.disqualificationNote) {
    await pushHeaderText('header_disqualification', activeConfig.disqualificationNote, {
      fontName: 'Times New Roman Italic',
      fontSize: 12,
      lineHeight: 1.16,
      gap: 1.0,
    });
  } else {
    y = Math.round((y + 0.6) * 100) / 100;
  }

  const preparedRows: PreparedTableRow[] = [];
  for (let i = 0; i < activeConfig.rows.length; i++) {
    const r = activeConfig.rows[i];
    const checked = r.kind === 'option' && selectedOptions.has(r);
    preparedRows.push(await prepareRow(i, r, checked, font, cache));
  }

  let pageHasTableRows = false;
  let lastRowOnPage: PreparedTableRow | null = null;

  const closeBottomBorder = (row: PreparedTableRow | null) => {
    if (!row) return;
    const lw = row.leftSchema.borderWidth as Record<string, number> | undefined;
    const sw = row.scoreSchema.borderWidth as Record<string, number> | undefined;
    if (lw) lw.bottom = 0.12;
    if (sw) sw.bottom = 0.12;
  };

  for (let i = 0; i < preparedRows.length; i++) {
    const item = preparedRows[i];
    const isHeadingRow =
      item.row.kind === 'table-header' ||
      item.row.kind === 'section' ||
      item.row.kind === 'criterion' ||
      item.row.kind === 'subcriterion' ||
      item.row.kind === 'branch-note' ||
      item.row.kind === 'branch-heading';
    const nextRow = i + 1 < preparedRows.length ? preparedRows[i + 1] : null;
    const requiredHeight =
      isHeadingRow && nextRow && item.rowHeight + nextRow.rowHeight <= PAGE_BOTTOM - PAGE_TOP
        ? item.rowHeight + nextRow.rowHeight
        : item.rowHeight;

    if (pageHasTableRows && y + requiredHeight > PAGE_BOTTOM) {
      closeBottomBorder(lastRowOnPage);
      pages.push([]);
      currentPageIdx += 1;
      y = PAGE_TOP;
      pageHasTableRows = false;
      lastRowOnPage = null;
    }

    const rowY = Math.round(y * 100) / 100;
    item.leftSchema.position.y = rowY;
    item.scoreSchema.position.y = rowY;
    pages[currentPageIdx].push(item.leftSchema, item.scoreSchema);

    if (item.hasCheckbox) {
      pages[currentPageIdx].push(makeCheckboxSchema(`crit_row_${i}_box`, rowY, item.rowHeight));
      if (item.isChecked) {
        pages[currentPageIdx].push(
          makeCheckmarkSchema(`crit_row_${i}_check`, rowY, item.rowHeight),
        );
      }
    }

    y = Math.round((rowY + item.rowHeight) * 100) / 100;
    pageHasTableRows = true;
    lastRowOnPage = item;
  }
  closeBottomBorder(lastRowOnPage);

  y = Math.round((y + 1.8) * 100) / 100;

  if (activeConfig.showStarFootnote !== false) {
    const footnoteText =
      activeConfig.starFootnote ??
      'Dấu sao là yêu cầu tối thiểu phải đạt theo các cấp độ sao (*** - 3 sao;  - 4 sao; - 5 sao)';
    const { schemas: footSchemas, bottomY } = await measurer.layoutInlineParagraph(
      'footer_star_note',
      [
        { text: 'Ghi chú: ', fontName: 'Times New Roman Bold Italic' },
        { text: footnoteText, fontName: 'Times New Roman Italic' },
      ],
      {
        x: PAGE_LEFT,
        y,
        width: TABLE_WIDTH,
        fontSize: 11.5,
        lineHeight: 1.2,
      },
    );
    if (bottomY > PAGE_BOTTOM) {
      const shiftY = PAGE_TOP - y;
      pages.push([]);
      currentPageIdx += 1;
      for (const s of footSchemas) s.position.y = Math.round((s.position.y + shiftY) * 100) / 100;
      y = Math.round((bottomY + shiftY) * 100) / 100;
    } else {
      y = bottomY;
    }
    pages[currentPageIdx].push(...footSchemas);
    y = Math.round((y + 1.6) * 100) / 100;
  }

  // Evaluator opinions + Signature block
  const notes = isEvaluation ? collectEvaluationNotes(input) : [];
  const opinionHeading = createTextSchema(
    'opinion_heading',
    'Ý kiến của người đánh giá:',
    PAGE_LEFT,
    y,
    TABLE_WIDTH,
    6.8,
    { fontName: 'Times New Roman Bold', fontSize: 12, lineHeight: 1.5 },
  );
  const opinionLineBase = createTextSchema('opinion_tmp', '', PAGE_LEFT, 0, TABLE_WIDTH, 6.4, {
    fontName: 'Times New Roman',
    fontSize: 12,
    lineHeight: 1.3,
  });

  const sigX = PAGE_LEFT + 84;
  const sigWidth = TABLE_WIDTH - 84;
  const judgeNameTrimmed = isEvaluation ? input.judge.fullName.trim() : '';
  let judgeNameSchema: TextSchema | null = null;
  let judgeNameHeight = 0;
  if (judgeNameTrimmed) {
    judgeNameSchema = createTextSchema('sig_judge_name', judgeNameTrimmed, sigX, 0, sigWidth, 6.2, {
      fontName: 'Times New Roman Bold',
      fontSize: 13,
      alignment: 'center',
      lineHeight: 1.15,
    });
    const measuredJudge = await measureTextHeight({
      value: judgeNameTrimmed,
      schema: judgeNameSchema,
      font,
      _cache: cache,
    });
    const minJudgeLineH = judgeNameTrimmed.split('\n').length * 13 * 1.15 * MM_PER_PT;
    judgeNameHeight =
      Math.round(
        Math.max(6.2, Math.ceil((Math.max(measuredJudge, minJudgeLineH) + 0.5) * 100) / 100) * 100,
      ) / 100;
    judgeNameSchema.height = judgeNameHeight;
  }
  const sigNeeded = isEvaluation
    ? judgeNameSchema
      ? Math.round((24.6 + judgeNameHeight) * 100) / 100
      : 23
    : 20;

  if (notes.length === 0) {
    const blankCount = activeConfig.opinionBlankLines ?? 5;
    const blankLeader = await measurer.dottedLeader('', opinionLineBase);
    const sigEstimate = isEvaluation ? Math.max(34, sigNeeded + 3) : 23;
    const headingGap = 11.5;
    const blankLineGap = 11.0;
    const blockHeight = headingGap + blankCount * blankLineGap + 1.8 + sigEstimate;
    if (y + blockHeight > PAGE_BOTTOM) {
      pages.push([]);
      currentPageIdx += 1;
      y = PAGE_TOP;
      opinionHeading.position.y = y;
    }
    pages[currentPageIdx].push(opinionHeading);
    y = Math.round((y + headingGap) * 100) / 100;
    for (let idx = 0; idx < blankCount; idx++) {
      pages[currentPageIdx].push(
        createTextSchema(`opinion_blank_${idx + 1}`, blankLeader, PAGE_LEFT, y, TABLE_WIDTH, 6.4, {
          fontName: 'Times New Roman',
          fontSize: 12,
          lineHeight: 1.2,
        }),
      );
      y = Math.round((y + blankLineGap) * 100) / 100;
    }
  } else {
    const wrappedNoteLines = (await measurer.wrap(notes.join('\n'), opinionLineBase)).filter(
      Boolean,
    );
    if (y + 14 > PAGE_BOTTOM) {
      pages.push([]);
      currentPageIdx += 1;
      y = PAGE_TOP;
      opinionHeading.position.y = y;
    }
    pages[currentPageIdx].push(opinionHeading);
    y = Math.round((y + 9.0) * 100) / 100;
    wrappedNoteLines.forEach((line, idx) => {
      if (y + 7.8 > PAGE_BOTTOM) {
        pages.push([]);
        currentPageIdx += 1;
        y = PAGE_TOP;
      }
      pages[currentPageIdx].push(
        createTextSchema(`opinion_note_${idx + 1}`, line, PAGE_LEFT, y, TABLE_WIDTH, 6.4, {
          fontName: 'Times New Roman',
          fontSize: 12,
          lineHeight: 1.3,
        }),
      );
      y = Math.round((y + 7.6) * 100) / 100;
    });
  }

  y = Math.round((y + 1.8) * 100) / 100;
  if (y + sigNeeded > PAGE_BOTTOM) {
    pages.push([]);
    currentPageIdx += 1;
    y = PAGE_TOP;
  }

  pages[currentPageIdx].push(
    createTextSchema('sig_date', '..., ngày ... tháng ... năm ...', sigX, y, sigWidth, 6.0, {
      fontName: 'Times New Roman Italic',
      fontSize: 12,
      alignment: 'center',
      lineHeight: 1.15,
    }),
  );
  y = Math.round((y + 6.0) * 100) / 100;
  pages[currentPageIdx].push(
    createTextSchema('sig_role', 'Người đánh giá', sigX, y, sigWidth, 6.4, {
      fontName: 'Times New Roman Bold',
      fontSize: 13,
      alignment: 'center',
      lineHeight: 1.15,
    }),
  );
  y = Math.round((y + 6.2) * 100) / 100;
  pages[currentPageIdx].push(
    createTextSchema('sig_note', '(Ký và ghi rõ họ tên)', sigX, y, sigWidth, 6.0, {
      fontName: 'Times New Roman Italic',
      fontSize: 12,
      alignment: 'center',
      lineHeight: 1.15,
    }),
  );

  if (judgeNameSchema) {
    y = Math.round((y + 13.5) * 100) / 100;
    judgeNameSchema.position.y = y;
    pages[currentPageIdx].push(judgeNameSchema);
  }

  if (isEvaluation && options.includeSummaryAppendix) {
    pages.push(...(await appendSummaryAppendixPage(input, font, cache)));
  }

  const template: Template = {
    basePdf: A4_BASE_PDF,
    schemas: pages,
  };

  return {
    template,
    usedStaticConfig,
    historicalMismatchWarning,
  };
}

function getRowMembers(
  template: Template,
  rowIndex: string,
): Array<{ field: Schema; role: 'label' | 'score' | 'box' | 'check'; pageIndex: number }> {
  const members: Array<{
    field: Schema;
    role: 'label' | 'score' | 'box' | 'check';
    pageIndex: number;
  }> = [];
  (template.schemas as Schema[][]).forEach((page, pageIndex) => {
    for (const field of page) {
      const m = field.name.match(CRITERIA_ROW_RE);
      if (m && m[1] === rowIndex) {
        members.push({
          field,
          role: m[2] as 'label' | 'score' | 'box' | 'check',
          pageIndex,
        });
      }
    }
  });
  return members;
}

export function syncCriteriaRowUpdate(
  next: Template,
  field: Schema,
  key: string,
  value: string | number,
): boolean {
  const match = field.name.match(CRITERIA_ROW_RE);
  if (!match) return false;
  const members = getRowMembers(next, match[1]);
  const label = members.find((m) => m.role === 'label')?.field;
  const score = members.find((m) => m.role === 'score')?.field;
  const box = members.find((m) => m.role === 'box')?.field;
  const check = members.find((m) => m.role === 'check')?.field;
  if (!label || !score) return false;

  const num = typeof value === 'number' ? value : Number(value);
  if (key === 'x' && Number.isFinite(num)) {
    const oldX = field.position.x;
    const dx = num - oldX;
    label.position.x = Math.round((label.position.x + dx) * 100) / 100;
    score.position.x = Math.round((score.position.x + dx) * 100) / 100;
    if (box) box.position.x = Math.round((box.position.x + dx) * 100) / 100;
    if (check) check.position.x = Math.round((check.position.x + dx) * 100) / 100;
    return true;
  }
  if (key === 'y' && Number.isFinite(num)) {
    const oldY = field.position.y;
    const dy = num - oldY;
    label.position.y = Math.round((label.position.y + dy) * 100) / 100;
    score.position.y = Math.round((score.position.y + dy) * 100) / 100;
    if (box) box.position.y = Math.round((box.position.y + dy) * 100) / 100;
    if (check) check.position.y = Math.round((check.position.y + dy) * 100) / 100;
    return true;
  }
  if (key === 'width' && Number.isFinite(num)) {
    if (field === label) {
      const oldW = label.width;
      label.width = num;
      score.position.x = Math.round((score.position.x + (num - oldW)) * 100) / 100;
      return true;
    }
    if (field === score) {
      score.width = num;
      return true;
    }
  }
  if (key === 'height' && Number.isFinite(num) && (field === label || field === score)) {
    label.height = num;
    score.height = num;
    if (box) {
      box.position.y = Math.round((label.position.y + (num - box.height) / 2) * 100) / 100;
      if (check) {
        check.position.y =
          Math.round((box.position.y + (box.height - check.height) / 2) * 100) / 100;
      }
    }
    return true;
  }
  return false;
}

export function moveCriteriaRowToPage(
  next: Template,
  selectedName: string,
  fromPage: number,
  toPage: number,
): boolean {
  const match = selectedName.match(CRITERIA_ROW_RE);
  if (!match) return false;
  const targetRow = match[1];
  const pages = next.schemas as Schema[][];
  if (fromPage === toPage || !pages[fromPage] || !pages[toPage]) return false;

  const moving = pages[fromPage].filter((f) => {
    const m = f.name.match(CRITERIA_ROW_RE);
    return m && m[1] === targetRow;
  });
  if (!moving.length) return false;
  pages[fromPage] = pages[fromPage].filter((f) => !moving.includes(f));
  pages[toPage].push(...moving);
  return true;
}

export function mergeCriteriaSummaryAppendix(current: Template, nextBaseline: Template): Template {
  const withoutOldAppendix = (current.schemas as Schema[][])
    .map((page) => page.filter((field) => !field.name.startsWith('appendix_')))
    .filter((page, index, list) => page.length > 0 || index < list.length - 1);
  const newAppendixPages = (nextBaseline.schemas as Schema[][]).filter((page) =>
    page.some((field) => field.name.startsWith('appendix_')),
  );
  const schemas = [
    ...(withoutOldAppendix.length ? withoutOldAppendix : [[]]),
    ...structuredClone(newAppendixPages),
  ];
  return { ...structuredClone(nextBaseline), schemas };
}

export function alignCriteriaRowsOnChange(candidate: Template, previous: Template): Template {
  const next = structuredClone(candidate);
  const before = new Map<string, { field: Schema; page: number }>();
  (previous.schemas as Schema[][]).forEach((page, pageIndex) => {
    for (const field of page) before.set(field.name, { field, page: pageIndex });
  });
  const after = new Map<string, { field: Schema; page: number }>();
  (next.schemas as Schema[][]).forEach((page, pageIndex) => {
    for (const field of page) after.set(field.name, { field, page: pageIndex });
  });

  const rowIds = new Set<string>();
  for (const name of before.keys()) {
    const m = name.match(CRITERIA_ROW_RE);
    if (m) rowIds.add(m[1]);
  }

  for (const rowId of rowIds) {
    const labelAfter = after.get(`crit_row_${rowId}_label`);
    const scoreAfter = after.get(`crit_row_${rowId}_score`);
    const labelBefore = before.get(`crit_row_${rowId}_label`);
    const scoreBefore = before.get(`crit_row_${rowId}_score`);
    if (!labelAfter || !scoreAfter || !labelBefore || !scoreBefore) continue;

    const sameGeometry = (a: { field: Schema; page: number }, b: { field: Schema; page: number }) =>
      a.page === b.page &&
      a.field.position.x === b.field.position.x &&
      a.field.position.y === b.field.position.y &&
      a.field.width === b.field.width &&
      a.field.height === b.field.height;

    const changed = [
      { nextItem: labelAfter, prevItem: labelBefore },
      { nextItem: scoreAfter, prevItem: scoreBefore },
    ].filter(({ nextItem, prevItem }) => !sameGeometry(nextItem, prevItem));

    if (changed.length !== 1) continue;
    const { nextItem: driver, prevItem: driverPrev } = changed[0];
    const sibling = driver === labelAfter ? scoreAfter : labelAfter;
    const box = after.get(`crit_row_${rowId}_box`);
    const check = after.get(`crit_row_${rowId}_check`);

    const dx = driver.field.position.x - driverPrev.field.position.x;
    const dy = driver.field.position.y - driverPrev.field.position.y;
    const dw = driver.field.width - driverPrev.field.width;

    if (driver === labelAfter) {
      sibling.field.position.x = Math.round((sibling.field.position.x + dx + dw) * 100) / 100;
    } else {
      sibling.field.position.x = Math.round((sibling.field.position.x + dx) * 100) / 100;
    }
    sibling.field.position.y = Math.round((sibling.field.position.y + dy) * 100) / 100;
    sibling.field.height = driver.field.height;

    if (sibling.page !== driver.page) {
      next.schemas[sibling.page] = (next.schemas[sibling.page] as Schema[]).filter(
        (f) => f.name !== sibling.field.name,
      );
      (next.schemas[driver.page] as Schema[]).push(sibling.field);
    }

    for (const extra of [box, check]) {
      if (!extra) continue;
      extra.field.position.x = Math.round((extra.field.position.x + dx) * 100) / 100;
      extra.field.position.y =
        Math.round(
          (driver.field.position.y + (driver.field.height - extra.field.height) / 2) * 100,
        ) / 100;
      if (extra.page !== driver.page) {
        next.schemas[extra.page] = (next.schemas[extra.page] as Schema[]).filter(
          (f) => f.name !== extra.field.name,
        );
        (next.schemas[driver.page] as Schema[]).push(extra.field);
      }
    }
  }
  return next;
}

export function validateCriteriaPdfmeLayout(candidate: unknown, baseline: Template): Template {
  const validated = validateA4PdfmeLayout(candidate, baseline);
  const placements = new Map<string, { field: Schema; pageIndex: number }>();
  (validated.schemas as Schema[][]).forEach((page, pageIndex) => {
    for (const field of page) {
      placements.set(field.name, { field, pageIndex });
    }
  });

  const rowIds = new Set<string>();
  for (const field of baseline.schemas.flat()) {
    const m = field.name.match(CRITERIA_ROW_RE);
    if (m) rowIds.add(m[1]);
  }

  for (const rowId of rowIds) {
    const left = placements.get(`crit_row_${rowId}_label`);
    const score = placements.get(`crit_row_${rowId}_score`);
    if (!left || !score) {
      throw new Error('Không được xóa ô tiêu chí hoặc ô thang điểm.');
    }
    if (
      left.pageIndex !== score.pageIndex ||
      Math.abs(left.field.position.y - score.field.position.y) > 0.02 ||
      Math.abs(left.field.height - score.field.height) > 0.02 ||
      Math.abs(left.field.position.x + left.field.width - score.field.position.x) > 0.02
    ) {
      throw new Error('Ô tiêu chí và ô thang điểm phải đi cùng hàng, cùng trang.');
    }

    const box = placements.get(`crit_row_${rowId}_box`);
    if (box) {
      if (
        box.pageIndex !== left.pageIndex ||
        box.field.position.x < left.field.position.x - 0.05 ||
        box.field.position.x + box.field.width > left.field.position.x + left.field.width + 0.05 ||
        box.field.position.y < left.field.position.y - 0.05 ||
        box.field.position.y + box.field.height > left.field.position.y + left.field.height + 0.05
      ) {
        throw new Error('Ô vuông lựa chọn phải nằm trọn trong hàng phương án.');
      }
      const check = placements.get(`crit_row_${rowId}_check`);
      if (check) {
        if (
          check.pageIndex !== box.pageIndex ||
          check.field.position.x < box.field.position.x - 0.25 ||
          check.field.position.x + check.field.width >
            box.field.position.x + box.field.width + 0.25 ||
          check.field.position.y < box.field.position.y - 0.25 ||
          check.field.position.y + check.field.height >
            box.field.position.y + box.field.height + 0.25
        ) {
          throw new Error('Dấu tích chọn phải nằm trong ô vuông tương ứng.');
        }
      }
    }
  }

  return validated;
}
