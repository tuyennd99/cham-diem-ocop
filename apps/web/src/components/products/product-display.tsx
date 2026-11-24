import type { ProductStatus } from '@ocop/shared';
import {
  ADMIN_PRODUCT_DETAIL_TAB,
  ATTACHMENT_TYPE,
  PRODUCT_DATE_BASIS,
  PRODUCT_REGISTRATION_TYPE,
} from '@/constants/consts';
import {
  ADMIN_DASHBOARD_STATUS_LABEL,
  PRODUCT_STATUS_TONE,
  REGISTRANT_PRODUCT_STATUS_LABEL,
} from '@/constants/product-status';
import { vietnameseDateInput, vietnameseInclusiveEndInput } from '@/lib/admin-date';
import type { AdminProductDetailTab, AdminProductSearch } from '@/lib/admin-search';
import { Badge } from '@/components/ui/badge';

export const PRODUCT_DETAIL_TABS: readonly AdminProductDetailTab[] = [
  ADMIN_PRODUCT_DETAIL_TAB.INFORMATION,
  ADMIN_PRODUCT_DETAIL_TAB.REGISTRATION,
  ADMIN_PRODUCT_DETAIL_TAB.FILES,
  ADMIN_PRODUCT_DETAIL_TAB.PROGRESS,
  ADMIN_PRODUCT_DETAIL_TAB.RESULTS,
];

export const DEFAULT_PRODUCT_LIST_SEARCH: AdminProductSearch = {
  page: 1,
  limit: 20,
};

export function formatRegistrationType(type?: unknown): string {
  if (type === PRODUCT_REGISTRATION_TYPE.FIRST) return 'Lần đầu';
  if (type === PRODUCT_REGISTRATION_TYPE.UPGRADE) return 'Nâng hạng';
  if (type === PRODUCT_REGISTRATION_TYPE.REASSESSMENT) return 'Đánh giá lại';
  return typeof type === 'string' && type ? type : 'Chưa khai báo';
}

export function formatDateBasisLabel(
  basis?: typeof PRODUCT_DATE_BASIS.SUBMITTED_AT | typeof PRODUCT_DATE_BASIS.COMPLETED_AT,
): string {
  return basis === PRODUCT_DATE_BASIS.COMPLETED_AT ? 'Ngày hoàn tất' : 'Ngày nộp';
}

export function formatProductStatusBadge(status: ProductStatus, isOwner: boolean) {
  const label = isOwner
    ? (REGISTRANT_PRODUCT_STATUS_LABEL[status] ?? status)
    : (ADMIN_DASHBOARD_STATUS_LABEL[status] ?? status);
  return (
    <Badge variant='outline' className={PRODUCT_STATUS_TONE[status]}>
      {label}
    </Badge>
  );
}

export function deriveProductListDateInputs(search: AdminProductSearch): {
  from: string;
  to: string;
  fromTouched: boolean;
  toTouched: boolean;
} {
  let from = '';
  let to = '';
  if (search.from) {
    try {
      from = vietnameseDateInput(search.from);
    } catch {
      from = '';
    }
  }
  if (search.toExclusive) {
    try {
      to = vietnameseInclusiveEndInput(search.toExclusive);
    } catch {
      to = '';
    }
  }
  return { from, to, fromTouched: false, toTouched: false };
}

export function partitionProductAttachments<T extends { type?: string }>(
  attachments: T[],
): {
  imageAttachments: T[];
  documentAttachments: T[];
} {
  return {
    imageAttachments: attachments.filter((file) => file.type === ATTACHMENT_TYPE.IMAGE),
    documentAttachments: attachments.filter((file) => file.type !== ATTACHMENT_TYPE.IMAGE),
  };
}
