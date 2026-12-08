import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { AdminProductSearch } from '../../lib/admin-search';

export function PrintPageToolbar({
  backTo,
  backSearch,
  backLabel = 'Quay lại',
  title,
  children,
  printAction,
}: {
  backTo: string;
  backSearch?: AdminProductSearch;
  backLabel?: string;
  title: string;
  children?: ReactNode;
  printAction?: ReactNode;
}) {
  return (
    <div className='print-toolbar no-print' role='region' aria-label='Thanh công cụ in A4'>
      <Button asChild variant='secondary'>
        <Link to={backTo} search={backSearch}>
          <ArrowLeft size={16} aria-hidden='true' />
          {backLabel}
        </Link>
      </Button>
      <strong className='print-toolbar-title'>{title}</strong>
      <div className='print-toolbar-actions'>
        {children}
        {printAction !== undefined ? (
          printAction
        ) : (
          <Button type='button' onClick={() => window.print()}>
            In / Lưu PDF (A4)
          </Button>
        )}
      </div>
    </div>
  );
}
