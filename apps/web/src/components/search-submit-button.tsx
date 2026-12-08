import { Button } from '@/components/ui/button';
import { Spinner } from '@/components/ui/spinner';

export function SearchSubmitButton({ pending, loading }: { pending: boolean; loading: boolean }) {
  return (
    <Button
      type='submit'
      aria-disabled={pending || undefined}
      aria-busy={loading || undefined}
      onClick={(event) => {
        if (pending) event.preventDefault();
      }}
    >
      {loading && <Spinner aria-hidden='true' />}
      Áp dụng
    </Button>
  );
}
