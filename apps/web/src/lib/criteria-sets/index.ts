import { CRITERIA_SET_01_FRESH_PRODUCE } from './set-01-fresh-produce';
import { CRITERIA_SET_26_COMMUNITY_ECOTOURISM } from './set-26-community-ecotourism';
import { CRITERIA_SETS_02_13 } from './sets-02-13';
import { CRITERIA_SETS_14_25 } from './sets-14-25';
import type { StaticCriteriaSetConfig } from './types';

export const STATIC_CRITERIA_SETS: readonly StaticCriteriaSetConfig[] = [
  CRITERIA_SET_01_FRESH_PRODUCE,
  ...CRITERIA_SETS_02_13,
  ...CRITERIA_SETS_14_25,
  CRITERIA_SET_26_COMMUNITY_ECOTOURISM,
];

function normalizeSetKey(value: string | null | undefined): string {
  return (value ?? '').normalize('NFC').trim().toLowerCase();
}

export function findStaticCriteriaSetConfig(lookup: {
  categoryId?: string | null;
  categoryName?: string | null;
  criteriaSetName?: string | null;
}): StaticCriteriaSetConfig | null {
  const catId = normalizeSetKey(lookup.categoryId);
  if (catId) {
    const byId = STATIC_CRITERIA_SETS.find((item) => item.categoryKey === catId);
    if (byId) return byId;
  }
  const catName = normalizeSetKey(lookup.categoryName);
  const setName = normalizeSetKey(lookup.criteriaSetName);
  return (
    STATIC_CRITERIA_SETS.find((item) => {
      if (catName && item.categoryAliases?.some((alias) => normalizeSetKey(alias) === catName)) {
        return true;
      }
      if (
        setName &&
        (normalizeSetKey(item.title).includes(setName) ||
          item.categoryAliases?.some((alias) => normalizeSetKey(alias) === setName))
      ) {
        return true;
      }
      return false;
    }) ?? null
  );
}

export * from './types';
