import type { ReactNode } from 'react';
import type { ProductRegistrationType } from '@ocop/shared';
import { Filter, RotateCcw } from 'lucide-react';
import { ALL, PRODUCT_REGISTRATION_TYPE } from '@/constants/consts';
import { FormField } from '@/components/form-field';
import { ProvinceCombobox } from '@/components/province-combobox';
import { Button } from '@/components/ui/button';
import {
  Combobox,
  ComboboxAnchor,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxTrigger,
} from '@/components/ui/combobox';
import { Input } from '@/components/ui/input';

export interface AnalyticsFilterBarValues {
  categoryId?: string;
  localityId?: string;
  registrationType?: ProductRegistrationType;
  assessmentYear?: number;
}

export interface AnalyticsFilterBarProps {
  idPrefix: string;
  categoryFieldId?: string;
  localityFieldLabel?: string;
  assessmentYearLabel?: string;
  showAdvanced: boolean;
  onToggleAdvanced: () => void;
  advancedCount?: number;
  hasExtraFilters: boolean;
  onResetFilters: () => void;
  primaryFields: ReactNode;
  values: AnalyticsFilterBarValues;
  onChangeFilters: (patch: Partial<AnalyticsFilterBarValues>) => void;
  categories: ReadonlyArray<{ id: string; name: string }>;
  localities: ReadonlyArray<{ id: string; name: string; provinceName: string }>;
  localityProvince: string;
  onLocalityProvinceChange: (nextProvince: string) => void;
}

export function AnalyticsFilterBar({
  idPrefix,
  categoryFieldId = `${idPrefix}-category-id`,
  localityFieldLabel = 'Địa bàn cụ thể (xã / phường)',
  assessmentYearLabel = 'Năm đánh giá hồ sơ',
  showAdvanced,
  onToggleAdvanced,
  advancedCount = 0,
  hasExtraFilters,
  onResetFilters,
  primaryFields,
  values,
  onChangeFilters,
  categories,
  localities,
  localityProvince,
  onLocalityProvinceChange,
}: AnalyticsFilterBarProps) {
  const advancedFiltersId = `${idPrefix}-advanced-filters`;
  const provinceFieldId = `${idPrefix}-locality-province`;
  const localityFieldId = `${idPrefix}-locality-id`;
  const registrationTypeFieldId = `${idPrefix}-registration-type`;
  const assessmentYearFieldId = `${idPrefix}-assessment-year`;

  return (
    <>
      <div className='admin-filters'>
        {primaryFields}

        <div className='admin-actions admin-filter-actions'>
          <Button type='submit'>Áp dụng</Button>
          <Button
            type='button'
            variant='secondary'
            aria-expanded={showAdvanced}
            aria-controls={advancedFiltersId}
            onClick={onToggleAdvanced}
          >
            <Filter className='size-4' aria-hidden='true' />
            <span>Bộ lọc khác</span>
            {advancedCount > 0 && <span className='admin-filter-count'>{advancedCount}</span>}
          </Button>
          {hasExtraFilters && (
            <Button type='button' variant='secondary' onClick={onResetFilters}>
              <RotateCcw className='size-4' aria-hidden='true' />
              <span>Xóa bộ lọc</span>
            </Button>
          )}
        </div>
      </div>

      <div id={advancedFiltersId} hidden={!showAdvanced} className='advanced-filter-grid'>
        <FormField label='Danh mục sản phẩm' htmlFor={categoryFieldId}>
          <Combobox
            value={values.categoryId ?? ALL}
            onValueChange={(value) =>
              onChangeFilters({
                categoryId: value === ALL ? undefined : value,
              })
            }
          >
            <ComboboxAnchor>
              <ComboboxInput id={categoryFieldId} placeholder='Tất cả danh mục' />
              <ComboboxTrigger aria-label='Mở danh sách danh mục' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy danh mục phù hợp.</ComboboxEmpty>
              <ComboboxItem value={ALL}>Tất cả danh mục</ComboboxItem>
              {categories.map((cat) => (
                <ComboboxItem key={cat.id} value={cat.id}>
                  {cat.name}
                </ComboboxItem>
              ))}
            </ComboboxContent>
          </Combobox>
        </FormField>

        <FormField label='Tỉnh / Thành phố' htmlFor={provinceFieldId}>
          <ProvinceCombobox
            id={provinceFieldId}
            value={localityProvince}
            allLabel='Tất cả tỉnh / thành phố'
            placeholder='Tất cả tỉnh / thành phố'
            onValueChange={(nextProvince) => {
              onLocalityProvinceChange(nextProvince);
              onChangeFilters({ localityId: undefined });
            }}
          />
        </FormField>

        <FormField label={localityFieldLabel} htmlFor={localityFieldId}>
          <Combobox
            value={values.localityId ?? ALL}
            disabled={!localityProvince && !values.localityId}
            onValueChange={(value) =>
              onChangeFilters({
                localityId: value === ALL ? undefined : value,
              })
            }
          >
            <ComboboxAnchor>
              <ComboboxInput
                id={localityFieldId}
                placeholder={
                  localityProvince ? 'Tất cả xã / phường trong tỉnh' : 'Chọn tỉnh / thành phố trước'
                }
              />
              <ComboboxTrigger aria-label='Mở danh sách địa bàn' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy địa bàn phù hợp.</ComboboxEmpty>
              <ComboboxItem value={ALL}>Tất cả địa bàn</ComboboxItem>
              {localities.map((loc) => (
                <ComboboxItem key={loc.id} value={loc.id}>
                  {loc.name} · {loc.provinceName}
                </ComboboxItem>
              ))}
            </ComboboxContent>
          </Combobox>
        </FormField>

        <FormField label='Loại đăng ký' htmlFor={registrationTypeFieldId}>
          <Combobox
            value={values.registrationType ?? ALL}
            onValueChange={(value) =>
              onChangeFilters({
                registrationType: (value === ALL ? undefined : value) as
                  ProductRegistrationType | undefined,
              })
            }
          >
            <ComboboxAnchor>
              <ComboboxInput id={registrationTypeFieldId} placeholder='Tất cả' />
              <ComboboxTrigger aria-label='Mở danh sách loại đăng ký' />
            </ComboboxAnchor>
            <ComboboxContent>
              <ComboboxEmpty>Không tìm thấy loại đăng ký.</ComboboxEmpty>
              <ComboboxItem value={ALL}>Tất cả</ComboboxItem>
              <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.FIRST}>Lần đầu</ComboboxItem>
              <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.UPGRADE}>Nâng hạng</ComboboxItem>
              <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.REASSESSMENT}>
                Đánh giá lại
              </ComboboxItem>
            </ComboboxContent>
          </Combobox>
        </FormField>

        <FormField label={assessmentYearLabel} htmlFor={assessmentYearFieldId}>
          <Input
            id={assessmentYearFieldId}
            type='number'
            min={2020}
            max={2100}
            placeholder='Tất cả'
            value={values.assessmentYear ?? ''}
            onChange={(event) =>
              onChangeFilters({
                assessmentYear: event.target.value ? Number(event.target.value) : undefined,
              })
            }
          />
        </FormField>
      </div>
    </>
  );
}
