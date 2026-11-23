import {
  enumValues,
  isEnumValue,
  parseEnum,
  PRODUCT_STATUS,
  toWireContract,
  type AdminProductDetail,
} from '@ocop/shared';

describe('@ocop/shared contract utilities (#75)', () => {
  it('supports enumValues, isEnumValue, and parseEnum on Jest/CommonJS', () => {
    const statuses = enumValues(PRODUCT_STATUS);
    expect(statuses).toEqual([
      'DRAFT',
      'SUBMITTED',
      'RETURNED',
      'APPROVED',
      'SCORING',
      'COMPLETED',
    ]);
    expect(Object.isFrozen(statuses)).toBe(true);
    expect(enumValues(PRODUCT_STATUS)).toBe(statuses);
    expect(isEnumValue(PRODUCT_STATUS, 'APPROVED')).toBe(true);
    expect(isEnumValue(PRODUCT_STATUS, 'BOGUS')).toBe(false);
    expect(parseEnum(PRODUCT_STATUS, 'SUBMITTED')).toBe('SUBMITTED');
    expect(parseEnum(PRODUCT_STATUS, 123, PRODUCT_STATUS.DRAFT)).toBe('DRAFT');
  });

  it('normalizes Date instances and rejects Invalid Date or circular references', () => {
    const source = {
      id: 'p1',
      createdAt: new Date('2026-11-23T01:02:03.000Z'),
      nested: [{ at: new Date('2026-11-23T04:05:06.000Z'), note: null }],
    };
    const wire = toWireContract<{
      id: string;
      createdAt: string;
      nested: Array<{ at: string; note: string | null }>;
    }>(source);

    expect(wire).toEqual({
      id: 'p1',
      createdAt: '2026-11-23T01:02:03.000Z',
      nested: [{ at: '2026-11-23T04:05:06.000Z', note: null }],
    });
    expect(source.createdAt).toBeInstanceOf(Date);

    expect(() =>
      toWireContract<{ createdAt: string }>({
        createdAt: new Date(Number.NaN),
      }),
    ).toThrow(RangeError);

    const cyclic: { a: unknown[] } = { a: [] };
    cyclic.a.push(cyclic);
    expect(() => toWireContract<{ a: unknown[] }>(cyclic)).toThrow(RangeError);
  });

  it('enforces required AdminProductDetail fields including statusEvents at compile time', () => {
    const detail = toWireContract<AdminProductDetail>({
      id: 'p1',
      name: 'Trà Shan Tuyết',
      description: null,
      status: 'SUBMITTED',
      finalScore: null,
      starRating: null,
      createdAt: new Date('2026-11-23T00:00:00.000Z'),
      submittedAt: new Date('2026-11-23T01:00:00.000Z'),
      completedAt: null,
      localityId: null,
      formData: {},
      category: { id: 'cat-1', name: 'Đồ uống' },
      registrant: {
        id: 'u1',
        fullName: 'Chủ thể A',
        email: 'a@example.test',
        phone: null,
      },
      locality: null,
      attachments: [],
      registrationSnapshot: null,
      createdBy: null,
      statusEvents: [
        {
          fromStatus: 'DRAFT',
          toStatus: 'SUBMITTED',
          sequence: 1,
          actorId: 'u1',
          actor: { id: 'u1', fullName: 'Chủ thể A' },
          reason: null,
          createdAt: new Date('2026-11-23T01:00:00.000Z'),
        },
      ],
    });

    expect(detail.statusEvents[0].createdAt).toBe('2026-11-23T01:00:00.000Z');

    // Type-level check: omitting required statusEvents must fail tsc.
    const checkMissingStatusEvents = () =>
      // @ts-expect-error statusEvents is required on AdminProductDetail
      toWireContract<AdminProductDetail>({
        id: 'p1',
        name: 'Missing',
        description: null,
        status: 'DRAFT',
        finalScore: null,
        starRating: null,
        createdAt: new Date(),
        submittedAt: null,
        completedAt: null,
        localityId: null,
        formData: {},
        category: { id: 'cat-1', name: 'Đồ uống' },
        registrant: {
          id: 'u1',
          fullName: 'Chủ thể A',
          email: 'a@example.test',
          phone: null,
        },
        locality: null,
        attachments: [],
        registrationSnapshot: null,
        createdBy: null,
      });
    expect(typeof checkMissingStatusEvents).toBe('function');
  });
});
