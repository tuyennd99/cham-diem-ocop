import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router';
import { createRoot } from 'react-dom/client';
import { BlankCriteriaPrintPreviewPage } from '../src/pages/print/PrintPreviewPages';
import '../src/styles.css';

const routeTree = createRootRoute({
  component: () => <BlankCriteriaPrintPreviewPage criteriaSetId='fixture' />,
});
const router = createRouter({ routeTree, history: createMemoryHistory({ initialEntries: ['/'] }) });
const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });

createRoot(document.getElementById('root')!).render(
  <QueryClientProvider client={queryClient}>
    <RouterProvider router={router} />
  </QueryClientProvider>,
);
