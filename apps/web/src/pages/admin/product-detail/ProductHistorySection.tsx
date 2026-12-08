import { useRef, useState } from 'react';
import type { StatusHistoryItem } from '@/api/admin-products';
import { PageSection } from '@/layouts/PageLayout';
import { useProductHistory } from '@/queries/admin-products';
import type { ProductResultHistoryItem } from '@ocop/shared';
import { formatDateTime } from '@/lib/admin-date';
import { formatExactScore, formatStarRatingLabel } from '@/lib/print-format';
import { useRetry } from '@/hooks/use-retry';
import { Button } from '@/components/ui/button';
import { formatStatusLabel, RESULT_HISTORY_ACTION_LABELS } from './shared';

export function ProductHistorySection({ id, kind }: { id: string; kind: 'status' | 'result' }) {
  const [expanded, setExpanded] = useState(false);
  const expandButton = useRef<HTMLButtonElement>(null);
  const history = useProductHistory<StatusHistoryItem | ProductResultHistoryItem>(id, kind);
  const initialRetry = useRetry(
    history.isError && !history.data ? 'Không tải được lịch sử.' : '',
    history.refetch,
  );
  const refreshRetry = useRetry(
    history.isRefetchError && !history.isFetchNextPageError
      ? 'Không cập nhật được lịch sử; dữ liệu đang hiển thị có thể đã cũ.'
      : '',
    history.refetch,
  );
  const pages = history.data?.pages ?? [];
  const items = (expanded ? pages : pages.slice(0, 1)).flatMap((page) => page.items);
  const title =
    kind === 'status' ? 'Lịch sử trạng thái hồ sơ' : 'Lịch sử cập nhật & công bố kết quả';
  const canExpand = !expanded && pages.length > 1;

  return (
    <PageSection>
      <h2 className='mb-3'>{title}</h2>
      {history.isLoading && <p role='status'>Đang tải lịch sử...</p>}
      {initialRetry.error && !history.data && (
        <div role='alert'>
          {initialRetry.error}{' '}
          <Button
            variant='secondary'
            loading={initialRetry.retrying}
            onClick={() => void initialRetry.retry()}
          >
            Thử lại
          </Button>
        </div>
      )}
      {history.data && items.length === 0 && (
        <p className='text-muted text-sm'>Chưa có sự kiện nào.</p>
      )}
      {history.isFetchingNextPage && (
        <p className='sr-only' role='status'>
          Đang tải thêm {title.toLowerCase()}...
        </p>
      )}
      {items.length > 0 && (
        <ol className='record-list' style={{ paddingLeft: '20px', margin: 0 }}>
          {items.map((item) => (
            <li className='border-border border-b py-2 last:border-b-0' key={item.id}>
              {'sequence' in item ? (
                <>
                  <div>
                    <strong>{formatStatusLabel(item.fromStatus)}</strong> →{' '}
                    <strong>{formatStatusLabel(item.toStatus)}</strong>
                  </div>
                  <div className='text-muted mt-0.5 text-xs'>
                    {formatDateTime(item.createdAt)}
                    {item.actor ? ` · Người thực hiện: ${item.actor.fullName}` : ''}
                    {item.reason ? ` · Lý do: ${item.reason}` : ''}
                  </div>
                </>
              ) : (
                <>
                  <div>
                    <strong>{RESULT_HISTORY_ACTION_LABELS[item.action] ?? item.action}</strong>:{' '}
                    {item.finalScore !== null
                      ? `${formatExactScore(item.finalScore)} điểm · ${formatStarRatingLabel(item.starRating)}`
                      : 'Chưa chốt điểm'}
                  </div>
                  <div className='text-muted mt-0.5 text-xs'>
                    {formatDateTime(item.createdAt)}
                    {item.actor ? ` · bởi ${item.actor.fullName}` : ''}
                    {item.reason ? ` · Ghi chú: ${item.reason}` : ''}
                  </div>
                </>
              )}
            </li>
          ))}
        </ol>
      )}
      {history.isFetchNextPageError && (
        <p role='alert'>Không tải được lịch sử tiếp theo. Vui lòng thử lại.</p>
      )}
      {refreshRetry.error && (
        <div role='alert'>
          {refreshRetry.error}{' '}
          <Button
            variant='secondary'
            loading={refreshRetry.retrying}
            onClick={() => void refreshRetry.retry()}
          >
            Thử lại
          </Button>
        </div>
      )}
      {(canExpand || history.hasNextPage) && (
        <Button
          ref={expandButton}
          aria-label={`${history.isFetchingNextPage ? 'Đang tải' : history.isFetchNextPageError ? 'Thử lại tải' : 'Xem thêm'} ${title.toLowerCase()}`}
          variant='secondary'
          loading={history.isFetchingNextPage}
          disabled={history.isFetchingNextPage}
          onClick={() => {
            setExpanded(true);
            if (!canExpand) void history.fetchNextPage();
          }}
        >
          {history.isFetchingNextPage
            ? 'Đang tải...'
            : history.isFetchNextPageError
              ? 'Thử lại'
              : 'Xem thêm'}
        </Button>
      )}
      {expanded && pages.length > 1 && (
        <Button
          variant='secondary'
          aria-label={`Thu gọn ${title.toLowerCase()}`}
          onClick={() => {
            setExpanded(false);
            requestAnimationFrame(() => expandButton.current?.focus());
          }}
        >
          Thu gọn
        </Button>
      )}
    </PageSection>
  );
}
