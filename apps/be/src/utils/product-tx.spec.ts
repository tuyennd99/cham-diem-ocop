import { ConflictException, NotFoundException } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import {
  lockProductRow,
  recordProductResultHistory,
  withLockedProductCategory,
} from './product-tx';

describe('product-tx', () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(() => {
    process.env.DATABASE_URL =
      'postgresql://u:p@localhost/ocop_test?schema=public';
  });

  afterAll(() => {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  });

  it('locks category before product row and returns reloaded product', async () => {
    const calls: string[] = [];
    const tx = {
      $queryRaw: jest.fn((sqlObj: { values?: unknown[] }) => {
        calls.push(`raw:${String(sqlObj.values?.[1] ?? sqlObj.values?.[0])}`);
        return Promise.resolve([]);
      }),
    } as unknown as Prisma.TransactionClient;

    const result = await withLockedProductCategory(tx, {
      productId: 'prod-1',
      loadInitial: () => {
        calls.push('loadInitial');
        return Promise.resolve({ categoryId: 'cat-1' });
      },
      reloadAfterLock: () => {
        calls.push('reloadAfterLock');
        return Promise.resolve({
          id: 'prod-1',
          categoryId: 'cat-1',
          name: 'Mật ong',
        });
      },
      categoryChangedMessage: 'changed',
    });

    expect(result).toEqual({
      initial: { categoryId: 'cat-1' },
      product: { id: 'prod-1', categoryId: 'cat-1', name: 'Mật ong' },
    });
    expect(calls).toEqual([
      'loadInitial',
      'raw:cat-1',
      'raw:prod-1',
      'reloadAfterLock',
    ]);
  });

  it('throws ConflictException when categoryId changes concurrently after lock (deleteDraft regression)', async () => {
    const tx = {
      $queryRaw: jest.fn(() => Promise.resolve([])),
    } as unknown as Prisma.TransactionClient;

    await expect(
      withLockedProductCategory(tx, {
        productId: 'prod-1',
        loadInitial: () => Promise.resolve({ categoryId: 'cat-1' }),
        reloadAfterLock: () =>
          Promise.resolve({ id: 'prod-1', categoryId: 'cat-2' }),
        categoryChangedMessage: 'Product category changed while deleting draft',
      }),
    ).rejects.toThrow(
      new ConflictException('Product category changed while deleting draft'),
    );
  });

  it('respects onMissing return-null vs throw-not-found before and after lock', async () => {
    const tx = {
      $queryRaw: jest.fn(() => Promise.resolve([])),
    } as unknown as Prisma.TransactionClient;

    await expect(
      withLockedProductCategory(tx, {
        productId: 'prod-1',
        loadInitial: () => Promise.resolve(null),
        reloadAfterLock: () => Promise.resolve(null),
        categoryChangedMessage: 'changed',
      }),
    ).resolves.toBeNull();
    expect(tx.$queryRaw).not.toHaveBeenCalled();

    await expect(
      withLockedProductCategory(tx, {
        productId: 'prod-1',
        loadInitial: () => Promise.resolve({ categoryId: 'cat-1' }),
        reloadAfterLock: () => Promise.resolve(null),
        onMissing: 'return-null',
        categoryChangedMessage: 'changed',
      }),
    ).resolves.toBeNull();

    await expect(
      withLockedProductCategory(tx, {
        productId: 'prod-1',
        loadInitial: () => Promise.resolve(null),
        reloadAfterLock: () => Promise.resolve(null),
        onMissing: 'throw-not-found',
        categoryChangedMessage: 'changed',
      }),
    ).rejects.toThrow(NotFoundException);

    await expect(
      withLockedProductCategory(tx, {
        productId: 'prod-1',
        loadInitial: () => Promise.resolve({ categoryId: 'cat-1' }),
        reloadAfterLock: () => Promise.resolve(null),
        onMissing: 'throw-not-found',
        categoryChangedMessage: 'changed',
      }),
    ).rejects.toThrow(NotFoundException);
  });

  it('lockProductRow issues FOR UPDATE query on products table', async () => {
    const queryRaw = jest.fn(() => Promise.resolve([]));
    const tx = { $queryRaw: queryRaw } as unknown as Prisma.TransactionClient;

    await lockProductRow(tx, 'prod-99');

    expect(queryRaw).toHaveBeenCalledTimes(1);
    const sqlArg = (queryRaw.mock.calls as unknown[][])[0][0] as {
      strings: string[];
      values: unknown[];
    };
    expect(sqlArg.strings.join('?')).toContain('FOR UPDATE');
    expect(sqlArg.values).toContain('prod-99');
  });

  it('recordProductResultHistory flips previous current rows false before creating current row', async () => {
    const ops: Array<{ op: string; args: unknown }> = [];
    const tx = {
      productResultHistory: {
        updateMany: jest.fn((args: unknown) => {
          ops.push({ op: 'updateMany', args });
          return Promise.resolve({ count: 1 });
        }),
        create: jest.fn((args: unknown) => {
          ops.push({ op: 'create', args });
          return Promise.resolve({ id: 'hist-1' });
        }),
      },
    } as unknown as Prisma.TransactionClient;

    await recordProductResultHistory(tx, {
      productId: 'prod-1',
      action: 'PUBLISHED',
      finalScore: 82.5,
      starRating: 4,
      actorId: 'admin-1',
      reason: 'Công bố kết quả',
      snapshot: { evaluationCount: 3, publicationState: 'PUBLISHED' },
    });

    expect(ops).toEqual([
      {
        op: 'updateMany',
        args: {
          where: { productId: 'prod-1', isCurrent: true },
          data: { isCurrent: false },
        },
      },
      {
        op: 'create',
        args: {
          data: {
            productId: 'prod-1',
            action: 'PUBLISHED',
            finalScore: 82.5,
            starRating: 4,
            isCurrent: true,
            actorId: 'admin-1',
            reason: 'Công bố kết quả',
            snapshot: { evaluationCount: 3, publicationState: 'PUBLISHED' },
          },
        },
      },
    ]);
  });
});
