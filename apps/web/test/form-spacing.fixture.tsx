import { createRoot } from 'react-dom/client';
import { FormFieldLayout } from '../src/components/form/form-field-layout';
import '../src/styles.css';

function Field({ id, error = '' }: { id: string; error?: string }) {
  return (
    <FormFieldLayout id={id} label={id} error={error}>
      <input id={id} />
    </FormFieldLayout>
  );
}

createRoot(document.getElementById('root')!).render(
  <div data-admin-ui='true'>
    <div id='account' className='admin-form account-form'>
      <Field id='name' />
      <div id='status'>Đang hoạt động</div>
      <Field id='reason' error='Lý do bắt buộc' />
      <div id='after-reason'>Tiếp theo</div>
    </div>
    <form id='settings' className='form-stack grid gap-4'>
      <Field id='entity' />
      <div id='after-entity'>Tiếp theo</div>
    </form>
    <div id='columns' className='grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-2'>
      <Field id='left' error='Lỗi' />
      <Field id='right' />
    </div>
  </div>,
);
