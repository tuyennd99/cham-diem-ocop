import { useMemo, useState, type FocusEventHandler } from 'react';
import { ALL } from '@/constants/consts';
import {
  filterAndGroupCategories,
  normalizeCategorySearch,
  type CategoryGroupingItem,
} from '@/lib/category-grouping';
import {
  Combobox,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
} from '@/components/ui/combobox';

export type CategoryComboboxOption = CategoryGroupingItem;

export interface CategoryComboboxProps {
  id?: string;
  value?: string;
  onValueChange: (value: string) => void;
  categories: readonly CategoryComboboxOption[];
  allowAll?: boolean;
  allLabel?: string;
  placeholder?: string;
  emptyText?: string;
  triggerAriaLabel?: string;
  disabled?: boolean;
  onBlur?: FocusEventHandler<HTMLInputElement>;
  fallbackOption?: { id: string; label: string } | null;
}

export function CategoryCombobox({
  id,
  value,
  onValueChange,
  categories,
  allowAll = true,
  allLabel = 'Tất cả loại sản phẩm',
  placeholder,
  emptyText = 'Không tìm thấy loại sản phẩm phù hợp.',
  triggerAriaLabel = 'Mở danh sách loại sản phẩm',
  disabled = false,
  onBlur,
  fallbackOption = null,
}: CategoryComboboxProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const normalizedQuery = normalizeCategorySearch(searchQuery);

  const groups = useMemo(
    () => filterAndGroupCategories(categories, searchQuery),
    [categories, searchQuery],
  );

  const showFallback =
    Boolean(fallbackOption) &&
    (!normalizedQuery || normalizeCategorySearch(fallbackOption!.label).includes(normalizedQuery));
  const showAll = allowAll && !normalizedQuery;
  const hasVisibleResults = showAll || showFallback || groups.length > 0;
  const resolvedValue = value || ALL;
  const resolvedPlaceholder = placeholder ?? (allowAll ? allLabel : 'Chọn loại sản phẩm');

  return (
    <Combobox
      value={resolvedValue}
      disabled={disabled}
      manualFiltering
      onInputValueChange={setSearchQuery}
      onOpenChange={(open) => {
        if (!open) setSearchQuery('');
      }}
      onValueChange={(nextValue) => {
        setSearchQuery('');
        onValueChange(nextValue === ALL ? '' : nextValue);
      }}
    >
      <ComboboxAnchor>
        <ComboboxInput id={id} placeholder={resolvedPlaceholder} onBlur={onBlur} />
        <ComboboxTrigger aria-label={triggerAriaLabel} />
      </ComboboxAnchor>
      <ComboboxContent>
        {!hasVisibleResults && <ComboboxEmpty keepVisible>{emptyText}</ComboboxEmpty>}
        {showAll && <ComboboxItem value={ALL}>{allLabel}</ComboboxItem>}
        {showFallback && fallbackOption && (
          <ComboboxItem value={fallbackOption.id}>{fallbackOption.label}</ComboboxItem>
        )}
        {groups.map((group) => (
          <ComboboxGroup key={group.groupName}>
            <ComboboxGroupLabel className='text-fg bg-secondary/60 mt-1 rounded-xs px-2 py-1 text-[11px] font-bold tracking-wide uppercase first:mt-0'>
              {group.groupName}
            </ComboboxGroupLabel>
            {group.subGroups.map((subGroup) => (
              <div key={`${group.groupName}::${subGroup.subGroupName ?? ''}`}>
                {subGroup.subGroupName && (
                  <div
                    className='text-muted-foreground px-3 pt-1.5 pb-0.5 text-xs font-semibold'
                    role='presentation'
                  >
                    {subGroup.subGroupName}
                  </div>
                )}
                {subGroup.items.map((item) => (
                  <ComboboxItem
                    key={item.id}
                    value={item.id}
                    label={item.name}
                    disabled={item.unavailable}
                    className={subGroup.subGroupName ? 'pl-5' : 'pl-3'}
                  >
                    {item.name}
                    {item.unavailable ? ' · Đã ngừng sử dụng' : ''}
                  </ComboboxItem>
                ))}
              </div>
            ))}
          </ComboboxGroup>
        ))}
      </ComboboxContent>
    </Combobox>
  );
}
