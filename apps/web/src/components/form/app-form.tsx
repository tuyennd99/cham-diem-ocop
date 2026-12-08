import { useState, type ReactNode } from 'react';
import { useSelector, type AnyFormApi } from '@tanstack/react-form';
import type { ButtonProps } from '@/types/ui';
import { messageOf } from '@/lib/api-error';
import { cn } from '@/lib/utils';
import AlertError from '@/components/alert-error';
import { Button } from '@/components/ui/button';
import { formContext, useFormContext } from './form-context';

export type AppFormProps = {
  form: AnyFormApi;
  error?: string;
  errorTitle?: string;
  className?: string;
  footer?: ReactNode;
  children: ReactNode;
};

export type FormSubmitButtonProps = Omit<ButtonProps, 'type'> & { busyLabel?: ReactNode };

export type FormActionsProps = {
  submitLabel: ReactNode;
  busyLabel?: ReactNode;
  cancelLabel?: ReactNode;
  onCancel?: () => void;
  disabled?: boolean;
  className?: string;
  children?: ReactNode;
};

export function AppForm({
  form,
  error,
  errorTitle = 'Không thể lưu',
  className,
  footer,
  children,
}: AppFormProps) {
  const [unexpectedError, setUnexpectedError] = useState('');
  const message = error || unexpectedError;
  return (
    <formContext.Provider value={form}>
      <form
        className={className}
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
          if (form.state.isSubmitting) return;
          setUnexpectedError('');
          void form.handleSubmit().catch((cause: unknown) => setUnexpectedError(messageOf(cause)));
        }}
      >
        {children}
        {message && (
          <div className={cn(footer && 'shrink-0 px-4 pb-3 sm:px-6')}>
            <AlertError title={errorTitle} errors={[message]} />
          </div>
        )}
        {footer}
      </form>
    </formContext.Provider>
  );
}

export function FormSubmitButton({
  busyLabel = 'Đang lưu…',
  disabled,
  loading = false,
  children,
  ...props
}: FormSubmitButtonProps) {
  const form = useFormContext();
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  const canSubmit = useSelector(form.store, (state) => state.canSubmit);
  return (
    <Button
      {...props}
      type='submit'
      loading={isSubmitting || loading}
      disabled={disabled || isSubmitting || loading || !canSubmit}
    >
      {isSubmitting || loading ? busyLabel : children}
    </Button>
  );
}

export function FormActions({
  submitLabel,
  busyLabel,
  cancelLabel = 'Đóng',
  onCancel,
  disabled,
  className,
  children,
}: FormActionsProps) {
  const form = useFormContext();
  const isSubmitting = useSelector(form.store, (state) => state.isSubmitting);
  return (
    <div className={cn('admin-actions justify-end', className)}>
      {onCancel && (
        <Button
          type='button'
          variant='secondary'
          disabled={disabled || isSubmitting}
          onClick={onCancel}
        >
          {cancelLabel}
        </Button>
      )}
      <FormSubmitButton busyLabel={busyLabel} disabled={disabled}>
        {submitLabel}
      </FormSubmitButton>
      {children}
    </div>
  );
}
