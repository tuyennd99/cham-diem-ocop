import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createRoot } from 'react-dom/client';
import { JudgeEvaluationPage } from '../src/pages/judge/JudgeEvaluationPage';
import { PublicProductDetailPage } from '../src/pages/public/PublicProductDetailPage';
import '../src/styles.css';

const mode = new URLSearchParams(window.location.search).get('mode');
const routeTree = createRootRoute({
  component: () =>
    mode === 'public' ? (
      <PublicProductDetailPage id='fixture' />
    ) : (
      <JudgeEvaluationPage productId='fixture' />
    ),
});
const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/'] }) });
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
