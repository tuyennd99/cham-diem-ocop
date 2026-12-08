import { Loader2Icon } from 'lucide-react';
import { cn } from '@/lib/utils';

function Spinner({
  className,
  'aria-hidden': ariaHidden,
  'aria-label': ariaLabel,
  role,
  ...props
}: React.ComponentProps<'svg'>) {
  const isHidden = ariaHidden === true || ariaHidden === 'true';
  return (
    <Loader2Icon
      data-slot='spinner'
      role={isHidden ? undefined : (role ?? 'status')}
      aria-hidden={ariaHidden}
      aria-label={isHidden ? undefined : (ariaLabel ?? 'Đang tải…')}
      className={cn('size-4 animate-spin', className)}
      {...props}
    />
  );
}

export { Spinner };
