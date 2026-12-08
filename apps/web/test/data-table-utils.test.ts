import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPaginationItems,
  clampPage,
  getPageAfterItemRemoval,
  getPageCount,
} from '../src/lib/data-table-utils';

describe('data-table pagination helpers (#136)', () => {
  it('computes page counts and clamps out-of-range pages', () => {
    assert.equal(getPageCount(0, 10), 1);
    assert.equal(getPageCount(1, 10), 1);
    assert.equal(getPageCount(10, 10), 1);
    assert.equal(getPageCount(11, 10), 2);

    assert.equal(clampPage(0, 5), 1);
    assert.equal(clampPage(-3, 5), 1);
    assert.equal(clampPage(3, 5), 3);
    assert.equal(clampPage(9, 5), 5);
  });

  it('returns empty or full sequence when total pages fit without ellipsis', () => {
    assert.deepEqual(buildPaginationItems(1, 0), []);
    assert.deepEqual(buildPaginationItems(1, 1), [1]);
    assert.deepEqual(buildPaginationItems(2, 5), [1, 2, 3, 4, 5]);
    assert.deepEqual(buildPaginationItems(4, 7), [1, 2, 3, 4, 5, 6, 7]);
  });

  it('truncates long page ranges with ellipsis and never replaces a 1-page gap', () => {
    assert.deepEqual(buildPaginationItems(1, 10), [1, 2, 3, 4, 5, 'ellipsis', 10]);
    assert.deepEqual(buildPaginationItems(4, 10), [1, 2, 3, 4, 5, 'ellipsis', 10]);
    assert.deepEqual(buildPaginationItems(5, 10), [1, 'ellipsis', 4, 5, 6, 'ellipsis', 10]);
    assert.deepEqual(buildPaginationItems(6, 10), [1, 'ellipsis', 5, 6, 7, 'ellipsis', 10]);
    assert.deepEqual(buildPaginationItems(7, 10), [1, 'ellipsis', 6, 7, 8, 9, 10]);
    assert.deepEqual(buildPaginationItems(10, 10), [1, 'ellipsis', 6, 7, 8, 9, 10]);
  });

  it('clamps out-of-range currentPage inputs safely', () => {
    assert.deepEqual(buildPaginationItems(0, 10), [1, 2, 3, 4, 5, 'ellipsis', 10]);
    assert.deepEqual(buildPaginationItems(99, 10), [1, 'ellipsis', 6, 7, 8, 9, 10]);
  });

  it('computes previous page only when deleting the sole row on the last page > 1', () => {
    assert.equal(getPageAfterItemRemoval(5, 1, 5), 4);
    assert.equal(getPageAfterItemRemoval(2, 1, 2), 1);
    assert.equal(getPageAfterItemRemoval(5, 1), 4);
    assert.equal(getPageAfterItemRemoval(1, 1, 1), null);
    assert.equal(getPageAfterItemRemoval(5, 2, 5), null);
    assert.equal(getPageAfterItemRemoval(5, 1, 6), null);
  });
});
