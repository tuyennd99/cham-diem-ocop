import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useSearchAction } from '../src/hooks/use-search-action';
import { SearchSubmitButton } from '../src/components/search-submit-button';
import '../src/styles.css';

function Fixture() {
  const [search, setSearch] = useState<{ q?: string }>({});
  const [q, setQ] = useState('mới');
  const [mode, setMode] = useState('slow');
  const [fetching, setFetching] = useState(false);
  const [calls, setCalls] = useState(0);
  const [error, setError] = useState(false);
  const action = useSearchAction(search, fetching, (next) => new Promise<void>((resolve) => {
    setCalls((count) => count + 1);
    setTimeout(() => {
      if (mode === 'cancel') return resolve();
      setSearch(next);
      if (mode === 'fresh') return resolve();
      setFetching(true);
      resolve();
      setTimeout(() => { setFetching(false); if (mode === 'error') setError(true); }, 700);
    }, 50);
  }));
  return <>
    <select aria-label='Chế độ' value={mode} onChange={(event) => setMode(event.target.value)}><option value='slow'>Chậm</option><option value='fresh'>Cache mới</option><option value='stale'>Cache cũ</option><option value='cancel'>Hủy</option><option value='error'>Lỗi</option></select>
    <button onClick={() => { setFetching(true); setTimeout(() => setFetching(false), 700); }}>Tải nền</button>
    <button onClick={() => setSearch({ q: 'khác' })}>Đổi bộ lọc</button>
    <form onSubmit={(event) => { event.preventDefault(); action.submit({ q }); }}>
      <label>Từ khóa<input value={q} onChange={(event) => setQ(event.target.value)} /></label>
      <SearchSubmitButton pending={action.pending} loading={action.loading} />
    </form>
    <output>{calls}</output>{error && <p role='alert'>Lỗi</p>}
  </>;
}
createRoot(document.getElementById('root')!).render(<Fixture />);
