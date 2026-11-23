import { USER_KIND } from '@ocop/shared';
import { createFileRoute } from '@tanstack/react-router';
import { requireUserKind } from '../lib/route-guards';
import { MyProductDetailPage } from '../pages/registrant/MyProductDetailPage';

export const Route = createFileRoute('/_app/my/products/$id/')({
  beforeLoad: requireUserKind(USER_KIND.REGISTRANT),
  component: ProductDetailRoute,
});

function ProductDetailRoute() {
  const { id } = Route.useParams();
  return <MyProductDetailPage productId={id} />;
}
