import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { DataTable, type DataTableColumnDef } from '../src/components/ui/data-table';
import '../src/styles.css';

const columns: DataTableColumnDef<{ id: string }>[] = [{ accessorKey: 'id', header: 'Tên' }];
function Fixture() {
  const [requestedPage, setRequestedPage] = useState(1);
  const [displayedPage, setDisplayedPage] = useState(1);
  const [fetching, setFetching] = useState(false);
  const [scope, setScope] = useState('all');
  const [mode, setMode] = useState('slow');
  const [manual, setManual] = useState(true);
  const [error, setError] = useState(false);
  const [calls, setCalls] = useState(0);
  function changePage(next: number) {
    setCalls((count) => count + 1);
    return new Promise<void>((resolve) => {
      setTimeout(() => {
        if (mode === 'cancel') return resolve();
        setRequestedPage(next);
        if (mode === 'fresh') {
          setDisplayedPage(next);
          return resolve();
        }
        if (mode === 'stale') setDisplayedPage(next);
        setFetching(true);
        resolve();
        setTimeout(() => {
          if (mode === 'error') setError(true);
          else setDisplayedPage(next);
          setFetching(false);
        }, 800);
      }, 50);
    });
  }
  return (
    <>
      <select aria-label='Chế độ' value={mode} onChange={(event) => setMode(event.target.value)}>
        <option value='slow'>Chậm</option>
        <option value='fresh'>Cache mới</option>
        <option value='stale'>Cache cũ</option>
        <option value='cancel'>Hủy</option>
        <option value='error'>Lỗi</option>
      </select>
      <button
        onClick={() => {
          setFetching(true);
          setTimeout(() => setFetching(false), 800);
        }}
      >
        Tải nền
      </button>
      <button onClick={() => setScope('filtered')}>Đổi bộ lọc</button>
      <button onClick={() => setManual(false)}>Chuyển client</button>
      <output data-testid='calls'>{calls}</output>
      {error && <p role='alert'>Lỗi kiểm tra</p>}
      <DataTable
        columns={columns}
        data={Array.from({ length: manual ? 1 : 50 }, (_, index) => ({
          id: `${displayedPage}-${index}`,
        }))}
        total={50}
        page={manual ? displayedPage : undefined}
        pageSize={10}
        requestedPage={requestedPage}
        paginationScope={scope}
        fetching={fetching}
        onPageChange={manual ? changePage : undefined}
        manual={manual}
      />
    </>
  );
}
createRoot(document.getElementById('root')!).render(<Fixture />);
