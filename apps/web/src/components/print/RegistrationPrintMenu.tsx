import { Link } from '@tanstack/react-router';
import { ChevronDown, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { REGISTRATION_PRINT_FORM, type RegistrationPrintForm } from '../../constants/consts';
import type { AdminProductSearch, RegistrationPrintSearch } from '../../lib/admin-search';

function buildFormSearch(
  search: AdminProductSearch | undefined,
  form: RegistrationPrintForm,
): RegistrationPrintSearch {
  const base = search ?? {};
  return form === REGISTRATION_PRINT_FORM.MAU_01 ? base : { ...base, form };
}

export function RegistrationPrintMenu({
  productId,
  search,
}: {
  productId: string;
  search?: AdminProductSearch;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type='button' variant='outline'>
          <Printer className='size-4' aria-hidden='true' />
          <span>In hồ sơ</span>
          <ChevronDown className='size-4' aria-hidden='true' />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align='end' className='w-auto min-w-64'>
        <DropdownMenuItem asChild>
          <Link
            to='/print/products/$id/registration'
            params={{ id: productId }}
            search={buildFormSearch(search, REGISTRATION_PRINT_FORM.MAU_01)}
          >
            Mẫu số 01 — Phiếu đăng ký
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            to='/print/products/$id/registration'
            params={{ id: productId }}
            search={buildFormSearch(search, REGISTRATION_PRINT_FORM.MAU_02)}
          >
            Mẫu số 02 — Báo cáo tự đánh giá
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link
            to='/print/products/$id/registration'
            params={{ id: productId }}
            search={buildFormSearch(search, REGISTRATION_PRINT_FORM.MAU_03)}
          >
            Mẫu số 03 — Báo cáo đánh giá cấp xã
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to='/print/products/$id/criteria' params={{ id: productId }} search={search}>
            Phiếu tiêu chí trắng
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
