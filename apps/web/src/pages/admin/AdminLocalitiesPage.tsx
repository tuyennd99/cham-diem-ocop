import type { LocalityQuery } from '@ocop/shared';
import { DEFAULT_PAGE_SIZE, STAFF_PERMISSION } from '../../constants/consts';
import type { SearchUpdateOptions } from '../../hooks/use-paginated-list';
import { parseAdminLocalitiesSearch } from '../../lib/admin-search';
import { useSession } from '../../lib/auth';
import { hasStaffPermission } from '../../lib/session-contract';
import { useAdminCatalogMutations } from '../../queries/admin-catalogs';
import { LocalitiesPanel } from './LocalitiesPanel';

interface AdminLocalitiesPageProps {
  search?: LocalityQuery;
  onSearchChange?: (next: LocalityQuery, options?: SearchUpdateOptions) => void | Promise<void>;
}

export function AdminLocalitiesPage({
  search: controlledSearch,
  onSearchChange,
}: AdminLocalitiesPageProps) {
  const session = useSession();
  const canManage = hasStaffPermission(session?.user, STAFF_PERMISSION.CATALOG_MANAGE);
  const mutations = useAdminCatalogMutations();

  const appliedSearch: LocalityQuery = controlledSearch ?? {
    page: 1,
    limit: DEFAULT_PAGE_SIZE,
  };

  function handleQueryChange(nextQuery: LocalityQuery, options?: SearchUpdateOptions) {
    const normalized = parseAdminLocalitiesSearch(nextQuery as Record<string, unknown>);
    return onSearchChange?.(normalized, options);
  }

  return (
    <LocalitiesPanel
      canManage={canManage}
      query={appliedSearch}
      onQueryChange={onSearchChange ? handleQueryChange : undefined}
      onCreate={mutations.createLocality}
      onUpdate={mutations.updateLocality}
    />
  );
}
