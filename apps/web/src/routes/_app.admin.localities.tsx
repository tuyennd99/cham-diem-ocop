import { STAFF_PERMISSION } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { parseAdminLocalitiesSearch } from '../lib/admin-search';
import { requirePermission } from '../lib/route-guards';
import { AdminLocalitiesPage } from '../pages/admin/AdminLocalitiesPage';

export const Route = createFileRoute('/_app/admin/localities')({
  beforeLoad: requirePermission(STAFF_PERMISSION.ADMIN_VIEW),
  validateSearch: parseAdminLocalitiesSearch,
  component: LocalitiesRoute,
});

function LocalitiesRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <AdminLocalitiesPage
      search={search}
      onSearchChange={(next, options) => {
        return navigate({ search: next, replace: options?.replace });
      }}
    />
  );
}
