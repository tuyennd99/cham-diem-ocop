import { ALL } from '@/constants/consts';
import { ADMINISTRATIVE_PROVINCES } from '@/lib/administrative-divisions';
import {
  Combobox,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
} from '@/components/ui/combobox';

export interface ProvinceComboboxProps {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (nextProvince: string) => void;
  onBlur?: () => void;
  placeholder?: string;
  emptyText?: string;
  allLabel?: string;
  allowClear?: boolean;
  clearLabel?: string;
  preserveUnknownValue?: boolean;
  disabled?: boolean;
  triggerAriaLabel?: string;
  className?: string;
  'aria-required'?: boolean;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

export function ProvinceCombobox({
  id,
  name,
  value,
  onValueChange,
  onBlur,
  placeholder = 'Chọn tỉnh / thành phố',
  emptyText = 'Không tìm thấy tỉnh / thành phố.',
  allLabel,
  allowClear = false,
  clearLabel = 'Bỏ chọn',
  preserveUnknownValue = false,
  disabled = false,
  triggerAriaLabel = 'Mở danh sách tỉnh / thành phố',
  className,
  'aria-required': ariaRequired,
  'aria-invalid': ariaInvalid,
  'aria-describedby': ariaDescribedBy,
}: ProvinceComboboxProps) {
  const comboboxValue = allLabel ? value || ALL : value || '';
  const hasUnknownValue =
    preserveUnknownValue &&
    Boolean(value) &&
    !ADMINISTRATIVE_PROVINCES.some((province) => province.name_with_type === value);

  return (
    <Combobox
      value={comboboxValue}
      disabled={disabled}
      autoHighlight
      onValueChange={(nextValue) => {
        onValueChange(nextValue === ALL ? '' : nextValue);
      }}
    >
      <ComboboxAnchor className={className}>
        <ComboboxInput
          id={id}
          name={name}
          placeholder={placeholder}
          onBlur={onBlur}
          aria-required={ariaRequired}
          aria-invalid={ariaInvalid}
          aria-describedby={ariaDescribedBy}
        />
        <ComboboxTrigger aria-label={triggerAriaLabel} />
      </ComboboxAnchor>
      <ComboboxContent>
        <ComboboxEmpty>{emptyText}</ComboboxEmpty>
        {allLabel ? (
          <ComboboxItem value={ALL}>{allLabel}</ComboboxItem>
        ) : allowClear ? (
          <ComboboxItem value={ALL}>{clearLabel}</ComboboxItem>
        ) : null}
        {hasUnknownValue && <ComboboxItem value={value}>{value}</ComboboxItem>}
        {ADMINISTRATIVE_PROVINCES.map((province) => (
          <ComboboxItem key={province.code} value={province.name_with_type}>
            {province.name_with_type}
          </ComboboxItem>
        ))}
      </ComboboxContent>
    </Combobox>
  );
}
