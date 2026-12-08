import { USER_KIND } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { parseAdminProductSearch } from '../lib/admin-search';
import { requireUserKind } from '../lib/route-guards';
import { MyProductsPage } from '../pages/registrant/MyProductsPage';

export const Route = createFileRoute('/_app/my/products/')({
  beforeLoad: requireUserKind(USER_KIND.REGISTRANT),
  validateSearch: parseAdminProductSearch,
  component: MyProductsRoute,
});

function MyProductsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <MyProductsPage
      search={search}
      onSearchChange={(next, options) => {
        return navigate({ search: next, replace: options?.replace });
      }}
    />
  );
}
