import type { ComponentProps, HTMLAttributes } from 'react';
import { XIcon } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import { cn } from '@/lib/utils';

export const Dialog = DialogPrimitive.Root;
export const DialogTrigger = DialogPrimitive.Trigger;
export const DialogPortal = DialogPrimitive.Portal;
export const DialogClose = DialogPrimitive.Close;

export function DialogOverlay({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return (
    <DialogPrimitive.Overlay
      data-slot='dialog-overlay'
      className={cn(
        'data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 bg-fg/50 fixed inset-0 z-50',
        className,
      )}
      {...props}
    />
  );
}

export function isInsideComboboxContent(target: EventTarget | null): boolean {
  return target instanceof Element && target.closest('[data-slot="combobox-content"]') !== null;
}

export function DialogContent({
  className,
  children,
  showCloseButton = true,
  layout = 'default',
  onPointerDownOutside,
  onFocusOutside,
  onInteractOutside,
  ...props
}: ComponentProps<typeof DialogPrimitive.Content> & {
  showCloseButton?: boolean;
  layout?: 'default' | 'sticky';
}) {
  const isSticky = layout === 'sticky';
  return (
    <DialogPortal>
      <DialogOverlay />
      <DialogPrimitive.Content
        data-slot='dialog-content'
        data-layout={isSticky ? 'sticky' : undefined}
        onPointerDownOutside={(event) => {
          if (isInsideComboboxContent(event.target)) {
            event.preventDefault();
          }
          onPointerDownOutside?.(event);
        }}
        onFocusOutside={(event) => {
          if (isInsideComboboxContent(event.target)) {
            event.preventDefault();
          }
          onFocusOutside?.(event);
        }}
        onInteractOutside={(event) => {
          if (isInsideComboboxContent(event.target)) {
            event.preventDefault();
          }
          onInteractOutside?.(event);
        }}
        className={cn(
          'border-border bg-background fixed top-1/2 left-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 rounded-lg border shadow-lg duration-200',
          isSticky
            ? 'flex max-h-[calc(100dvh-2rem)] flex-col gap-0 overflow-hidden p-0'
            : 'grid grid-cols-1 gap-4 p-4 sm:p-6',
          className,
        )}
        {...props}
      >
        {children}
        {showCloseButton && (
          <DialogPrimitive.Close
            data-slot='dialog-close'
            className='focus-visible:ring-ring absolute top-3 right-3 inline-flex size-8 items-center justify-center rounded-xs opacity-70 transition-opacity hover:opacity-100 focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:outline-none disabled:pointer-events-none'
          >
            <XIcon className='size-4' aria-hidden='true' />
            <span className='sr-only'>Đóng</span>
          </DialogPrimitive.Close>
        )}
      </DialogPrimitive.Content>
    </DialogPortal>
  );
}

export function DialogHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot='dialog-header'
      className={cn('flex flex-col gap-1.5 text-left', className)}
      {...props}
    />
  );
}

export function DialogBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot='dialog-body'
      className={cn('min-h-0 flex-1 overflow-y-auto px-4 py-4 sm:px-6', className)}
      {...props}
    />
  );
}

export function DialogFooter({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      data-slot='dialog-footer'
      className={cn('flex flex-col-reverse gap-2 sm:flex-row sm:justify-end', className)}
      {...props}
    />
  );
}

export function DialogTitle({ className, ...props }: ComponentProps<typeof DialogPrimitive.Title>) {
  return (
    <DialogPrimitive.Title
      data-slot='dialog-title'
      className={cn('font-brand text-lg leading-none font-semibold tracking-tight', className)}
      {...props}
    />
  );
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description
      data-slot='dialog-description'
      className={cn('text-muted-foreground text-sm', className)}
      {...props}
    />
  );
}
