import { USER_KIND } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { ProductDraftEditor } from '../components/products/ProductDraftEditor';
import { PRODUCT_WORKSPACE_MODE } from '../constants/consts';
import { requireUserKind } from '../lib/route-guards';

export const Route = createFileRoute('/_app/my/products/$id/edit')({
  beforeLoad: requireUserKind(USER_KIND.REGISTRANT),
  component: EditRoute,
});

function EditRoute() {
  const { id } = Route.useParams();
  return <ProductDraftEditor mode={PRODUCT_WORKSPACE_MODE.OWNER} productId={id} />;
}
