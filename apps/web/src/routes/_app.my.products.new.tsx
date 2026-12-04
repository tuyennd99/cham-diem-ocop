import { USER_KIND } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { ProductDraftEditor } from '../components/products/ProductDraftEditor';
import { PRODUCT_WORKSPACE_MODE } from '../constants/consts';
import { requireUserKind } from '../lib/route-guards';

export const Route = createFileRoute('/_app/my/products/new')({
  beforeLoad: requireUserKind(USER_KIND.REGISTRANT),
  component: () => <ProductDraftEditor mode={PRODUCT_WORKSPACE_MODE.OWNER} />,
});
