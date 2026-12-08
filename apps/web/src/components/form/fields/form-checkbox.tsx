import { useSelector } from '@tanstack/react-form';
import { cn } from '@/lib/utils';
import { resolveFieldDescribedBy } from '@/components/form/form-errors';
import { useResolvedField, type BaseFieldLayoutProps } from '@/components/form/form-field-layout';
import InputError from '@/components/input-error';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';

type FormCheckboxProps = BaseFieldLayoutProps & { disabled?: boolean };

export function FormCheckbox(props: FormCheckboxProps) {
  const meta = useResolvedField<boolean>(props.id);
  const {
    label,
    hint,
    hintId,
    optional,
    required,
    className,
    id: _id,
    disabled,
    ...controlProps
  } = props;
  const isTouched = useSelector(meta.field.store, (state) => state.meta.isTouched);
  const error =
    meta.error ||
    (required && !disabled && isTouched && !meta.value ? 'Vui lòng chọn mục này.' : '');
  const resolvedHintId = hintId ?? `${meta.id}-hint`;

  return (
    <div data-slot='form-checkbox' className={cn('flex min-w-0 flex-col gap-1', className)}>
      <div className='flex items-start gap-2.5'>
        <span
          className='mt-0.5 inline-flex shrink-0'
          onInvalidCapture={() => meta.field.setMeta((prev) => ({ ...prev, isTouched: true }))}
        >
          <Checkbox
            {...controlProps}
            id={meta.id}
            name={meta.field.name}
            checked={meta.value}
            required={required}
            disabled={disabled || meta.isSubmitting}
            onCheckedChange={(checked) => meta.handleChange(checked === true)}
            onBlur={meta.handleBlur}
            aria-invalid={Boolean(error)}
            aria-describedby={resolveFieldDescribedBy(
              meta.id,
              Boolean(hint),
              Boolean(error),
              hintId,
              props['aria-describedby'],
            )}
          />
        </span>
        <div className='flex min-w-0 flex-col gap-0.5'>
          <Label
            htmlFor={meta.id}
            required={required}
            className='cursor-pointer leading-snug font-medium'
          >
            {label}
            {optional ? (
              <span className='field-optional text-muted-foreground ml-1.5 text-xs font-normal'>
                {optional}
              </span>
            ) : null}
          </Label>
          {hint && (
            <p
              id={resolvedHintId}
              className='field-hint text-muted-foreground m-0 text-xs leading-relaxed'
            >
              {hint}
            </p>
          )}
        </div>
      </div>
      <InputError id={`${meta.id}-error`} role='alert' message={error} className='mt-0.5' />
    </div>
  );
}
