import { FilterPanel } from '@/layouts';
import type { AdminUserRecord, LocalityRecord } from '@ocop/shared';
import { Link } from '@tanstack/react-router';
import { Building2, MapPin, RefreshCw } from 'lucide-react';
import type { RegistrantProduct, RegistrationUnitRecord } from '@/types/registrant';
import { ALL, PRODUCT_WORKSPACE_MODE } from '@/constants/consts';
import { messageOf } from '@/lib/api-error';
import type { ProductEditorFormValues, ProductEditorMode } from '@/lib/product-draft-editor';
import {
  applyRegistrationUnitToEditorValues,
  hasEnteredUnitDataToConfirm,
} from '@/lib/registration-units';
import type { ProductDraftFieldErrorKey } from '@/lib/save-product-draft';
import { useRetry } from '@/hooks/use-retry';
import AlertError from '@/components/alert-error';
import { FormField } from '@/components/form-field';
import { ProvinceCombobox } from '@/components/province-combobox';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Label } from '@/components/ui/label';

export interface ProductDraftFormHandle {
  Field: any;
  setFieldValue: (field: any, value: any, opts?: any) => void;
}

const UNIT_TEXT_FIELDS: Array<{
  name: 'entityName' | 'representativeName' | 'representativeTitle' | 'phone' | 'email';
  label: string;
  maxLength: number;
  type?: string;
  autoComplete?: string;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
}> = [
  {
    name: 'entityName',
    label: 'Tên đơn vị sản xuất',
    maxLength: 255,
    placeholder: 'Nhập tên đầy đủ của chủ thể / đơn vị sản xuất',
    required: true,
  },
  {
    name: 'representativeName',
    label: 'Người đại diện',
    maxLength: 255,
    placeholder: 'Nhập họ và tên người đại diện pháp luật',
    required: true,
  },
  {
    name: 'representativeTitle',
    label: 'Chức vụ người đại diện',
    maxLength: 255,
    placeholder: 'VD: Giám đốc, Chủ cơ sở…',
    required: true,
  },
  {
    name: 'phone',
    label: 'Số điện thoại',
    maxLength: 30,
    type: 'tel',
    autoComplete: 'tel',
    placeholder: 'VD: 0901 234 567',
  },
  {
    name: 'email',
    label: 'Email',
    maxLength: 320,
    type: 'email',
    autoComplete: 'email',
    placeholder: 'VD: lienhe@donvi.vn',
    disabled: true,
  },
];

export interface DraftAdminContextPanelProps {
  product: RegistrantProduct | null;
  existingRegistrant?: { fullName: string; email: string } | null;
  busy: boolean;
  registrantId: string;
  selectedRegistrant: AdminUserRecord | null;
  registrantSearch: string;
  registrantPage: number;
  registrantTotalPages: number;
  registrantItems: AdminUserRecord[];
  registrantPending: boolean;
  registrantError: unknown;
  reason: string;
  onRegistrantSearchChange: (value: string) => void;
  onRegistrantPageChange: (page: number) => void;
  onSelectRegistrant: (nextId: string, selected: AdminUserRecord | null) => void;
  onReasonChange: (value: string) => void;
}

export function DraftAdminContextPanel({
  product,
  existingRegistrant,
  busy,
  registrantId,
  selectedRegistrant,
  registrantSearch,
  registrantPage,
  registrantTotalPages,
  registrantItems,
  registrantPending,
  registrantError,
  reason,
  onRegistrantSearchChange,
  onRegistrantPageChange,
  onSelectRegistrant,
  onReasonChange,
}: DraftAdminContextPanelProps) {
  return (
    <FilterPanel className='draft-admin-context-card'>
      <div className='draft-step-header'>
        <div>
          <h2>Ngữ cảnh thao tác quản trị</h2>
          <p className='draft-step-subtitle'>
            Xác định chủ thể sở hữu hồ sơ và ghi rõ lý do tạo/chỉnh sửa thay người đăng ký.
          </p>
        </div>
        <Badge variant='secondary'>Quản trị viên</Badge>
      </div>
      <div className='admin-step-grid'>
        {!product ? (
          <div className='draft-lookup-box admin-step-span-2'>
            <div className='draft-lookup-header'>
              <div className='draft-lookup-title'>
                <Building2 className='size-4' aria-hidden='true' />
                <span>Chủ thể đăng ký sở hữu hồ sơ</span>
              </div>
              <div className='draft-lookup-pager'>
                <Button
                  variant='secondary'
                  size='sm'
                  type='button'
                  disabled={busy || registrantPage <= 1 || registrantPending}
                  onClick={() => onRegistrantPageChange(Math.max(1, registrantPage - 1))}
                >
                  Trước
                </Button>
                <span className='draft-lookup-page-label'>
                  {registrantTotalPages > 0
                    ? `Trang ${registrantPage}/${registrantTotalPages}`
                    : '0 kết quả'}
                </span>
                <Button
                  variant='secondary'
                  size='sm'
                  type='button'
                  disabled={
                    busy ||
                    registrantPending ||
                    registrantTotalPages === 0 ||
                    registrantPage >= registrantTotalPages
                  }
                  onClick={() => onRegistrantPageChange(registrantPage + 1)}
                >
                  Sau
                </Button>
              </div>
            </div>
            <div className='draft-lookup-grid draft-lookup-grid--admin'>
              <FormField
                label='Tìm người đăng ký đã xác minh (tên hoặc email)'
                htmlFor='admin-draft-registrant-search'
              >
                <Input
                  id='admin-draft-registrant-search'
                  value={registrantSearch}
                  disabled={busy}
                  onChange={(event) => onRegistrantSearchChange(event.target.value)}
                  maxLength={100}
                  placeholder='Nhập tên hoặc email người đăng ký…'
                />
              </FormField>
              <FormField
                label='Chọn người đăng ký'
                htmlFor='admin-draft-registrant-select'
                required
              >
                <Combobox
                  value={registrantId || ALL}
                  disabled={busy}
                  onValueChange={(value) => {
                    const nextId = value === ALL ? '' : value;
                    const selected = registrantItems.find(({ id }) => id === nextId) ?? null;
                    onSelectRegistrant(nextId, selected);
                  }}
                >
                  <ComboboxAnchor>
                    <ComboboxInput
                      id='admin-draft-registrant-select'
                      placeholder='Chọn người đăng ký'
                    />
                    <ComboboxTrigger />
                  </ComboboxAnchor>
                  <ComboboxContent>
                    <ComboboxEmpty>Không tìm thấy người đăng ký.</ComboboxEmpty>
                    <ComboboxItem value={ALL}>Chọn người đăng ký</ComboboxItem>
                    {selectedRegistrant &&
                      !registrantItems.some(({ id }) => id === selectedRegistrant.id) && (
                        <ComboboxItem value={selectedRegistrant.id}>
                          {selectedRegistrant.fullName} · {selectedRegistrant.email}
                        </ComboboxItem>
                      )}
                    {registrantItems.map((owner) => (
                      <ComboboxItem key={owner.id} value={owner.id}>
                        {owner.fullName} · {owner.email}
                      </ComboboxItem>
                    ))}
                  </ComboboxContent>
                </Combobox>
              </FormField>
              <FormField label='Lý do thao tác' htmlFor='admin-draft-reason' required>
                <Input
                  id='admin-draft-reason'
                  value={reason}
                  disabled={busy}
                  maxLength={255}
                  placeholder='Ghi rõ lý do nhập hoặc chỉnh sửa hộ người đăng ký…'
                  onChange={(event) => onReasonChange(event.target.value)}
                  required
                />
              </FormField>
            </div>
            {Boolean(registrantError) && (
              <AlertError
                title='Không tải được danh sách người đăng ký'
                errors={[messageOf(registrantError)]}
              />
            )}
          </div>
        ) : (
          <>
            <div>
              <span className='text-sm font-semibold'>Người đăng ký sở hữu hồ sơ</span>
              <p className='text-muted mt-1 text-sm'>
                {existingRegistrant?.fullName} · {existingRegistrant?.email}
              </p>
            </div>
            <FormField label='Lý do thao tác' htmlFor='admin-draft-reason' required>
              <Input
                id='admin-draft-reason'
                value={reason}
                disabled={busy}
                maxLength={255}
                placeholder='Ghi rõ lý do nhập hoặc chỉnh sửa hộ người đăng ký…'
                onChange={(event) => onReasonChange(event.target.value)}
                required
              />
            </FormField>
          </>
        )}
      </div>
    </FilterPanel>
  );
}

export interface DraftRegistrationUnitSectionProps {
  form: ProductDraftFormHandle;
  mode: ProductEditorMode;
  busy: boolean;
  product: RegistrantProduct | null;
  currentValues: ProductEditorFormValues;
  defaultPhone: string;
  liveFieldErrors: Partial<Record<ProductDraftFieldErrorKey, string>>;
  registrationUnits: RegistrationUnitRecord[];
  registrationUnitsLoading: boolean;
  registrationUnitsFetching: boolean;
  registrationUnitsError: unknown;
  onRefetchRegistrationUnits: () => Promise<unknown>;
  selectedUnitId: string;
  saveUnitToSettings: boolean;
  unitSaveNotice: string;
  onSelectedUnitIdChange: (unitId: string) => void;
  onSaveUnitToSettingsChange: (checked: boolean) => void;
  onClearUnitSaveNotice: () => void;
  onProvinceChange: (provinceName: string) => void;
  localityOptions: LocalityRecord[];
  localityError: unknown;
  staticWardsInProvince: ReadonlyArray<{ code: string; name: string; name_with_type: string }>;
  wardsLoading: boolean;
}

export function DraftRegistrationUnitSection({
  form,
  mode,
  busy,
  product,
  currentValues,
  defaultPhone,
  liveFieldErrors,
  registrationUnits,
  registrationUnitsLoading,
  registrationUnitsFetching,
  registrationUnitsError,
  onRefetchRegistrationUnits,
  selectedUnitId,
  saveUnitToSettings,
  unitSaveNotice,
  onSelectedUnitIdChange,
  onSaveUnitToSettingsChange,
  onClearUnitSaveNotice,
  onProvinceChange,
  localityOptions,
  localityError,
  staticWardsInProvince,
  wardsLoading,
}: DraftRegistrationUnitSectionProps) {
  const unitRetry = useRetry(
    registrationUnitsError ? messageOf(registrationUnitsError) : '',
    onRefetchRegistrationUnits,
  );
  const localityIdsByName = new Map(
    localityOptions.map((loc) => [loc.name.trim().toLowerCase(), loc]),
  );
  const currentComboValue = currentValues.localityId
    ? currentValues.localityId
    : currentValues.localityName
      ? `ward-name:${currentValues.localityName}`
      : ALL;

  return (
    <section className='draft-form-section' aria-labelledby='draft-section-unit'>
      <div className='draft-step-header'>
        <div>
          <h2 id='draft-section-unit'>1. Đơn vị đăng ký</h2>
          <p className='draft-step-subtitle'>
            Khai báo địa bàn hành chính, đơn vị sản xuất và thông tin liên hệ.
          </p>
        </div>
      </div>

      <div
        className={
          mode === PRODUCT_WORKSPACE_MODE.OWNER
            ? 'draft-unit-section-grid draft-unit-section-grid--owner'
            : 'draft-unit-section-grid draft-unit-section-grid--admin'
        }
      >
        <form.Field name='localityId'>
          {(field: any) => (
            <div className='draft-lookup-box draft-unit-col draft-unit-col--locality'>
              <div className='draft-lookup-header'>
                <div className='draft-lookup-title'>
                  <MapPin className='size-4' aria-hidden='true' />
                  <span>Địa bàn hành chính &amp; năm đăng ký</span>
                </div>
                {mode === PRODUCT_WORKSPACE_MODE.OWNER && (
                  <Link to='/my/settings' className='text-link text-xs'>
                    Quản lý đơn vị đã lưu →
                  </Link>
                )}
              </div>

              {mode === PRODUCT_WORKSPACE_MODE.OWNER && (
                <div className='mb-3'>
                  <div className='grid gap-3'>
                    <div data-slot='form-field' className='flex min-w-0 flex-col gap-1.5'>
                      <div className='flex flex-wrap items-center justify-between gap-2'>
                        <Label htmlFor='editor-registration-unit-select'>
                          Chọn đơn vị đã lưu hoặc nhập trực tiếp
                        </Label>
                        {!selectedUnitId && (
                          <div className='flex items-center gap-2'>
                            <Checkbox
                              id='editor-save-unit-to-settings'
                              checked={saveUnitToSettings}
                              disabled={busy}
                              onCheckedChange={(checked) => {
                                onSaveUnitToSettingsChange(checked === true);
                                onClearUnitSaveNotice();
                              }}
                            />
                            <Label
                              htmlFor='editor-save-unit-to-settings'
                              className='cursor-pointer text-sm font-medium'
                            >
                              Lưu đơn vị
                            </Label>
                          </div>
                        )}
                      </div>
                      <Combobox
                        value={selectedUnitId || ALL}
                        disabled={busy || registrationUnitsLoading}
                        onValueChange={(value) => {
                          if (value === ALL || !value) {
                            onSelectedUnitIdChange('');
                            onSaveUnitToSettingsChange(false);
                            onClearUnitSaveNotice();
                            return;
                          }
                          const unit = registrationUnits.find((item) => item.id === value);
                          if (!unit) return;
                          if (
                            hasEnteredUnitDataToConfirm(currentValues, unit, defaultPhone) &&
                            !window.confirm(
                              'Thay thế thông tin đơn vị đã nhập bằng thông tin của đơn vị đã chọn?',
                            )
                          ) {
                            return;
                          }
                          const nextValues = applyRegistrationUnitToEditorValues(
                            currentValues,
                            unit,
                          );
                          onSelectedUnitIdChange(unit.id);
                          onSaveUnitToSettingsChange(false);
                          onClearUnitSaveNotice();
                          onProvinceChange(nextValues.provinceName);
                          form.setFieldValue('entityName', nextValues.entityName);
                          form.setFieldValue('representativeName', nextValues.representativeName);
                          form.setFieldValue('representativeTitle', nextValues.representativeTitle);
                          form.setFieldValue('phone', nextValues.phone);
                          form.setFieldValue('contactAddress', nextValues.contactAddress);
                          form.setFieldValue('provinceName', nextValues.provinceName);
                          form.setFieldValue('localityName', nextValues.localityName);
                          form.setFieldValue('localityCode', nextValues.localityCode);
                          form.setFieldValue('localityId', nextValues.localityId);
                        }}
                      >
                        <ComboboxAnchor>
                          <ComboboxInput
                            id='editor-registration-unit-select'
                            placeholder={
                              registrationUnitsLoading
                                ? 'Đang tải danh sách đơn vị đã lưu…'
                                : 'Nhập thông tin đơn vị trực tiếp (nhập tay)'
                            }
                          />
                          <ComboboxTrigger />
                        </ComboboxAnchor>
                        <ComboboxContent>
                          <ComboboxEmpty>Không tìm thấy đơn vị đăng ký phù hợp.</ComboboxEmpty>
                          <ComboboxItem value={ALL}>
                            Nhập thông tin đơn vị trực tiếp (nhập tay)
                          </ComboboxItem>
                          {registrationUnits.map((unit) => (
                            <ComboboxItem key={unit.id} value={unit.id}>
                              {unit.entityName} · {unit.localityName}, {unit.provinceName}
                            </ComboboxItem>
                          ))}
                        </ComboboxContent>
                      </Combobox>
                    </div>

                    {Boolean(unitRetry.error) && (
                      <div className='flex items-start gap-2'>
                        <div className='min-w-0 flex-1'>
                          <AlertError
                            title='Không thể tải danh sách đơn vị đã lưu'
                            errors={[unitRetry.error]}
                          />
                        </div>
                        <Button
                          type='button'
                          variant='secondary'
                          size='icon-sm'
                          title='Thử tải lại danh sách đơn vị'
                          aria-label='Thử tải lại danh sách đơn vị'
                          disabled={registrationUnitsFetching}
                          loading={unitRetry.retrying}
                          onClick={() => void unitRetry.retry()}
                        >
                          <RefreshCw className='size-4' aria-hidden='true' />
                        </Button>
                      </div>
                    )}

                    {!registrationUnitsLoading &&
                      !registrationUnitsError &&
                      registrationUnits.length === 0 && (
                        <p className='draft-lookup-hint' role='status'>
                          Chưa có đơn vị nào trong Cấu hình chung. Bạn có thể nhập trực tiếp thông
                          tin đơn vị bên dưới hoặc thêm trước tại{' '}
                          <Link to='/my/settings' className='text-link'>
                            Cấu hình chung
                          </Link>
                          .
                        </p>
                      )}

                    {unitSaveNotice && (
                      <div className='space-y-2'>
                        <AlertError
                          title='Hồ sơ nháp đã được lưu nhưng chưa lưu được đơn vị'
                          errors={[unitSaveNotice]}
                        />
                        <p className='text-xs'>
                          <Link to='/my/settings' className='text-link'>
                            Mở Cấu hình chung để kiểm tra danh sách đơn vị →
                          </Link>
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div className='draft-lookup-grid draft-lookup-grid--locality'>
                <form.Field name='provinceName'>
                  {(provinceField: any) => (
                    <FormField
                      label='Tỉnh/thành phố'
                      htmlFor='product-draft-1'
                      required
                      error={liveFieldErrors.provinceName}
                    >
                      <ProvinceCombobox
                        id='product-draft-1'
                        value={provinceField.state.value}
                        disabled={busy}
                        allLabel='Chọn tỉnh/thành phố'
                        placeholder='Chọn tỉnh/thành phố trước'
                        preserveUnknownValue
                        onBlur={provinceField.handleBlur}
                        onValueChange={(nextProvince) => {
                          provinceField.handleChange(nextProvince);
                          onProvinceChange(nextProvince);
                          const currentLoc =
                            localityOptions.find(({ id }) => id === field.state.value) ??
                            (product?.localityId === field.state.value ? product?.locality : null);
                          if (!nextProvince || currentLoc?.provinceName !== nextProvince) {
                            field.handleChange('');
                            form.setFieldValue('localityName', '');
                            form.setFieldValue('localityCode', '');
                          }
                        }}
                      />
                    </FormField>
                  )}
                </form.Field>

                <FormField
                  label='Chọn địa bàn'
                  htmlFor='editor-locality-select'
                  required
                  error={liveFieldErrors.localityId}
                >
                  <Combobox
                    value={currentComboValue}
                    disabled={busy || !currentValues.provinceName}
                    onValueChange={(value) => {
                      if (value === ALL || !value) {
                        field.handleChange('');
                        form.setFieldValue('localityName', '');
                        form.setFieldValue('localityCode', '');
                        return;
                      }
                      if (value.startsWith('ward-name:')) {
                        const wardName = value.slice('ward-name:'.length);
                        const matchedWard = staticWardsInProvince.find(
                          (w) => w.name_with_type === wardName || w.name === wardName,
                        );
                        field.handleChange('');
                        form.setFieldValue('localityName', wardName);
                        form.setFieldValue(
                          'localityCode',
                          matchedWard ? `XP${matchedWard.code}` : '',
                        );
                        return;
                      }
                      const existingLoc =
                        localityOptions.find((l) => l.id === value) ??
                        (product?.localityId === value ? product?.locality : null);
                      field.handleChange(value);
                      form.setFieldValue('localityName', existingLoc?.name ?? '');
                      form.setFieldValue('localityCode', existingLoc?.code ?? '');
                    }}
                  >
                    <ComboboxAnchor>
                      <ComboboxInput
                        id='editor-locality-select'
                        placeholder={
                          wardsLoading
                            ? 'Đang tải danh sách xã/phường…'
                            : currentValues.provinceName
                              ? 'Chọn xã/phường trong tỉnh…'
                              : 'Chọn tỉnh/thành phố trước'
                        }
                        onBlur={field.handleBlur}
                      />
                      <ComboboxTrigger />
                    </ComboboxAnchor>
                    <ComboboxContent>
                      <ComboboxEmpty>
                        {wardsLoading
                          ? 'Đang tải danh sách xã/phường…'
                          : currentValues.provinceName
                            ? 'Không tìm thấy xã/phường phù hợp trong tỉnh đã chọn.'
                            : 'Vui lòng chọn tỉnh/thành phố trước.'}
                      </ComboboxEmpty>
                      <ComboboxItem value={ALL}>Chưa chọn địa bàn</ComboboxItem>
                      {product?.localityId &&
                        !localityOptions.some(({ id }) => id === product.localityId) && (
                          <ComboboxItem value={product.localityId}>
                            {product.locality
                              ? `${product.locality.name} · ${product.locality.provinceName}`
                              : product.localityId}
                          </ComboboxItem>
                        )}
                      {localityOptions.map((locality) => (
                        <ComboboxItem key={locality.id} value={locality.id}>
                          {`${locality.name} · ${locality.provinceName}`}
                        </ComboboxItem>
                      ))}
                      {!currentValues.localityId &&
                        currentValues.localityName &&
                        !staticWardsInProvince.some(
                          (ward) =>
                            ward.name_with_type === currentValues.localityName &&
                            !localityIdsByName.has(ward.name_with_type.trim().toLowerCase()) &&
                            !localityIdsByName.has(ward.name.trim().toLowerCase()),
                        ) && (
                          <ComboboxItem value={`ward-name:${currentValues.localityName}`}>
                            {currentValues.localityName} · {currentValues.provinceName}
                          </ComboboxItem>
                        )}
                      {staticWardsInProvince
                        .filter(
                          (ward) =>
                            !localityIdsByName.has(ward.name_with_type.trim().toLowerCase()) &&
                            !localityIdsByName.has(ward.name.trim().toLowerCase()),
                        )
                        .map((ward) => (
                          <ComboboxItem
                            key={`ward-${ward.code}`}
                            value={`ward-name:${ward.name_with_type}`}
                          >
                            {ward.name_with_type} · {currentValues.provinceName}
                          </ComboboxItem>
                        ))}
                    </ComboboxContent>
                  </Combobox>
                </FormField>

                <form.Field name='assessmentYear'>
                  {(yearField: any) => (
                    <FormField
                      label='Năm đăng ký'
                      htmlFor='product-draft-2'
                      required
                      error={liveFieldErrors.assessmentYear}
                    >
                      <Input
                        id='product-draft-2'
                        type='number'
                        min={2020}
                        max={2100}
                        step={1}
                        disabled={busy}
                        value={yearField.state.value}
                        onBlur={yearField.handleBlur}
                        onChange={(event) => yearField.handleChange(event.target.value)}
                      />
                    </FormField>
                  )}
                </form.Field>
              </div>

              {Boolean(localityError) && (
                <AlertError
                  title='Không tải được danh mục địa bàn'
                  errors={[messageOf(localityError)]}
                />
              )}
            </div>
          )}
        </form.Field>

        <div className='draft-unit-col draft-unit-col--details'>
          <div className='draft-lookup-header draft-unit-details-header'>
            <div className='draft-lookup-title'>
              <Building2 className='size-4' aria-hidden='true' />
              <span>Đơn vị sản xuất &amp; thông tin liên hệ</span>
            </div>
          </div>

          <div className='admin-step-grid draft-fields-grid draft-unit-fields-grid'>
            {UNIT_TEXT_FIELDS.map((config) => (
              <form.Field key={config.name} name={config.name}>
                {(field: any) => (
                  <FormField
                    label={config.label}
                    htmlFor={`product-draft-${config.name}`}
                    required={config.required}
                    error={config.name !== 'email' ? liveFieldErrors[config.name] : undefined}
                  >
                    <Input
                      id={`product-draft-${config.name}`}
                      type={config.type}
                      autoComplete={config.autoComplete}
                      value={field.state.value}
                      readOnly={config.disabled}
                      disabled={busy || config.disabled}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                      placeholder={config.placeholder}
                      maxLength={config.maxLength}
                    />
                  </FormField>
                )}
              </form.Field>
            ))}

            <form.Field name='contactAddress'>
              {(field: any) => (
                <FormField
                  label='Địa chỉ liên hệ'
                  htmlFor='product-draft-3'
                  required
                  error={liveFieldErrors.contactAddress}
                  className='draft-address-field'
                >
                  <Input
                    id='product-draft-3'
                    value={field.state.value}
                    disabled={busy}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                    placeholder='Số nhà, đường, xã/phường, tỉnh/thành phố…'
                    maxLength={1000}
                  />
                </FormField>
              )}
            </form.Field>
          </div>
        </div>
      </div>
    </section>
  );
}
