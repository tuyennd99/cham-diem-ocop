import { Prisma, ProductStatus } from '@prisma/client';
import {
  buildProductCodeMatchIds,
  findProductIdsMatchingCodeQuery,
  withProductCode,
} from './product-code';

describe('product-code', () => {
  const previousDatabaseUrl = process.env.DATABASE_URL;

  beforeAll(() => {
    process.env.DATABASE_URL =
      'postgresql://u:p@localhost/ocop_test?schema=public';
  });

  afterAll(() => {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  });

  describe('withProductCode', () => {
    it('formats code from codeNumber and preserves existing string code when codeNumber is absent', () => {
      expect(withProductCode({ id: 'p1', codeNumber: 7 })).toEqual({
        id: 'p1',
        codeNumber: 7,
        code: 'OCOP-000007',
      });
      expect(withProductCode({ id: 'p2', code: 'OCOP-000012' })).toEqual({
        id: 'p2',
        code: 'OCOP-000012',
      });
      expect(withProductCode({ id: 'p3', codeNumber: null })).toEqual({
        id: 'p3',
        codeNumber: null,
      });
    });
  });

  describe('buildProductCodeMatchIds', () => {
    const rows = [
      { id: 'p1', codeNumber: 1 },
      { id: 'p2', codeNumber: 15 },
      { id: 'p3', codeNumber: null },
    ];

    it('matches case-insensitively on formatted OCOP codes and skips null codeNumber', () => {
      expect(buildProductCodeMatchIds('ocop-0000', rows)).toEqual(['p1', 'p2']);
      expect(buildProductCodeMatchIds('  15 ', rows)).toEqual(['p2']);
      expect(buildProductCodeMatchIds('   ', rows)).toEqual([]);
      expect(buildProductCodeMatchIds(null, rows)).toEqual([]);
    });
  });

  describe('findProductIdsMatchingCodeQuery', () => {
    const makeRawMock = (rows: Array<{ id: string }>) => {
      const captured: Array<{ sql: string; values: unknown[] }> = [];
      const mock = jest.fn((sqlObj: Prisma.Sql) => {
        captured.push({
          sql: sqlObj.strings.join('?'),
          values: sqlObj.values,
        });
        return Promise.resolve(rows);
      });
      const $queryRaw = mock as unknown as <T = unknown>(
        query: Prisma.Sql,
      ) => Promise<T>;
      return { $queryRaw, mock, captured };
    };

    it('returns [] immediately for blank or non-code queries without hitting DB', async () => {
      const { $queryRaw, mock } = makeRawMock([]);
      const findMany = jest.fn();
      const client = { $queryRaw, product: { findMany } };

      await expect(
        findProductIdsMatchingCodeQuery(client, ''),
      ).resolves.toEqual([]);
      await expect(
        findProductIdsMatchingCodeQuery(client, '   '),
      ).resolves.toEqual([]);
      await expect(
        findProductIdsMatchingCodeQuery(client, 'mật ong'),
      ).resolves.toEqual([]);
      await expect(
        findProductIdsMatchingCodeQuery(client, 'OCOP 01'),
      ).resolves.toEqual([]);

      expect(mock).not.toHaveBeenCalled();
      expect(findMany).not.toHaveBeenCalled();
    });

    it('uses prefix LIKE for OCOP- queries and substring ILIKE for numeric queries', async () => {
      const { $queryRaw, captured } = makeRawMock([{ id: 'p-1' }]);

      await expect(
        findProductIdsMatchingCodeQuery({ $queryRaw }, 'ocop-0001'),
      ).resolves.toEqual(['p-1']);
      await expect(
        findProductIdsMatchingCodeQuery({ $queryRaw }, '0015'),
      ).resolves.toEqual(['p-1']);

      expect(captured[0].sql).toContain('LIKE');
      expect(captured[0].sql).not.toContain('ILIKE');
      expect(captured[0].values).toContain('OCOP-0001%');

      expect(captured[1].sql).toContain('ILIKE');
      expect(captured[1].values).toContain('%0015%');
    });

    it('applies registrantId, categoryId, localityId, id.in, and status filters on $queryRaw', async () => {
      const { $queryRaw, mock, captured } = makeRawMock([{ id: 'p-match' }]);

      await expect(
        findProductIdsMatchingCodeQuery({ $queryRaw }, '12', {
          registrantId: 'reg-1',
          categoryId: 'cat-1',
          localityId: 'loc-1',
          id: { in: ['p-match', 'p-other'] },
          status: ProductStatus.APPROVED,
        }),
      ).resolves.toEqual(['p-match']);

      expect(captured[0].sql).toContain('p."registrantId" =');
      expect(captured[0].sql).toContain('p."categoryId" =');
      expect(captured[0].sql).toContain('p."localityId" =');
      expect(captured[0].sql).toContain('p."id" IN');
      expect(captured[0].sql).toContain('p."status" =');
      expect(captured[0].values).toEqual(
        expect.arrayContaining([
          'reg-1',
          'cat-1',
          'loc-1',
          'p-match',
          'p-other',
          ProductStatus.APPROVED,
        ]),
      );

      await findProductIdsMatchingCodeQuery({ $queryRaw }, '12', {
        status: { not: ProductStatus.DRAFT },
      });
      await findProductIdsMatchingCodeQuery({ $queryRaw }, '12', {
        status: { in: [ProductStatus.SUBMITTED, ProductStatus.COMPLETED] },
      });
      expect(captured[1].sql).toContain('p."status" <>');
      expect(captured[1].values).toContain(ProductStatus.DRAFT);
      expect(captured[2].sql).toContain('p."status" IN');
      expect(captured[2].values).toEqual(
        expect.arrayContaining([
          ProductStatus.SUBMITTED,
          ProductStatus.COMPLETED,
        ]),
      );

      const beforeCount = mock.mock.calls.length;
      await expect(
        findProductIdsMatchingCodeQuery({ $queryRaw }, '12', {
          id: { in: [] },
        }),
      ).resolves.toEqual([]);
      expect(mock).toHaveBeenCalledTimes(beforeCount);
    });

    it('falls back to prisma.product.findMany when $queryRaw is unavailable', async () => {
      const findMany = jest.fn(() =>
        Promise.resolve([
          { id: 'p1', codeNumber: 5 },
          { id: 'p2', codeNumber: 25 },
          { id: 'p3', codeNumber: null },
        ]),
      );

      const baseWhere = {
        localityId: 'loc-1',
        status: ProductStatus.SUBMITTED,
      };
      await expect(
        findProductIdsMatchingCodeQuery(
          { product: { findMany } },
          '0025',
          baseWhere,
        ),
      ).resolves.toEqual(['p2']);

      expect(findMany).toHaveBeenCalledWith({
        where: baseWhere,
        select: { id: true, codeNumber: true },
      });
      await expect(
        findProductIdsMatchingCodeQuery({}, '0025'),
      ).resolves.toEqual([]);
    });
  });
});
