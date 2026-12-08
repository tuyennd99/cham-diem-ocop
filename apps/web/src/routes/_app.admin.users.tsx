import { STAFF_PERMISSION } from '@ocop/shared';
import { createFileRoute, redirect } from '@tanstack/react-router';
import { parseAdminUsersSearch } from '../lib/admin-search';
import { requirePermission } from '../lib/route-guards';
import { AdminUsersPage } from '../pages/admin/AdminUsersPage';

export const Route = createFileRoute('/_app/admin/users')({
  validateSearch: parseAdminUsersSearch,
  beforeLoad: (args) => {
    requirePermission(STAFF_PERMISSION.USER_MANAGE)(args);
    const { tab, ...search } = args.search;
    if (tab === 'roles' || tab === 'units') {
      throw redirect({
        to: tab === 'roles' ? '/admin/roles' : '/admin/units',
        search,
        replace: true,
      });
    }
  },
  component: UsersRoute,
});

function UsersRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <AdminUsersPage
      search={search}
      onSearchChange={(next, options) => {
        return navigate({ search: next, replace: options?.replace });
      }}
    />
  );
}
