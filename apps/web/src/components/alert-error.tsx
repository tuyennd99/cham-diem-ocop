import { AlertCircleIcon } from 'lucide-react';
import { localizeErrorMessage } from '@/lib/api-error';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';

export default function AlertError({
  errors,
  title,
  className,
}: {
  errors: string[];
  title?: string;
  className?: string;
}) {
  const localized = Array.from(new Set(errors.map((error) => localizeErrorMessage(error))));
  return (
    <Alert variant='destructive' className={className}>
      <AlertCircleIcon aria-hidden='true' />
      <AlertTitle>{title || 'Đã xảy ra lỗi.'}</AlertTitle>
      <AlertDescription>
        <ul className='list-inside list-disc text-sm'>
          {localized.map((error) => (
            <li key={error}>{error}</li>
          ))}
        </ul>
      </AlertDescription>
    </Alert>
  );
}
