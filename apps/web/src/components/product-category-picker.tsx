import { useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronRight } from 'lucide-react';
import { filterAndGroupCategories, type CategoryGroupingItem } from '@/lib/category-grouping';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';

interface ProductCategoryPickerProps {
  id: string;
  value?: string;
  categories: readonly CategoryGroupingItem[];
  disabled?: boolean;
  invalid?: boolean;
  onBlur?: () => void;
  onValueChange: (value: string) => void;
}

export function ProductCategoryPicker({
  id,
  value,
  categories,
  disabled,
  invalid,
  onBlur,
  onValueChange,
}: ProductCategoryPickerProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [activeGroup, setActiveGroup] = useState<string | null>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const groups = useMemo(() => filterAndGroupCategories(categories, query), [categories, query]);
  const selected = categories.find((category) => category.id === value);
  const selectedGroup = selected && filterAndGroupCategories([selected])[0]?.groupName;
  const active = groups.find((group) => group.groupName === activeGroup);

  function focusFirst(selector: string) {
    requestAnimationFrame(() =>
      contentRef.current?.querySelector<HTMLButtonElement>(selector)?.focus(),
    );
  }

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        setOpen(nextOpen);
        if (nextOpen) setActiveGroup(selectedGroup ?? null);
        else {
          setQuery('');
          onBlur?.();
        }
      }}
    >
      <PopoverTrigger asChild>
        <button
          id={id}
          type='button'
          data-form-control='true'
          disabled={disabled}
          aria-invalid={invalid || undefined}
          aria-describedby={invalid ? `${id}-error` : undefined}
          className='border-input bg-surface text-fg focus-visible:ring-ring/50 aria-invalid:border-destructive flex h-9 min-h-9 w-full items-center justify-between gap-2 rounded-md border px-3 py-1.5 text-left text-sm shadow-xs focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50'
        >
          <span className='truncate' title={selected?.name}>
            {selected?.name ?? 'Chọn loại sản phẩm'}
          </span>
          <ChevronDown aria-hidden='true' className='size-4 shrink-0' />
        </button>
      </PopoverTrigger>
      <PopoverContent
        ref={contentRef}
        align='start'
        className='max-h-[min(400px,var(--radix-popover-content-available-height))] w-[min(640px,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] gap-2 overflow-y-auto p-2'
      >
        <Input
          aria-label='Tìm nhóm hoặc loại sản phẩm'
          placeholder='Tìm nhóm hoặc loại sản phẩm…'
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveGroup(null);
          }}
          onKeyDown={(event) => {
            if (event.key === 'ArrowDown') {
              event.preventDefault();
              focusFirst('[data-category-group]');
            }
          }}
        />
        {groups.length === 0 ? (
          <p className='text-muted-foreground px-2 py-4 text-sm'>
            Không tìm thấy loại sản phẩm phù hợp.
          </p>
        ) : (
          <div className='grid gap-2 sm:grid-cols-2'>
            <div aria-label='Nhóm sản phẩm' className='flex min-w-0 flex-col gap-1'>
              {groups.map((group) => (
                <button
                  key={group.groupName}
                  data-category-group
                  type='button'
                  aria-expanded={active?.groupName === group.groupName}
                  className='hover:bg-accent-soft focus-visible:ring-ring aria-expanded:bg-accent-soft flex min-h-11 w-full items-center justify-between gap-2 rounded px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none'
                  onPointerEnter={(event) => {
                    if (event.pointerType === 'mouse') setActiveGroup(group.groupName);
                  }}
                  onClick={() => setActiveGroup(group.groupName)}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowRight') {
                      event.preventDefault();
                      setActiveGroup(group.groupName);
                      focusFirst('[data-category-item]:not(:disabled)');
                    }
                    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                      event.preventDefault();
                      const buttons = Array.from(
                        contentRef.current?.querySelectorAll<HTMLButtonElement>(
                          '[data-category-group]',
                        ) ?? [],
                      );
                      const index = buttons.indexOf(event.currentTarget);
                      buttons[
                        (index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) %
                          buttons.length
                      ]?.focus();
                    }
                  }}
                >
                  {group.groupName}
                  <ChevronRight aria-hidden='true' className='size-4 shrink-0' />
                </button>
              ))}
            </div>
            {active && (
              <div
                aria-label={`Phân loại thuộc ${active.groupName}`}
                className='border-border flex min-w-0 flex-col gap-1 border-t pt-2 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-2'
              >
                {active.subGroups.map((subGroup) => (
                  <div key={subGroup.subGroupName ?? ''}>
                    {subGroup.subGroupName && (
                      <p className='text-muted-foreground px-3 py-1 text-xs font-semibold'>
                        {subGroup.subGroupName}
                      </p>
                    )}
                    {subGroup.items.map((item) => (
                      <button
                        key={item.id}
                        data-category-item
                        type='button'
                        disabled={item.unavailable}
                        aria-pressed={item.id === value}
                        className='hover:bg-accent-soft focus-visible:ring-ring flex min-h-11 w-full items-center justify-between gap-2 rounded px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50'
                        onClick={() => {
                          onValueChange(item.id);
                          setOpen(false);
                          setQuery('');
                          onBlur?.();
                        }}
                        onKeyDown={(event) => {
                          if (event.key === 'ArrowLeft') {
                            event.preventDefault();
                            contentRef.current
                              ?.querySelector<HTMLButtonElement>(
                                '[data-category-group][aria-expanded="true"]',
                              )
                              ?.focus();
                          }
                          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                            event.preventDefault();
                            const buttons = Array.from(
                              contentRef.current?.querySelectorAll<HTMLButtonElement>(
                                '[data-category-item]:not(:disabled)',
                              ) ?? [],
                            );
                            const index = buttons.indexOf(event.currentTarget);
                            buttons[
                              (index + (event.key === 'ArrowDown' ? 1 : buttons.length - 1)) %
                                buttons.length
                            ]?.focus();
                          }
                        }}
                      >
                        <span>
                          {item.name}
                          {item.unavailable ? ' · Đã ngừng sử dụng' : ''}
                        </span>
                        {item.id === value && (
                          <Check aria-hidden='true' className='size-4 shrink-0' />
                        )}
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}
