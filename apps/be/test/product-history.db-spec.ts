import { adminFixture, draftPayload } from './support/admin-fixture';
import { withTestApp } from './support/db-app';

describe('product history pagination', () => {
  it('paginates both histories, rejects foreign cursors and preserves access rules', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const f = await adminFixture(app, prisma, baseUrl);
      const category = await prisma.productCategory.findFirstOrThrow({
        where: { isActive: true },
      });
      const created = await f.call(
        'owner',
        '/my/products',
        'POST',
        draftPayload(category.id, f.locality.id),
      );
      const productId = created.body.data.id as string;
      const other = await f.call(
        'owner',
        '/my/products',
        'POST',
        draftPayload(category.id, f.locality.id),
      );
      const otherId = other.body.data.id as string;
      const emptyResults = await f.call(
        'manager',
        `/admin/products/${otherId}/history/result`,
      );
      expect(emptyResults.body.data).toEqual({ items: [], nextCursor: null });
      const shortStatus = await f.call(
        'manager',
        `/admin/products/${otherId}/history/status`,
      );
      expect(shortStatus.body.data.items).toHaveLength(1);
      expect(shortStatus.body.data.nextCursor).toBeNull();
      expect(
        (await f.call('viewer', `/admin/products/${otherId}/history/status`))
          .status,
      ).toBe(404);
      await prisma.product.update({
        where: { id: productId },
        data: { status: 'SUBMITTED' },
      });
      await prisma.productStatusEvent.createMany({
        data: Array.from({ length: 29 }, (_, i) => ({
          id: `history-status-${String(i + 2).padStart(2, '0')}`,
          productId,
          fromStatus: 'SUBMITTED' as const,
          toStatus: 'RETURNED' as const,
          sequence: i + 2,
        })),
      });
      const timestamp = new Date('2026-01-01T00:00:00.000Z');
      await prisma.productResultHistory.createMany({
        data: Array.from({ length: 27 }, (_, i) => ({
          id: `history-result-${String(i + 1).padStart(2, '0')}`,
          productId,
          action: 'RECOMPUTE',
          createdAt: timestamp,
        })),
      });
      for (const kind of ['status', 'result'] as const) {
        const base = `/admin/products/${productId}/history/${kind}`;
        const first = await f.call('viewer', base);
        expect(first.status).toBe(200);
        expect(first.body.data.items).toHaveLength(5);
        const cursor = first.body.data.nextCursor as string;
        if (kind === 'status') {
          await prisma.productStatusEvent.create({
            data: {
              id: 'history-status-new',
              productId,
              fromStatus: 'SUBMITTED',
              toStatus: 'RETURNED',
              sequence: 31,
            },
          });
        } else {
          await prisma.productResultHistory.create({
            data: {
              id: 'history-result-new',
              productId,
              action: 'RECOMPUTE',
              createdAt: timestamp,
            },
          });
        }
        const second = await f.call(
          'viewer',
          `${base}?limit=20&cursor=${cursor}`,
        );
        expect(second.status).toBe(200);
        expect(second.body.data.items).toHaveLength(20);
        const third = await f.call(
          'viewer',
          `${base}?limit=20&cursor=${second.body.data.nextCursor}`,
        );
        expect(third.status).toBe(200);
        expect(third.body.data.nextCursor).toBeNull();
        const ids = [
          ...first.body.data.items,
          ...second.body.data.items,
          ...third.body.data.items,
        ].map((item: { id: string }) => item.id);
        expect(ids).toHaveLength(kind === 'status' ? 30 : 27);
        expect(new Set(ids).size).toBe(ids.length);
        if (kind === 'status') {
          expect(
            [
              ...first.body.data.items,
              ...second.body.data.items,
              ...third.body.data.items,
            ].map((item: { sequence: number }) => item.sequence),
          ).toEqual(Array.from({ length: 30 }, (_, i) => 30 - i));
        } else {
          expect(ids).toEqual(
            Array.from(
              { length: 27 },
              (_, i) => `history-result-${String(27 - i).padStart(2, '0')}`,
            ),
          );
        }
        expect(ids).not.toContain(`history-${kind}-new`);
        expect((await f.call('viewer', `${base}?cursor=unknown`)).status).toBe(
          400,
        );
        expect((await f.call('viewer', `${base}?limit=21`)).status).toBe(400);
        expect((await f.call('owner', base)).status).toBe(403);
      }
      expect(
        (
          await f.call(
            'viewer',
            `/admin/products/${productId}/history/status?cursor=history-result-01`,
          )
        ).status,
      ).toBe(400);
      await prisma.productResultHistory.update({
        where: { id: 'history-result-01' },
        data: { isCurrent: true, action: 'PRODUCT_REOPENED' },
      });
      const detail = await f.call('viewer', `/admin/products/${productId}`);
      expect(detail.body.data.statusEvents).toHaveLength(5);
      expect(detail.body.data.resultHistory).toHaveLength(5);
      expect(detail.body.data.historyHasMore).toEqual({
        status: true,
        result: true,
      });
      expect(detail.body.data.hasReopenedCurrentResult).toBe(true);
      expect(
        (
          await f.call(
            'manager',
            `/admin/products/${otherId}/history/status?cursor=history-status-02`,
          )
        ).status,
      ).toBe(400);
    });
  });
});
