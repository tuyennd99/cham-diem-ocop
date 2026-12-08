import type { Session } from '../src/types/auth';

type FixtureState = Record<'statusInitial' | 'statusMore' | 'resultInitial' | 'resultMore', number>;

const state: FixtureState = {
  statusInitial: 0,
  statusMore: 0,
  resultInitial: 0,
  resultMore: 0,
};

Object.defineProperty(window, 'XMLHttpRequest', { configurable: true, value: undefined });
const nativeFetch = window.fetch.bind(window);
window.fetch = async (input, init) => {
  const requestUrl =
    typeof input === 'string' || input instanceof URL ? input.toString() : input.url;
  const url = new URL(requestUrl, window.location.href);
  const match = url.pathname.match(/\/admin\/products\/history-fixture\/history\/(status|result)$/);
  if (!match) return nativeFetch(input, init);

  const kind = match[1] as 'status' | 'result';
  const more = url.searchParams.has('cursor');
  const key = `${kind}${more ? 'More' : 'Initial'}` as keyof FixtureState;
  state[key] += 1;
  if (more) await new Promise((resolve) => setTimeout(resolve, 250));

  if (
    (kind === 'result' && !more && state.resultInitial === 1) ||
    (kind === 'status' && more && state.statusMore === 1)
  ) {
    return new Response(JSON.stringify({ message: 'Fixture network error' }), {
      status: 503,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  const items = Array.from({ length: more ? 20 : 5 }, (_, offset) => {
    const sequence = more ? 25 - offset : 30 - offset;
    const id = `${kind}-${sequence}`;
    const base = {
      id,
      createdAt: new Date(Date.UTC(2026, 0, sequence)).toISOString(),
      actor: { id: 'actor-1', fullName: 'Nguyễn Văn A' },
      reason: 'Lý do kiểm tra',
    };
    return kind === 'status'
      ? { ...base, sequence, fromStatus: 'SUBMITTED', toStatus: 'RETURNED' }
      : {
          ...base,
          action: 'RECOMPUTE',
          finalScore: 85,
          starRating: 3,
          isCurrent: false,
        };
  });

  return new Response(
    JSON.stringify({ data: { items, nextCursor: more ? null : `${kind}-cursor` } }),
    { headers: { 'Content-Type': 'application/json' } },
  );
};

const [
  { createElement },
  { createRoot },
  { QueryClient, QueryClientProvider },
  { setSession },
  { ProductHistorySection },
] = await Promise.all([
  import('react'),
  import('react-dom/client'),
  import('@tanstack/react-query'),
  import('../src/lib/auth'),
  import('../src/pages/admin/product-detail/ProductHistorySection'),
]);

setSession({
  accessToken: 'fixture-token',
  user: {
    id: 'history-fixture-user',
    email: 'fixture@example.invalid',
    fullName: 'Nguyễn Văn A',
    phone: null,
    kind: 'STAFF',
    roles: [],
    verified: true,
    staffPermissions: ['ADMIN_VIEW'],
    organizationUnitId: null,
    organizationUnit: null,
  },
} satisfies Session);

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
createRoot(document.getElementById('root')!).render(
  createElement(
    QueryClientProvider,
    { client: queryClient },
    createElement(
      'main',
      null,
      createElement(ProductHistorySection, { id: 'history-fixture', kind: 'status' }),
      createElement(ProductHistorySection, { id: 'history-fixture', kind: 'result' }),
    ),
  ),
);
