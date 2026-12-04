import type { LocalityRecord } from '@ocop/shared';
import {
  PRODUCT_REGISTRATION_TYPE,
  PRODUCT_STATUS,
  PRODUCT_WORKSPACE_MODE,
} from '../constants/consts';
import type { ProductWriteInput, RegistrantFormData, RegistrantProduct } from '../types/registrant';
import { isVideoFileName, MAX_PRODUCT_FILES, MAX_PRODUCT_VIDEOS } from './attachments';

export interface ProductEditorFormValues extends RegistrantFormData {
  name: string;
  description: string;
  categoryId: string;
  localityId: string;
  localityName: string;
  localityCode: string;
}

export interface ProductEditorBaselineSnapshot {
  values: ProductEditorFormValues;
  registrantId: string;
  reason: string;
}

export interface ProductEditorAccountDefaults {
  phone?: string | null;
  email?: string | null;
}

export type ProductEditorMode =
  typeof PRODUCT_WORKSPACE_MODE.OWNER | typeof PRODUCT_WORKSPACE_MODE.ADMIN;

export type ProductEditorSubmitIntent = 'draft' | 'submit';

const VALID_REGISTRATION_TYPES = new Set<RegistrantFormData['registrationType']>([
  PRODUCT_REGISTRATION_TYPE.FIRST,
  PRODUCT_REGISTRATION_TYPE.UPGRADE,
  PRODUCT_REGISTRATION_TYPE.REASSESSMENT,
]);

export function asEditorText(value: unknown): string {
  return value == null ? '' : String(value);
}

export function createEmptyProductEditorValues(
  options: {
    currentYear?: string;
    categoryId?: string;
    phone?: string;
    email?: string;
  } = {},
): ProductEditorFormValues {
  const year = options.currentYear ?? String(new Date().getFullYear());
  return {
    name: '',
    description: '',
    categoryId: options.categoryId ?? '',
    localityId: '',
    localityName: '',
    localityCode: '',
    entityName: '',
    representativeName: '',
    representativeTitle: '',
    contactAddress: '',
    provinceName: '',
    phone: options.phone ?? '',
    email: options.email ?? '',
    registrationType: '',
    sampleQuantity: '1',
    assessmentYear: year,
    declarationAccepted: false,
  };
}

export function productToEditorValues(
  product: RegistrantProduct,
  accountDefaults?: ProductEditorAccountDefaults,
  currentYear = String(new Date().getFullYear()),
): ProductEditorFormValues {
  const saved = product.formData ?? {};
  const rawType = asEditorText(saved.registrationType) as RegistrantFormData['registrationType'];
  const savedPhone = asEditorText(saved.phone);
  const savedEmail = asEditorText(saved.email);
  const savedProvince = asEditorText(saved.provinceName) || (product.locality?.provinceName ?? '');
  const savedLocalityName = asEditorText(saved.localityName) || (product.locality?.name ?? '');
  const savedLocalityCode = asEditorText(saved.localityCode) || (product.locality?.code ?? '');
  return {
    name: product.name,
    description: product.description ?? '',
    categoryId: product.category.id,
    localityId: product.localityId ?? '',
    localityName: savedLocalityName,
    localityCode: savedLocalityCode,
    entityName: asEditorText(saved.entityName),
    representativeName: asEditorText(saved.representativeName),
    representativeTitle: asEditorText(saved.representativeTitle),
    contactAddress: asEditorText(saved.contactAddress),
    provinceName: savedProvince,
    phone: savedPhone || (accountDefaults?.phone ?? ''),
    email: savedEmail || (accountDefaults?.email ?? ''),
    registrationType: VALID_REGISTRATION_TYPES.has(rawType) ? rawType : '',
    sampleQuantity: saved.sampleQuantity == null ? '' : asEditorText(saved.sampleQuantity),
    assessmentYear: saved.assessmentYear == null ? currentYear : asEditorText(saved.assessmentYear),
    declarationAccepted: saved.declarationAccepted === true,
  };
}

export function areProductEditorValuesEqual(
  a: ProductEditorFormValues,
  b: ProductEditorFormValues,
): boolean {
  return (
    a.name === b.name &&
    a.description === b.description &&
    a.categoryId === b.categoryId &&
    a.localityId === b.localityId &&
    a.localityName === b.localityName &&
    a.localityCode === b.localityCode &&
    a.entityName === b.entityName &&
    a.representativeName === b.representativeName &&
    a.representativeTitle === b.representativeTitle &&
    a.contactAddress === b.contactAddress &&
    a.provinceName === b.provinceName &&
    a.phone === b.phone &&
    a.email === b.email &&
    a.registrationType === b.registrationType &&
    a.sampleQuantity === b.sampleQuantity &&
    a.assessmentYear === b.assessmentYear &&
    a.declarationAccepted === b.declarationAccepted
  );
}

export function isProductEditorDirty(input: {
  loaded: boolean;
  mode: ProductEditorMode;
  currentValues: ProductEditorFormValues;
  baseline: ProductEditorBaselineSnapshot;
  filesCount: number;
  videoFilesCount: number;
  registrantId: string;
  reason: string;
}): boolean {
  if (!input.loaded) return false;
  if (!areProductEditorValuesEqual(input.currentValues, input.baseline.values)) return true;
  if (input.filesCount > 0 || input.videoFilesCount > 0) return true;
  if (
    input.mode === PRODUCT_WORKSPACE_MODE.ADMIN &&
    (input.registrantId !== input.baseline.registrantId || input.reason !== input.baseline.reason)
  ) {
    return true;
  }
  return false;
}

export type ProductEditorHydrationPlan =
  | { kind: 'noop' }
  | {
      kind: 'patch-defaults';
      patch: Partial<ProductEditorFormValues>;
      updateBaseline: boolean;
    }
  | {
      kind: 'reset';
      sourceKey: string;
      values: ProductEditorFormValues;
      selectedProvince: string;
    };

export function planProductEditorHydration(input: {
  productId?: string;
  queryProduct: RegistrantProduct | null;
  initializedKey: string | null;
  currentValues: ProductEditorFormValues;
  isTouched: boolean;
  firstCategoryId: string;
  defaultPhone: string;
  defaultEmail: string;
  submitting: boolean;
  savedNavigation: boolean;
  currentYear?: string;
}): ProductEditorHydrationPlan {
  if (input.submitting || input.savedNavigation) {
    return { kind: 'noop' };
  }

  const sourceKey = input.productId
    ? `edit:${input.productId}:${input.queryProduct?.id ?? ''}`
    : 'new';

  if (input.initializedKey === sourceKey) {
    if (input.productId) {
      return { kind: 'noop' };
    }
    const patch: Partial<ProductEditorFormValues> = {};
    if (!input.currentValues.categoryId && input.firstCategoryId) {
      patch.categoryId = input.firstCategoryId;
    }
    if (!input.currentValues.phone && input.defaultPhone) {
      patch.phone = input.defaultPhone;
    }
    if (!input.currentValues.email && input.defaultEmail) {
      patch.email = input.defaultEmail;
    }
    if (Object.keys(patch).length === 0) {
      return { kind: 'noop' };
    }
    return {
      kind: 'patch-defaults',
      patch,
      updateBaseline: !input.isTouched,
    };
  }

  if (input.queryProduct) {
    const values = productToEditorValues(
      input.queryProduct,
      { phone: input.defaultPhone, email: input.defaultEmail },
      input.currentYear,
    );
    return {
      kind: 'reset',
      sourceKey,
      values,
      selectedProvince: values.provinceName,
    };
  }

  if (!input.productId) {
    const values = createEmptyProductEditorValues({
      currentYear: input.currentYear,
      categoryId: input.firstCategoryId,
      phone: input.defaultPhone,
      email: input.defaultEmail,
    });
    return {
      kind: 'reset',
      sourceKey,
      values,
      selectedProvince: '',
    };
  }

  return { kind: 'noop' };
}

export function buildProductDraftWritePayload(values: ProductEditorFormValues): ProductWriteInput {
  const sampleQuantity = Number(values.sampleQuantity.trim());
  const assessmentYear = Number(values.assessmentYear.trim());
  const {
    name: _omitName,
    description: _omitDescription,
    categoryId: _omitCategoryId,
    localityId: _omitLocalityId,
    ...registrationFields
  } = values;

  return {
    name: values.name,
    description: values.description,
    categoryId: values.categoryId,
    localityId: values.localityId || null,
    formData: {
      ...registrationFields,
      localityName: values.localityName?.trim() || undefined,
      localityCode: values.localityCode?.trim() || undefined,
      registrationType: values.registrationType || undefined,
      sampleQuantity,
      assessmentYear,
    },
  };
}

export function splitRemainingUploadFiles(remainingFiles: readonly File[]): {
  files: File[];
  videoFiles: File[];
} {
  return {
    files: remainingFiles.filter((file) => !isVideoFileName(file.name)),
    videoFiles: remainingFiles.filter((file) => isVideoFileName(file.name)),
  };
}

export function getProductEditorAttachmentStats(
  savedAttachments: ReadonlyArray<{ fileName: string }>,
  pendingFilesCount: number,
  pendingVideoFilesCount: number,
) {
  const savedVideoCount = savedAttachments.filter((att) => isVideoFileName(att.fileName)).length;
  const savedFileCount = savedAttachments.length - savedVideoCount;
  return {
    savedFileCount,
    savedVideoCount,
    remainingFileSlots: Math.max(0, MAX_PRODUCT_FILES - savedFileCount),
    remainingVideoSlots: Math.max(0, MAX_PRODUCT_VIDEOS - savedVideoCount),
    totalRegularFilesCount: savedFileCount + pendingFilesCount,
    totalVideoFilesCount: savedVideoCount + pendingVideoFilesCount,
  };
}

export function resolveSelectedLocalityDisplay(
  values: Pick<ProductEditorFormValues, 'localityId' | 'localityName' | 'provinceName'>,
  localityOptions: readonly LocalityRecord[],
  productLocality?: { id?: string; name: string; provinceName: string } | null,
  productLocalityId?: string | null,
): string | null {
  const selectedLocalityObj =
    localityOptions.find(({ id }) => id === values.localityId) ??
    (productLocalityId && productLocalityId === values.localityId ? productLocality : null);
  if (selectedLocalityObj) {
    return `${selectedLocalityObj.name} · ${selectedLocalityObj.provinceName}`;
  }
  if (values.localityName && values.provinceName) {
    return `${values.localityName} · ${values.provinceName}`;
  }
  return null;
}

export function shouldRetainEditableProductSnapshot(product: { status: string }): boolean {
  return product.status === PRODUCT_STATUS.DRAFT || product.status === PRODUCT_STATUS.RETURNED;
}

export function getProductEditorPageTitle(input: {
  mode: ProductEditorMode;
  productId?: string;
  currentName: string;
  product?: Pick<RegistrantProduct, 'name' | 'status'> | null;
}): string {
  const fallbackTitle =
    input.mode === PRODUCT_WORKSPACE_MODE.ADMIN
      ? input.productId
        ? 'Sửa phiếu đăng ký'
        : 'Nhập phiếu đăng ký'
      : input.productId
        ? input.product?.status === PRODUCT_STATUS.RETURNED
          ? 'Chỉnh sửa hồ sơ bị trả lại'
          : 'Sửa hồ sơ nháp'
        : 'Tạo phiếu đăng ký sản phẩm';
  return input.productId
    ? input.currentName.trim() || input.product?.name || fallbackTitle
    : fallbackTitle;
}
