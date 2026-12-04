import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { LocalityRecord } from '@ocop/shared';
import { PRODUCT_STATUS, PRODUCT_WORKSPACE_MODE } from '../src/constants/consts';
import {
  areProductEditorValuesEqual,
  asEditorText,
  buildProductDraftWritePayload,
  createEmptyProductEditorValues,
  getProductEditorAttachmentStats,
  getProductEditorPageTitle,
  isProductEditorDirty,
  planProductEditorHydration,
  productToEditorValues,
  resolveSelectedLocalityDisplay,
  shouldRetainEditableProductSnapshot,
  splitRemainingUploadFiles,
} from '../src/lib/product-draft-editor';
import type { RegistrantProduct } from '../src/types/registrant';

function makeProduct(overrides: Partial<RegistrantProduct> = {}): RegistrantProduct {
  return {
    id: 'prod-1',
    name: 'Mật ong hoa nhãn',
    description: 'Mật ong nguyên chất',
    status: PRODUCT_STATUS.DRAFT,
    category: { id: 'cat-1', name: 'Thực phẩm' },
    localityId: 'loc-1',
    locality: { id: 'loc-1', code: 'XP001', name: 'Xã Phương Độ', provinceName: 'Tỉnh Hà Giang' },
    attachments: [],
    formData: {
      entityName: 'HTX Ong Mật',
      representativeName: 'Nguyễn Văn A',
      representativeTitle: 'Giám đốc',
      contactAddress: 'Thôn 1',
      provinceName: 'Tỉnh Hà Giang',
      localityName: 'Xã Phương Độ',
      localityCode: 'XP001',
      phone: '0901234567',
      email: 'htx@example.com',
      registrationType: 'FIRST',
      sampleQuantity: 2,
      assessmentYear: 2026,
      declarationAccepted: true,
    },
    ...overrides,
  } as unknown as RegistrantProduct;
}

describe('product-draft-editor pure state core (#107)', () => {
  it('normalizes nullable fields and builds initial values from product + account defaults', () => {
    assert.equal(asEditorText(null), '');
    assert.equal(asEditorText(undefined), '');
    assert.equal(asEditorText(2026), '2026');

    const empty = createEmptyProductEditorValues({
      currentYear: '2026',
      categoryId: 'cat-default',
      phone: '0909',
      email: 'owner@example.com',
    });
    assert.equal(empty.categoryId, 'cat-default');
    assert.equal(empty.sampleQuantity, '1');
    assert.equal(empty.assessmentYear, '2026');
    assert.equal(empty.phone, '0909');
    assert.equal(empty.email, 'owner@example.com');

    const hydrated = productToEditorValues(
      makeProduct({
        formData: {
          entityName: 'HTX A',
          registrationType: 'INVALID_TYPE' as never,
          sampleQuantity: undefined,
          assessmentYear: undefined,
          phone: '',
          email: '',
        },
      }),
      { phone: '0911111111', email: 'fallback@example.com' },
      '2026',
    );
    assert.equal(hydrated.provinceName, 'Tỉnh Hà Giang');
    assert.equal(hydrated.localityName, 'Xã Phương Độ');
    assert.equal(hydrated.localityCode, 'XP001');
    assert.equal(hydrated.phone, '0911111111');
    assert.equal(hydrated.email, 'fallback@example.com');
    assert.equal(hydrated.registrationType, '');
    assert.equal(hydrated.sampleQuantity, '');
    assert.equal(hydrated.assessmentYear, '2026');
    assert.equal(hydrated.declarationAccepted, false);
  });

  it('detects dirty changes accurately across owner and admin modes', () => {
    const baseline = createEmptyProductEditorValues({ currentYear: '2026', categoryId: 'cat-1' });
    const snapshot = { values: baseline, registrantId: '', reason: '' };

    assert.equal(areProductEditorValuesEqual(baseline, { ...baseline }), true);
    assert.equal(
      areProductEditorValuesEqual(baseline, { ...baseline, name: 'Đã sửa' }),
      false,
    );

    assert.equal(
      isProductEditorDirty({
        loaded: false,
        mode: PRODUCT_WORKSPACE_MODE.OWNER,
        currentValues: { ...baseline, name: 'Chưa load' },
        baseline: snapshot,
        filesCount: 1,
        videoFilesCount: 0,
        registrantId: '',
        reason: '',
      }),
      false,
    );

    assert.equal(
      isProductEditorDirty({
        loaded: true,
        mode: PRODUCT_WORKSPACE_MODE.OWNER,
        currentValues: { ...baseline },
        baseline: snapshot,
        filesCount: 0,
        videoFilesCount: 0,
        registrantId: 'ignored-in-owner',
        reason: 'ignored-in-owner',
      }),
      false,
    );

    assert.equal(
      isProductEditorDirty({
        loaded: true,
        mode: PRODUCT_WORKSPACE_MODE.OWNER,
        currentValues: { ...baseline },
        baseline: snapshot,
        filesCount: 0,
        videoFilesCount: 1,
        registrantId: '',
        reason: '',
      }),
      true,
    );

    assert.equal(
      isProductEditorDirty({
        loaded: true,
        mode: PRODUCT_WORKSPACE_MODE.ADMIN,
        currentValues: { ...baseline },
        baseline: snapshot,
        filesCount: 0,
        videoFilesCount: 0,
        registrantId: '',
        reason: 'Sửa hộ người đăng ký',
      }),
      true,
    );
  });

  it('protects in-progress user edits during background refetch and in-flight submit', () => {
    const current = createEmptyProductEditorValues({ currentYear: '2026' });
    const edited = { ...current, name: 'Tên đang nhập dở' };

    // Submitting or navigating after save must never overwrite form state
    assert.deepEqual(
      planProductEditorHydration({
        productId: 'prod-1',
        queryProduct: makeProduct(),
        initializedKey: null,
        currentValues: edited,
        isTouched: true,
        firstCategoryId: 'cat-1',
        defaultPhone: '0901',
        defaultEmail: 'a@b.vn',
        submitting: true,
        savedNavigation: false,
        currentYear: '2026',
      }),
      { kind: 'noop' },
    );

    // Initial hydration resets once for edit key
    const firstEdit = planProductEditorHydration({
      productId: 'prod-1',
      queryProduct: makeProduct(),
      initializedKey: null,
      currentValues: current,
      isTouched: false,
      firstCategoryId: 'cat-1',
      defaultPhone: '',
      defaultEmail: '',
      submitting: false,
      savedNavigation: false,
      currentYear: '2026',
    });
    assert.equal(firstEdit.kind, 'reset');
    if (firstEdit.kind === 'reset') {
      assert.equal(firstEdit.sourceKey, 'edit:prod-1:prod-1');
      assert.equal(firstEdit.selectedProvince, 'Tỉnh Hà Giang');
      assert.equal(firstEdit.values.name, 'Mật ong hoa nhãn');
    }

    // Background refetch with same sourceKey must be a noop so user input stays intact
    assert.deepEqual(
      planProductEditorHydration({
        productId: 'prod-1',
        queryProduct: makeProduct({ name: 'Server refetched title' }),
        initializedKey: 'edit:prod-1:prod-1',
        currentValues: edited,
        isTouched: true,
        firstCategoryId: 'cat-1',
        defaultPhone: '',
        defaultEmail: '',
        submitting: false,
        savedNavigation: false,
        currentYear: '2026',
      }),
      { kind: 'noop' },
    );

    // New draft already initialized: fills missing defaults without clobbering baseline when touched
    const patchPlan = planProductEditorHydration({
      productId: undefined,
      queryProduct: null,
      initializedKey: 'new',
      currentValues: edited,
      isTouched: true,
      firstCategoryId: 'cat-1',
      defaultPhone: '0901',
      defaultEmail: 'owner@ocop.vn',
      submitting: false,
      savedNavigation: false,
      currentYear: '2026',
    });
    assert.deepEqual(patchPlan, {
      kind: 'patch-defaults',
      patch: { categoryId: 'cat-1', phone: '0901', email: 'owner@ocop.vn' },
      updateBaseline: false,
    });
  });

  it('builds write payload, splits upload files, computes attachment slots and titles', () => {
    const values = {
      ...createEmptyProductEditorValues({ currentYear: '2026' }),
      name: 'Chè Shan Tuyết',
      description: 'Đặc sản',
      categoryId: 'cat-1',
      localityId: '',
      localityName: '  Xã Hồng Thái  ',
      localityCode: ' XP001 ',
      entityName: 'HTX Chè',
      representativeName: 'Trần B',
      representativeTitle: 'Giám đốc',
      contactAddress: 'Hà Giang',
      provinceName: 'Tỉnh Hà Giang',
      phone: '0912345678',
      email: 'che@example.com',
      registrationType: 'FIRST' as const,
      sampleQuantity: ' 3 ',
      assessmentYear: ' 2026 ',
      declarationAccepted: true,
    };

    const payload = buildProductDraftWritePayload(values);
    assert.equal(payload.name, 'Chè Shan Tuyết');
    assert.equal(payload.localityId, null);
    assert.equal(payload.formData.localityName, 'Xã Hồng Thái');
    assert.equal(payload.formData.localityCode, 'XP001');
    assert.equal(payload.formData.sampleQuantity, 3);
    assert.equal(payload.formData.assessmentYear, 2026);
    assert.equal('categoryId' in payload.formData, false);

    const img = new File([new Uint8Array([1])], 'photo.jpg', { type: 'image/jpeg' });
    const vid = new File([new Uint8Array([1])], 'intro.mp4', { type: 'video/mp4' });
    const split = splitRemainingUploadFiles([img, vid]);
    assert.deepEqual(
      split.files.map((f) => f.name),
      ['photo.jpg'],
    );
    assert.deepEqual(
      split.videoFiles.map((f) => f.name),
      ['intro.mp4'],
    );

    const stats = getProductEditorAttachmentStats(
      [{ fileName: 'a.jpg' }, { fileName: 'b.pdf' }, { fileName: 'clip.mp4' }],
      1,
      0,
    );
    assert.deepEqual(stats, {
      savedFileCount: 2,
      savedVideoCount: 1,
      remainingFileSlots: 3,
      remainingVideoSlots: 0,
      totalRegularFilesCount: 3,
      totalVideoFilesCount: 1,
    });

    const locOptions = [
      { id: 'loc-2', code: 'XP002', name: 'Phường Ba Đình', provinceName: 'Thành phố Hà Nội' },
    ] as LocalityRecord[];
    assert.equal(
      resolveSelectedLocalityDisplay(
        { localityId: 'loc-2', localityName: '', provinceName: '' },
        locOptions,
      ),
      'Phường Ba Đình · Thành phố Hà Nội',
    );
    assert.equal(
      resolveSelectedLocalityDisplay(
        { localityId: '', localityName: 'Xã Hồng Thái', provinceName: 'Tỉnh Tuyên Quang' },
        [],
      ),
      'Xã Hồng Thái · Tỉnh Tuyên Quang',
    );

    assert.equal(shouldRetainEditableProductSnapshot({ status: PRODUCT_STATUS.DRAFT }), true);
    assert.equal(shouldRetainEditableProductSnapshot({ status: PRODUCT_STATUS.RETURNED }), true);
    assert.equal(shouldRetainEditableProductSnapshot({ status: PRODUCT_STATUS.SUBMITTED }), false);

    assert.equal(
      getProductEditorPageTitle({
        mode: PRODUCT_WORKSPACE_MODE.OWNER,
        currentName: '',
      }),
      'Tạo phiếu đăng ký sản phẩm',
    );
    assert.equal(
      getProductEditorPageTitle({
        mode: PRODUCT_WORKSPACE_MODE.ADMIN,
        productId: 'prod-1',
        currentName: '  ',
        product: { name: 'Hồ sơ cũ', status: PRODUCT_STATUS.DRAFT },
      }),
      'Hồ sơ cũ',
    );
  });
});
