import type { RegistrantFormData } from '@/types/registrant';
import { ALL, PRODUCT_REGISTRATION_TYPE } from '@/constants/consts';
import type { ProductEditorCategory } from '@/lib/product-editor-categories';
import type { ProductDraftFieldErrorKey } from '@/lib/save-product-draft';
import { FormField } from '@/components/form-field';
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
import { Textarea } from '@/components/ui/textarea';
import type { ProductDraftFormHandle } from './DraftRegistrationUnitSection';

export interface DraftProductInfoSectionProps {
  form: ProductDraftFormHandle;
  busy: boolean;
  categories: ProductEditorCategory[];
  liveFieldErrors: Partial<Record<ProductDraftFieldErrorKey, string>>;
}

export function DraftProductInfoSection({
  form,
  busy,
  categories,
  liveFieldErrors,
}: DraftProductInfoSectionProps) {
  return (
    <section className='draft-form-section' aria-labelledby='draft-section-product'>
      <div className='draft-step-header'>
        <div>
          <h2 id='draft-section-product'>Thông tin sản phẩm</h2>
          <p className='draft-step-subtitle'>
            Đặt tên sản phẩm, chọn nhóm ngành hàng OCOP và mô tả đặc trưng sản phẩm.
          </p>
        </div>
        <span className='draft-step-counter'>Phần 2 / 3</span>
      </div>

      <div className='admin-step-grid draft-fields-grid draft-product-fields-grid'>
        <form.Field name='name'>
          {(field: any) => (
            <FormField
              label='Tên sản phẩm'
              htmlFor='product-draft-4'
              required
              error={liveFieldErrors.name}
            >
              <Input
                id='product-draft-4'
                value={field.state.value}
                disabled={busy}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder='Nhập tên thương mại chính thức của sản phẩm…'
                maxLength={255}
              />
            </FormField>
          )}
        </form.Field>

        <form.Field name='categoryId'>
          {(field: any) => (
            <FormField
              label='Danh mục sản phẩm'
              htmlFor='product-draft-5'
              required
              error={liveFieldErrors.categoryId}
            >
              <Combobox
                value={field.state.value || ALL}
                disabled={busy}
                onValueChange={(value) => field.handleChange(value === ALL ? '' : value)}
              >
                <ComboboxAnchor>
                  <ComboboxInput
                    id='product-draft-5'
                    placeholder='Chọn danh mục sản phẩm'
                    onBlur={field.handleBlur}
                  />
                  <ComboboxTrigger />
                </ComboboxAnchor>
                <ComboboxContent>
                  <ComboboxEmpty>Không tìm thấy danh mục.</ComboboxEmpty>
                  <ComboboxItem value={ALL}>Chọn danh mục sản phẩm</ComboboxItem>
                  {categories.map((item) => (
                    <ComboboxItem key={item.id} value={item.id} disabled={item.unavailable}>
                      {item.name}
                      {item.unavailable ? ' · Đã ngừng sử dụng' : ''}
                    </ComboboxItem>
                  ))}
                </ComboboxContent>
              </Combobox>
              {categories.some((item) => item.id === field.state.value && item.unavailable) && (
                <p role='status' className='form-note'>
                  Danh mục của bản nháp đã ngừng sử dụng. Hồ sơ vẫn được lưu và chỉnh sửa; hãy chọn
                  danh mục đang hoạt động trước khi nộp.
                </p>
              )}
            </FormField>
          )}
        </form.Field>

        <form.Field name='registrationType'>
          {(field: any) => (
            <FormField
              label='Lần đăng ký đánh giá'
              htmlFor='product-draft-7'
              required
              error={liveFieldErrors.registrationType}
            >
              <Combobox
                value={field.state.value || ALL}
                disabled={busy}
                onValueChange={(value) =>
                  field.handleChange(
                    (value === ALL ? '' : value) as RegistrantFormData['registrationType'],
                  )
                }
              >
                <ComboboxAnchor>
                  <ComboboxInput
                    id='product-draft-7'
                    placeholder='Chọn lần đăng ký'
                    onBlur={field.handleBlur}
                  />
                  <ComboboxTrigger />
                </ComboboxAnchor>
                <ComboboxContent>
                  <ComboboxEmpty>Không tìm thấy.</ComboboxEmpty>
                  <ComboboxItem value={ALL}>Chọn lần đăng ký</ComboboxItem>
                  <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.FIRST}>Lần đầu</ComboboxItem>
                  <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.UPGRADE}>Nâng hạng</ComboboxItem>
                  <ComboboxItem value={PRODUCT_REGISTRATION_TYPE.REASSESSMENT}>
                    Đánh giá lại
                  </ComboboxItem>
                </ComboboxContent>
              </Combobox>
            </FormField>
          )}
        </form.Field>

        <form.Field name='sampleQuantity'>
          {(field: any) => (
            <FormField
              label='Số lượng mẫu sản phẩm gửi kèm'
              htmlFor='product-draft-sample-qty'
              required
              error={liveFieldErrors.sampleQuantity}
            >
              <Input
                id='product-draft-sample-qty'
                type='number'
                min={1}
                max={100000}
                step={1}
                disabled={busy}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder='VD: 2'
              />
            </FormField>
          )}
        </form.Field>

        <form.Field name='description'>
          {(field: any) => (
            <FormField
              label='Mô tả sản phẩm (tùy chọn)'
              htmlFor='product-draft-6'
              className='admin-step-span-2'
            >
              <Textarea
                id='product-draft-6'
                rows={4}
                maxLength={10000}
                disabled={busy}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                placeholder='Giới thiệu nguồn gốc nguyên liệu, quy trình sản xuất, câu chuyện sản phẩm và các chứng nhận chất lượng đạt được…'
              />
            </FormField>
          )}
        </form.Field>
      </div>
    </section>
  );
}
