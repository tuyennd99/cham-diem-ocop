import { useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { createRoot } from 'react-dom/client';
import { AppForm, useAppForm } from '../src/components/form';
import { Button } from '../src/components/ui/button';
import '../src/styles.css';

function Fixture() {
  const [pending, setPending] = useState(false);
  const form = useAppForm({ defaultValues: {}, onSubmit: async () => {} });
  function start() {
    setPending(true);
    setTimeout(() => setPending(false), 800);
  }
  return (
    <>
      <Button onClick={start}>Bắt đầu</Button>
      <Button loading={pending}>Tải lại</Button>
      <Button aria-label='Làm mới' size='icon-sm' loading={pending}>
        <RefreshCw aria-hidden='true' />
      </Button>
      <AppForm form={form}>
        <form.SubmitButton loading={pending} busyLabel='Đang lưu…'>
          Lưu
        </form.SubmitButton>
      </AppForm>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Fixture />);
