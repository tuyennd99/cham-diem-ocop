import type { ComponentProps } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export function Pagination({ className, ...props }: ComponentProps<'nav'>) {
  return (
    <nav
      role='navigation'
      aria-label='Phân trang'
      data-slot='pagination'
      className={cn('flex items-center justify-center', className)}
      {...props}
    />
  );
}

export function PaginationContent({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      data-slot='pagination-content'
      className={cn('m-0 flex list-none flex-row items-center gap-1 p-0', className)}
      {...props}
    />
  );
}

export function PaginationItem({ ...props }: ComponentProps<'li'>) {
  return <li data-slot='pagination-item' {...props} />;
}

export interface PaginationButtonProps extends ComponentProps<'button'> {
  isActive?: boolean;
  loading?: boolean;
}

export function PaginationButton({
  className,
  isActive = false,
  loading = false,
  disabled,
  children,
  type = 'button',
  ...props
}: PaginationButtonProps) {
  return (
    <button
      type={type}
      aria-current={isActive ? 'page' : undefined}
      aria-busy={loading || undefined}
      disabled={disabled}
      data-slot='pagination-button'
      data-active={isActive ? 'true' : undefined}
      className={cn(
        buttonVariants({
          variant: isActive ? 'primary' : 'outline',
          size: 'sm',
        }),
        'min-w-9 px-2.5 tabular-nums aria-disabled:pointer-events-none aria-disabled:opacity-50',
        className,
      )}
      {...props}
    >
      {loading ? <Spinner aria-hidden='true' /> : children}
    </button>
  );
}

export function PaginationEllipsis({ className, ...props }: ComponentProps<'span'>) {
  return (
    <span
      aria-hidden='true'
      data-slot='pagination-ellipsis'
      className={cn(
        'text-muted-foreground flex size-9 items-center justify-center select-none',
        className,
      )}
      {...props}
    >
      <MoreHorizontal className='size-4' />
      <span className='sr-only'>Các trang khác</span>
    </span>
  );
}
