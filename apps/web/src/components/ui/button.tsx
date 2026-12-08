import { cva } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import type { ButtonProps } from '@/types/ui';
import { cn } from '@/lib/utils';
import { Spinner } from '@/components/ui/spinner';

export const buttonVariants = cva(
  'button inline-flex min-h-9 items-center justify-center gap-2 rounded-md px-4 py-2 font-ui text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default:
          'button-primary border border-transparent bg-accent text-primary-foreground hover:bg-accent-hover',
        primary:
          'button-primary border border-transparent bg-accent text-primary-foreground hover:bg-accent-hover',
        secondary:
          'button-secondary border border-border bg-surface text-fg hover:border-accent hover:bg-accent-soft',
        destructive:
          'border border-transparent bg-destructive text-primary-foreground hover:opacity-90',
        'destructive-outline':
          'button-destructive-outline border border-destructive/35 bg-surface text-destructive hover:border-destructive hover:bg-destructive/10',
        outline: 'border border-border bg-surface text-fg hover:border-accent hover:bg-accent-soft',
        ghost: 'border border-transparent hover:bg-accent-soft text-fg',
        link: 'border border-transparent text-accent underline-offset-4 hover:underline',
      },
      size: {
        default: 'min-h-9 px-4 py-0',
        xs: 'min-h-6 h-6 rounded px-2 text-xs',
        sm: 'min-h-9 rounded-md px-3 text-xs',
        lg: 'min-h-9 rounded-md px-6 py-0 text-base',
        icon: 'size-9 min-w-9 min-h-9 aspect-square shrink-0 p-0',
        'icon-xs': 'size-6 min-w-6 min-h-6 aspect-square shrink-0 p-0',
        'icon-sm': 'size-8 min-w-8 min-h-8 aspect-square shrink-0 p-0',
      },
    },
    defaultVariants: {
      variant: 'primary',
      size: 'default',
    },
  },
);

export function Button({
  className,
  variant,
  size,
  asChild = false,
  loading = false,
  disabled,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : 'button';
  if (asChild) {
    return (
      <Comp
        data-slot='button'
        data-size={size ?? 'default'}
        className={cn(buttonVariants({ variant, size }), className)}
        {...props}
      >
        {children}
      </Comp>
    );
  }
  return (
    <Comp
      data-slot='button'
      data-size={size ?? 'default'}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        buttonVariants({ variant, size }),
        loading && size?.startsWith('icon') && '[&>svg:not([data-slot=spinner])]:hidden',
        className,
      )}
      {...props}
    >
      {loading && <Spinner className='size-4' aria-hidden='true' />}
      {children}
    </Comp>
  );
}
