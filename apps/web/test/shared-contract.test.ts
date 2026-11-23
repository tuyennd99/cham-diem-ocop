import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  enumValues,
  isEnumValue,
  parseEnum,
  PRODUCT_STATUS,
  SORT_DIRECTION,
  toWireContract,
} from '@ocop/shared';

describe('@ocop/shared enum utilities and toWireContract (#75)', () => {
  it('enumValues preserves key declaration order, freezes output, and caches by reference', () => {
    const customMap = {
      FIRST: 'first',
      SECOND: 'second',
      THIRD: 'third',
    } as const;

    const values = enumValues(customMap);
    assert.deepEqual(values, ['first', 'second', 'third']);
    assert.equal(Object.isFrozen(values), true);
    assert.equal(enumValues(customMap), values);
    assert.equal(enumValues(PRODUCT_STATUS), enumValues(PRODUCT_STATUS));
  });

  it('isEnumValue and parseEnum handle valid, invalid, fallback, and edge inputs without throwing', () => {
    assert.equal(isEnumValue(SORT_DIRECTION, 'asc'), true);
    assert.equal(isEnumValue(SORT_DIRECTION, 'desc'), true);
    assert.equal(isEnumValue(SORT_DIRECTION, 'ASC'), false);
    assert.equal(isEnumValue(SORT_DIRECTION, null), false);
    assert.equal(isEnumValue(SORT_DIRECTION, undefined), false);
    assert.equal(isEnumValue(SORT_DIRECTION, 42), false);
    assert.equal(isEnumValue(SORT_DIRECTION, {}), false);
    assert.equal(isEnumValue(SORT_DIRECTION, 'toString'), false);

    assert.equal(parseEnum(SORT_DIRECTION, 'asc'), 'asc');
    assert.equal(parseEnum(SORT_DIRECTION, 'unknown'), undefined);
    assert.equal(parseEnum(SORT_DIRECTION, null, SORT_DIRECTION.DESC), 'desc');
    assert.equal(parseEnum(SORT_DIRECTION, { bad: true }, SORT_DIRECTION.ASC), 'asc');
  });

  it('toWireContract normalizes nested Dates, preserves primitives/nulls, avoids mutating input, and rejects invalid Dates or cycles', () => {
    interface SampleContract {
      id: string;
      createdAt: string;
      deletedAt: string | null;
      flag: boolean;
      count: number;
      nested: {
        updatedAt: string;
        tags: string[];
      };
      events: Array<{
        at: string;
        actor: { id: string; fullName: string } | null;
      }>;
    }

    const createdAt = new Date('2026-11-23T08:30:00.123Z');
    const updatedAt = new Date('2026-11-23T09:00:00.000Z');
    const eventAt = new Date('2026-11-23T10:15:00.000Z');
    const sharedActor = { id: 'actor-1', fullName: 'Cán bộ duyệt' };

    const source = {
      id: 'prod-1',
      createdAt,
      deletedAt: null,
      flag: true,
      count: 3,
      nested: {
        updatedAt,
        tags: ['ocop', 'tea'],
      },
      events: [
        { at: eventAt, actor: sharedActor },
        { at: eventAt, actor: sharedActor },
      ],
    };

    const wire = toWireContract<SampleContract>(source);

    assert.deepEqual(wire, {
      id: 'prod-1',
      createdAt: '2026-11-23T08:30:00.123Z',
      deletedAt: null,
      flag: true,
      count: 3,
      nested: {
        updatedAt: '2026-11-23T09:00:00.000Z',
        tags: ['ocop', 'tea'],
      },
      events: [
        { at: '2026-11-23T10:15:00.000Z', actor: { id: 'actor-1', fullName: 'Cán bộ duyệt' } },
        { at: '2026-11-23T10:15:00.000Z', actor: { id: 'actor-1', fullName: 'Cán bộ duyệt' } },
      ],
    });
    assert.ok(source.createdAt instanceof Date);
    assert.ok(source.nested.updatedAt instanceof Date);
    assert.notEqual(wire.nested, source.nested);
    assert.notEqual(wire.nested.tags, source.nested.tags);

    assert.throws(
      () =>
        toWireContract<{ id: string; createdAt: string }>({
          id: 'bad',
          createdAt: new Date('not-a-date'),
        }),
      RangeError,
    );

    const cyclic: { name: string; self?: unknown } = { name: 'loop' };
    cyclic.self = cyclic;
    assert.throws(
      () => toWireContract<{ name: string; self?: unknown }>(cyclic),
      RangeError,
    );
  });
});
