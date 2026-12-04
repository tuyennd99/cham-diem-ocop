import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterAndGroupCategories,
  OTHER_CATEGORY_GROUP_LABEL,
} from '../src/lib/category-grouping.ts';

describe('category grouping helper', () => {
  const sample = [
    {
      id: 'fresh-produce',
      name: 'Rau, củ, quả, hạt tươi',
      groupName: 'SẢN PHẨM THỰC PHẨM',
      subGroupName: 'Thực phẩm tươi sống',
    },
    {
      id: 'fresh-animal-products',
      name: 'Thịt, thủy sản, trứng, sữa tươi',
      groupName: 'SẢN PHẨM THỰC PHẨM',
      subGroupName: 'Thực phẩm tươi sống',
    },
    {
      id: 'coffee-cocoa',
      name: 'Cà phê, cacao',
      groupName: 'SẢN PHẨM THỰC PHẨM',
      subGroupName: null,
    },
    {
      id: 'handicraft',
      name: 'Thủ công mỹ nghệ',
      groupName: 'THỦ CÔNG MỸ NGHỆ',
      subGroupName: null,
    },
    {
      id: 'custom-cat',
      name: 'Loại tùy biến',
      groupName: null,
      subGroupName: null,
    },
  ];

  it('groups by level 1 and level 2 while falling back to KHÁC for ungrouped categories', () => {
    const grouped = filterAndGroupCategories(sample);
    assert.equal(grouped.length, 3);
    assert.equal(grouped[0].groupName, 'SẢN PHẨM THỰC PHẨM');
    assert.equal(grouped[0].subGroups.length, 2);
    assert.equal(grouped[0].subGroups[0].subGroupName, 'Thực phẩm tươi sống');
    assert.equal(grouped[0].subGroups[0].items.length, 2);
    assert.equal(grouped[0].subGroups[1].subGroupName, null);
    assert.equal(grouped[0].subGroups[1].items[0].id, 'coffee-cocoa');
    assert.equal(grouped[2].groupName, OTHER_CATEGORY_GROUP_LABEL);
  });

  it('matches diacritic-insensitively across group, subgroup, and item names', () => {
    const bySubGroup = filterAndGroupCategories(sample, 'tuoi song');
    assert.equal(bySubGroup.length, 1);
    assert.equal(bySubGroup[0].subGroups[0].items.length, 2);

    const byItem = filterAndGroupCategories(sample, 'thu cong');
    assert.equal(byItem.length, 1);
    assert.equal(byItem[0].subGroups[0].items[0].id, 'handicraft');
  });
});
