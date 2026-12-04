export interface CategoryGroupingItem {
  id: string;
  name: string;
  groupName?: string | null;
  subGroupName?: string | null;
  unavailable?: boolean;
}

export interface CategorySubGroupBucket<T extends CategoryGroupingItem = CategoryGroupingItem> {
  subGroupName: string | null;
  items: T[];
}

export interface CategoryGroupBucket<T extends CategoryGroupingItem = CategoryGroupingItem> {
  groupName: string;
  subGroups: CategorySubGroupBucket<T>[];
}

export const OTHER_CATEGORY_GROUP_LABEL = 'KHÁC';

export function normalizeCategorySearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
}

export function filterAndGroupCategories<T extends CategoryGroupingItem>(
  categories: readonly T[],
  query = '',
): CategoryGroupBucket<T>[] {
  const normalizedQuery = normalizeCategorySearch(query);
  const filtered = normalizedQuery
    ? categories.filter((category) => {
        const haystack = [category.name, category.groupName ?? '', category.subGroupName ?? '']
          .map(normalizeCategorySearch)
          .join(' ');
        return haystack.includes(normalizedQuery);
      })
    : categories;

  const groupMap = new Map<string, Map<string, T[]>>();
  for (const category of filtered) {
    const groupKey = category.groupName?.trim() || OTHER_CATEGORY_GROUP_LABEL;
    const subKey = category.subGroupName?.trim() || '';
    let subMap = groupMap.get(groupKey);
    if (!subMap) {
      subMap = new Map<string, T[]>();
      groupMap.set(groupKey, subMap);
    }
    const list = subMap.get(subKey) ?? [];
    list.push(category);
    subMap.set(subKey, list);
  }
  return Array.from(groupMap.entries()).map(([groupName, subMap]) => ({
    groupName,
    subGroups: Array.from(subMap.entries()).map(([subKey, items]) => ({
      subGroupName: subKey || null,
      items,
    })),
  }));
}
