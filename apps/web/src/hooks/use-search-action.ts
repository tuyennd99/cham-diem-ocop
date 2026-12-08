import { useEffect, useRef, useState } from 'react';

function searchKey(value: object) {
  return JSON.stringify(
    Object.entries(value)
      .filter(([, item]) => item !== undefined)
      .sort(([left], [right]) => left.localeCompare(right)),
  );
}

export function useSearchAction<T extends object>(
  current: T,
  fetching: boolean,
  apply: (next: T) => void | Promise<void>,
  normalize: (next: Record<string, unknown>) => T = (next) => next as T,
) {
  const [action, setAction] = useState<{
    key: string;
    originKey: string;
    navigationComplete: boolean;
  } | null>(null);
  const pending = useRef(false);
  const currentKey = searchKey(normalize(current as Record<string, unknown>));

  useEffect(() => {
    if (
      action &&
      ((currentKey !== action.originKey && currentKey !== action.key) ||
        (action.navigationComplete && (action.key !== currentKey || !fetching)))
    ) {
      pending.current = false;
      setAction(null);
    }
  }, [action, currentKey, fetching]);

  function submit(next: T) {
    if (pending.current) return;
    const key = searchKey(normalize(next as Record<string, unknown>));
    if (key === currentKey) return apply(next);
    const entry = { key, originKey: currentKey, navigationComplete: false };
    pending.current = true;
    setAction(entry);
    try {
      const navigation = apply(next);
      void Promise.resolve(navigation).then(
        () => setAction((value) => (value === entry ? { ...entry, navigationComplete: true } : value)),
        () => {
          pending.current = false;
          setAction((value) => (value === entry ? null : value));
        },
      );
      return navigation;
    } catch (error) {
      pending.current = false;
      setAction(null);
      throw error;
    }
  }

  return {
    submit,
    pending: Boolean(action),
    loading: Boolean(action?.navigationComplete && action.key === currentKey && fetching),
  };
}
