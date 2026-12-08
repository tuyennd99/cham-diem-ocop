import { createFileRoute } from '@tanstack/react-router';
import { parseAdminProductPrintSearch } from '../lib/admin-search';
import { requireAuthenticated } from '../lib/route-guards';
import { ProductCriteriaPrintPreviewPage } from '../pages/print/PrintPreviewPages';

function RouteComponent() {
  const { id } = Route.useParams();
  const search = Route.useSearch();
  return <ProductCriteriaPrintPreviewPage productId={id} search={search} />;
}

export const Route = createFileRoute('/_app/print/products/$id/criteria')({
  beforeLoad: requireAuthenticated(),
  validateSearch: parseAdminProductPrintSearch,
  component: RouteComponent,
});
