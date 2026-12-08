import { STAFF_PERMISSION } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { parseAdminUsersSearch } from '../lib/admin-search';
import { requirePermission } from '../lib/route-guards';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';

export const Route = createFileRoute('/_app/admin/units')({
  validateSearch: parseAdminUsersSearch,
  beforeLoad: requirePermission(STAFF_PERMISSION.USER_MANAGE),
  component: UnitsRoute,
});

function UnitsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <AdminUsersPage
      page='units'
      search={search}
      onSearchChange={(next, options) => {
        return navigate({ search: next, replace: options?.replace });
      }}
    />
  );
}
