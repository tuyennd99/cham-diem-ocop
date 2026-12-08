import { USER_KIND } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { parseMyRegistrationUnitsSearch } from '../lib/admin-search';
import { requireUserKind } from '../lib/route-guards';
import { MySettingsPage } from '../pages/registrant/MySettingsPage';

export const Route = createFileRoute('/_app/my/settings')({
  beforeLoad: requireUserKind(USER_KIND.REGISTRANT),
  validateSearch: parseMyRegistrationUnitsSearch,
  component: MySettingsRoute,
});

function MySettingsRoute() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <MySettingsPage
      search={search}
      onSearchChange={(next, options) => {
        return navigate({ search: next, replace: options?.replace });
      }}
    />
  );
}
