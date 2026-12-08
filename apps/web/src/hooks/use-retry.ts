import { useRef, useState } from 'react';

export function useRetry(error: string, action: () => Promise<unknown>) {
  const [retrying, setRetrying] = useState(false);
  const previousError = useRef('');
  const pending = useRef(false);

  async function retry() {
    if (pending.current) return;
    pending.current = true;
    previousError.current = error;
    setRetrying(true);
    try {
      await action();
    } finally {
      pending.current = false;
      setRetrying(false);
    }
  }

  return { error: error || (retrying ? previousError.current : ''), retrying, retry };
}
