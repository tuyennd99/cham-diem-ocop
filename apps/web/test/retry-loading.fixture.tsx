import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useRetry } from '../src/hooks/use-retry';

function Fixture() {
  const [error, setError] = useState('Lỗi tải');
  const [calls, setCalls] = useState(0);
  const {
    error: visibleError,
    retrying,
    retry,
  } = useRetry(error, async () => {
    setCalls((count) => count + 1);
    setError('');
    await new Promise((resolve) => setTimeout(resolve, 400));
    if (calls === 0) setError('Lỗi mới');
  });
  return (
    <div>
      {visibleError && <p role='alert'>{visibleError}</p>}
      <button type='button' disabled={retrying} onClick={() => void retry()}>
        {retrying ? 'Đang tải' : 'Thử lại'}
      </button>
      <output>{calls}</output>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<Fixture />);
