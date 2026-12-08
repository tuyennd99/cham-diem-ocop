export interface DataTableParams {
  page: number; // 1-based
  limit: number;
  sort: { id: string; desc: boolean } | null;
  search: string;
}

export type PaginationRangeItem = number | 'ellipsis';

export function getPageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

export function clampPage(page: number, pageCount: number): number {
  return Math.min(Math.max(page, 1), pageCount);
}

/**
 * Compute target page when removing 1 item from the current page.
 * Returns `currentPage - 1` only when deleting the sole row on the last page (`currentPage > 1`),
 * otherwise `null` to stay on the current page.
 */
export function getPageAfterItemRemoval(
  currentPage: number,
  visibleRowCount: number,
  totalPages?: number,
): number | null {
  if (currentPage <= 1 || visibleRowCount > 1) return null;
  if (totalPages !== undefined && currentPage < totalPages) return null;
  return currentPage - 1;
}

/**
 * Build a compact 1-based page list with ellipsis markers for long page ranges.
 * Always keeps page 1 and `totalPages` clickable, and avoids replacing a single page gap with `…`.
 */
export function buildPaginationItems(
  currentPage: number,
  totalPages: number,
  siblingCount = 1,
): PaginationRangeItem[] {
  if (!Number.isFinite(totalPages) || totalPages <= 0) return [];
  const safeTotal = Math.floor(totalPages);
  const safeSiblings = Math.max(0, Math.floor(siblingCount));
  const maxVisibleWithoutEllipsis = safeSiblings * 2 + 5;

  if (safeTotal <= maxVisibleWithoutEllipsis) {
    return Array.from({ length: safeTotal }, (_, index) => index + 1);
  }

  const current = clampPage(Math.floor(currentPage), safeTotal);
  const leftSibling = Math.max(current - safeSiblings, 1);
  const rightSibling = Math.min(current + safeSiblings, safeTotal);

  const showLeftEllipsis = leftSibling > 3;
  const showRightEllipsis = rightSibling < safeTotal - 2;

  if (!showLeftEllipsis && showRightEllipsis) {
    const leftCount = 3 + 2 * safeSiblings;
    return [...Array.from({ length: leftCount }, (_, index) => index + 1), 'ellipsis', safeTotal];
  }

  if (showLeftEllipsis && !showRightEllipsis) {
    const rightCount = 3 + 2 * safeSiblings;
    const start = safeTotal - rightCount + 1;
    return [1, 'ellipsis', ...Array.from({ length: rightCount }, (_, index) => start + index)];
  }

  const middleLength = rightSibling - leftSibling + 1;
  return [
    1,
    'ellipsis',
    ...Array.from({ length: middleLength }, (_, index) => leftSibling + index),
    'ellipsis',
    safeTotal,
  ];
}
