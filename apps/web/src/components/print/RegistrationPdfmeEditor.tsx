import { useRef, useState, type ReactNode } from 'react';
import { ATTACHMENT_TYPE, type RegistrationPrintData } from '@ocop/shared';
import type { Font, Schema, Template } from '@pdfme/common';
import { useNavigate } from '@tanstack/react-router';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import {
  PRODUCT_WORKSPACE_MODE,
  REGISTRATION_PRINT_FORM,
  type RegistrationPrintForm,
} from '../../constants/consts';
import type { AdminProductSearch, RegistrationPrintSearch } from '../../lib/admin-search';
import { formatProductCodeFilename } from '../../lib/criteria-pdfme';
import { buildMau02Template } from '../../lib/mau-02-pdfme';
import { buildMau03Template } from '../../lib/mau-03-pdfme';
import {
  isAttachmentSessionCurrent,
  loadAttachmentWithCache,
} from '../../lib/private-attachment-cache';
import {
  applyRegistrationManagementLevel,
  buildRegistrationTemplate,
  mergeRegistrationAppendices,
  validateRegistrationLayout,
  type RegistrationManagementLevel,
} from '../../lib/registration-pdfme';
import { A4PdfmeEditor, type A4LayoutTransformHelpers } from './A4PdfmeEditor';

const FORM_SWITCH_OPTIONS: ReadonlyArray<{
  value: RegistrationPrintForm;
  label: string;
}> = [
  { value: REGISTRATION_PRINT_FORM.MAU_01, label: 'Mẫu số 01' },
  { value: REGISTRATION_PRINT_FORM.MAU_02, label: 'Mẫu số 02' },
  { value: REGISTRATION_PRINT_FORM.MAU_03, label: 'Mẫu số 03' },
];

function registrationPdfFilename(data: RegistrationPrintData, fallback: string): string {
  const dateSource = data.product.submittedAt ?? data.product.createdAt;
  const parsedYear = dateSource ? new Date(dateSource).getFullYear() : Number.NaN;
  return formatProductCodeFilename(
    {
      provinceName: data.locality?.provinceName ?? null,
      localityCode: data.locality?.code ?? null,
      codeNumber: data.product.codeNumber,
      code: data.product.code,
      assessmentYear: Number.isInteger(parsedYear) ? parsedYear : null,
    },
    fallback,
  );
}

export function RegistrationFormSwitcher({
  productId,
  currentForm,
  baseSearch,
}: {
  productId: string;
  currentForm: RegistrationPrintForm | 'criteria';
  baseSearch?: AdminProductSearch;
}) {
  const navigate = useNavigate();

  function handleChange(nextValue: string) {
    if (nextValue === currentForm) return;
    if (nextValue === 'criteria') {
      void navigate({
        to: '/print/products/$id/criteria',
        params: { id: productId },
        search: baseSearch,
      });
      return;
    }
    const form = nextValue as RegistrationPrintForm;
    const search: RegistrationPrintSearch =
      form === REGISTRATION_PRINT_FORM.MAU_01
        ? (baseSearch ?? {})
        : { ...(baseSearch ?? {}), form };
    void navigate({
      to: '/print/products/$id/registration',
      params: { id: productId },
      search,
    });
  }

  return (
    <div className='print-form-switcher registration-pdfme-level-field'>
      <Label htmlFor='registration-pdfme-form-select'>Mẫu biểu in</Label>
      <select
        id='registration-pdfme-form-select'
        aria-label='Chuyển mẫu in'
        value={currentForm}
        onChange={(event) => handleChange(event.target.value)}
      >
        {FORM_SWITCH_OPTIONS.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
        <option value='criteria'>Phiếu tiêu chí trắng</option>
      </select>
    </div>
  );
}

async function imageData(blob: Blob): Promise<string> {
  // Normalize images in the browser so unsupported originals never disappear silently from the PDF.
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Không chuẩn bị được ảnh phụ lục.');
    context.drawImage(bitmap, 0, 0);
    return canvas.toDataURL('image/png');
  } finally {
    bitmap.close();
  }
}

export function RegistrationPrintSheet({
  data,
  attachmentMode,
  backTo,
  backSearch,
  toolbarChildren,
}: {
  data: RegistrationPrintData;
  attachmentMode: typeof PRODUCT_WORKSPACE_MODE.ADMIN | typeof PRODUCT_WORKSPACE_MODE.OWNER;
  backTo?: string;
  backSearch?: AdminProductSearch;
  toolbarChildren?: ReactNode;
}) {
  const [includeAttachments, setIncludeAttachments] = useState(false);
  const [includeInternalCode, setIncludeInternalCode] = useState(false);
  const [managementLevel, setManagementLevel] = useState<RegistrationManagementLevel>('COMMUNE');
  const [imageIds, setImageIds] = useState<string[]>([]);
  const appendixConfigRef = useRef({
    includeAttachments,
    includeInternalCode,
    managementLevel,
    imageIds,
  });
  appendixConfigRef.current = {
    includeAttachments,
    includeInternalCode,
    managementLevel,
    imageIds,
  };

  async function buildTemplate(font: Font, ownerGeneration: number): Promise<Template | null> {
    const config = appendixConfigRef.current;
    const images = [];
    if (config.includeAttachments) {
      for (const id of config.imageIds) {
        const entry = await loadAttachmentWithCache(attachmentMode, data.product.id, id);
        if (!isAttachmentSessionCurrent(ownerGeneration)) return null;
        const image = await imageData(entry.blob);
        if (!isAttachmentSessionCurrent(ownerGeneration)) return null;
        images.push({ id, data: image });
      }
    }
    return buildRegistrationTemplate(data, font, {
      includeAttachments: config.includeAttachments,
      includeInternalCode: config.includeInternalCode,
      managementLevel: config.managementLevel,
      images,
    });
  }

  function changeManagementLevel(
    nextLevel: RegistrationManagementLevel,
    helpers: A4LayoutTransformHelpers | null,
  ) {
    setManagementLevel(nextLevel);
    appendixConfigRef.current.managementLevel = nextLevel;
    if (!helpers) return;
    const nextBaseline = applyRegistrationManagementLevel(helpers.baseline, nextLevel);
    const nextCurrent = validateRegistrationLayout(
      applyRegistrationManagementLevel(helpers.current, nextLevel),
      nextBaseline,
    );
    helpers.applySyncedTemplates(nextCurrent, nextBaseline);
  }

  const imageAttachments = data.attachments.filter((item) => item.type === ATTACHMENT_TYPE.IMAGE);
  const rebuildKey = `${includeAttachments ? 1 : 0}:${includeInternalCode ? 1 : 0}:${imageIds.join(',')}`;

  return (
    <A4PdfmeEditor
      templateKey={`${data.product.id}:${attachmentMode}:mau-01`}
      buildTemplate={buildTemplate}
      rebuildKey={rebuildKey}
      mergeOnRebuild={mergeRegistrationAppendices}
      validateLayout={validateRegistrationLayout}
      onUpdateField={(next, field, key, value) => {
        if ((key !== 'x' && key !== 'y') || !field.name.startsWith('registration_')) return false;
        const delta = Number(value) - field.position[key];
        for (const pageSchemas of next.schemas) {
          for (const item of pageSchemas) {
            if (item.name.startsWith('registration_')) {
              item.position[key] = Math.round((item.position[key] + delta) * 100) / 100;
            }
          }
        }
        return true;
      }}
      onMoveFieldToPage={(next, selected, fromPage, toPage) => {
        if (!selected.startsWith('registration_')) return false;
        const groupItems = next.schemas[fromPage].filter((entry) =>
          entry.name.startsWith('registration_'),
        );
        const minY = Math.min(...groupItems.map((entry) => entry.position.y));
        const deltaY = 20 - minY;
        next.schemas[fromPage] = next.schemas[fromPage].filter(
          (entry) => !entry.name.startsWith('registration_'),
        );
        for (const entry of groupItems) {
          entry.position.y = Math.round((entry.position.y + deltaY) * 100) / 100;
          next.schemas[toPage].push(entry);
        }
        return true;
      }}
      describeField={(field: Schema) =>
        field.name === 'registration_selected_mark'
          ? {
              optionLabel: 'Dấu chọn loại đăng ký',
              lockedText: 'Dấu chọn loại đăng ký (vector SVG)',
            }
          : {}
      }
      backTo={backTo ?? `/my/products/${encodeURIComponent(data.product.id)}`}
      backSearch={backSearch}
      backLabel='Quay lại hồ sơ'
      title='Xem trước Phiếu đăng ký Mẫu số 01 (A4)'
      canvasAriaLabel='Bố cục A4 Phiếu đăng ký Mẫu số 01'
      exportFilename={registrationPdfFilename(data, 'phieu-dang-ky-mau-01-a4.pdf')}
      toolbarChildren={toolbarChildren}
      warningBanner={
        !data.isDraft && !data.hasSubmissionSnapshot
          ? 'Hồ sơ nộp trước khi hệ thống lưu ảnh chụp dữ liệu đăng ký; biểu mẫu dùng dữ liệu hiện có trên hồ sơ.'
          : undefined
      }
      renderExtraOptions={({ busy, getHelpers }) => (
        <>
          <div className='registration-pdfme-level-field'>
            <Label htmlFor='registration-pdfme-management-level'>Cơ quan tiếp nhận (Trang 2)</Label>
            <select
              id='registration-pdfme-management-level'
              value={managementLevel}
              disabled={busy}
              onChange={(event) =>
                changeManagementLevel(
                  event.target.value as RegistrationManagementLevel,
                  getHelpers(),
                )
              }
            >
              <option value='COMMUNE'>Cấp xã (UBND cấp xã)</option>
              <option value='PROVINCE'>Cấp tỉnh (Cơ quan quản lý OCOP cấp tỉnh)</option>
            </select>
          </div>
          <div className='registration-pdfme-appendices'>
            <label>
              <Checkbox
                checked={includeAttachments}
                disabled={busy}
                onCheckedChange={(value) => setIncludeAttachments(value === true)}
              />
              <span>Kèm phụ lục ảnh và danh sách tệp</span>
            </label>
            {includeAttachments && imageAttachments.length > 0 && (
              <div className='registration-pdfme-image-options' aria-label='Chọn ảnh trong phụ lục'>
                {imageAttachments.map((image) => (
                  <label key={image.id}>
                    <Checkbox
                      checked={imageIds.includes(image.id)}
                      disabled={busy}
                      onCheckedChange={(checked) =>
                        setImageIds((ids) =>
                          checked === true
                            ? ids.includes(image.id)
                              ? ids
                              : [...ids, image.id]
                            : ids.filter((id) => id !== image.id),
                        )
                      }
                    />
                    <span>{image.fileName}</span>
                  </label>
                ))}
              </div>
            )}
            {(data.product.code || data.product.codeNumber != null) && (
              <label>
                <Checkbox
                  checked={includeInternalCode}
                  disabled={busy}
                  onCheckedChange={(value) => setIncludeInternalCode(value === true)}
                />
                <span>Kèm trang thông tin mã hồ sơ nội bộ</span>
              </label>
            )}
          </div>
        </>
      )}
    />
  );
}

export function Mau02PrintSheet({
  data,
  backTo,
  backSearch,
  toolbarChildren,
}: {
  data: RegistrationPrintData;
  backTo?: string;
  backSearch?: AdminProductSearch;
  toolbarChildren?: ReactNode;
}) {
  return (
    <A4PdfmeEditor
      templateKey={`${data.product.id}:mau-02`}
      buildTemplate={(font) => buildMau02Template(data, font)}
      backTo={backTo ?? `/my/products/${encodeURIComponent(data.product.id)}`}
      backSearch={backSearch}
      backLabel='Quay lại hồ sơ'
      title='Xem trước Báo cáo tự đánh giá Mẫu số 02 (A4)'
      canvasAriaLabel='Bố cục A4 Báo cáo tự đánh giá Mẫu số 02'
      exportFilename={registrationPdfFilename(data, 'bao-cao-tu-danh-gia-mau-02-a4.pdf')}
      toolbarChildren={toolbarChildren}
      warningBanner={
        !data.isDraft && !data.hasSubmissionSnapshot
          ? 'Hồ sơ nộp trước khi hệ thống lưu ảnh chụp dữ liệu đăng ký; biểu mẫu dùng dữ liệu hiện có trên hồ sơ.'
          : undefined
      }
    />
  );
}

export function Mau03PrintSheet({
  data,
  backTo,
  backSearch,
  toolbarChildren,
}: {
  data: RegistrationPrintData;
  backTo?: string;
  backSearch?: AdminProductSearch;
  toolbarChildren?: ReactNode;
}) {
  return (
    <A4PdfmeEditor
      templateKey={`${data.product.id}:mau-03`}
      buildTemplate={(font) => buildMau03Template(data, font)}
      backTo={backTo ?? `/my/products/${encodeURIComponent(data.product.id)}`}
      backSearch={backSearch}
      backLabel='Quay lại hồ sơ'
      title='Xem trước Báo cáo đánh giá Mẫu số 03 (A4)'
      canvasAriaLabel='Bố cục A4 Báo cáo đánh giá cấp xã Mẫu số 03'
      exportFilename={registrationPdfFilename(data, 'bao-cao-danh-gia-cap-xa-mau-03-a4.pdf')}
      toolbarChildren={toolbarChildren}
      warningBanner={
        !data.isDraft && !data.hasSubmissionSnapshot
          ? 'Hồ sơ nộp trước khi hệ thống lưu ảnh chụp dữ liệu đăng ký; biểu mẫu dùng dữ liệu hiện có trên hồ sơ.'
          : undefined
      }
    />
  );
}
