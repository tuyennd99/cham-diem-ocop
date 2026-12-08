export type CriteriaRowKind =
  | 'table-header'
  | 'section'
  | 'criterion'
  | 'subcriterion'
  | 'note'
  | 'branch-note'
  | 'branch-heading'
  | 'option'
  | 'total';

export interface TableHeaderRow {
  kind: 'table-header';
  label: string;
  score: string;
}

export interface SectionRow {
  kind: 'section';
  code: string;
  label: string;
  score: number;
}

export interface CriterionRow {
  kind: 'criterion';
  code: string;
  label: string;
  hint?: string;
  hintSameLine?: boolean;
  regularSuffix?: string;
  score: number;
}

export interface SubCriterionRow {
  kind: 'subcriterion';
  code: string;
  label: string;
  hint?: string;
  hintSameLine?: boolean;
  regularSuffix?: string;
  score: number;
}

export interface NoteRow {
  kind: 'note';
  label: string;
}

export interface BranchNoteRow {
  kind: 'branch-note';
  label: string;
}

export interface BranchHeadingRow {
  kind: 'branch-heading';
  label: string;
}

export interface OptionRow {
  kind: 'option';
  subCode: string;
  label: string;
  italicParts?: readonly string[];
  points: number | null;
  /** Optional DB seed point override when legacy JSON differs from PDF print value (e.g. Set 7 3.1 opt 2). */
  dbPoints?: number;
  /** Optional DB label aliases for minor seed wording drift while preserving verbatim PDF print text. */
  matchAliases?: readonly string[];
  /** Italicize the score cell text as printed in source PDF (e.g. Set 3 item 7, Set 11 item 6.2.3). */
  scoreItalic?: boolean;
}

export interface TotalRow {
  kind: 'total';
  label: string;
  score: number;
}

export type StaticCriteriaRow =
  | TableHeaderRow
  | SectionRow
  | CriterionRow
  | SubCriterionRow
  | NoteRow
  | BranchNoteRow
  | BranchHeadingRow
  | OptionRow
  | TotalRow;

export interface StaticCriteriaSetConfig {
  order: number;
  categoryKey: string;
  categoryAliases?: readonly string[];
  title: string;
  groupSubtitle: string;
  disqualificationNote?: string;
  opinionBlankLines?: number;
  showStarFootnote?: boolean;
  starFootnote?: string;
  rows: readonly StaticCriteriaRow[];
}
