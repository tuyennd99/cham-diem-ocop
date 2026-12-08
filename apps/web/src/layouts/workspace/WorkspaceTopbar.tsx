import { memo, useCallback, useState } from 'react';
import type { AccessProfile } from '@ocop/shared';
import { Link } from '@tanstack/react-router';
import { Menu } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { WorkspaceNav } from './WorkspaceNav';

export interface WorkspaceTopbarProps {
  fullName?: string;
  email?: string;
  access: AccessProfile;
  onLogout: () => void;
}

export const WorkspaceTopbar = memo(function WorkspaceTopbar({
  fullName,
  email,
  access,
  onLogout,
}: WorkspaceTopbarProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const closeMobileMenu = useCallback(() => {
    setMobileMenuOpen(false);
  }, []);

  const handleMobileLogout = useCallback(() => {
    setMobileMenuOpen(false);
    onLogout();
  }, [onLogout]);

  return (
    <header className='application-topbar'>
      <div className='application-topbar-lead'>
        <Button
          type='button'
          variant='secondary'
          className='admin-mobile-menu-trigger'
          onClick={() => setMobileMenuOpen(true)}
        >
          <Menu className='size-4' aria-hidden='true' />
          <span>Điều hướng</span>
        </Button>
        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent
            side='left'
            className='admin-dialog admin-mobile-nav-dialog w-72'
            data-admin-ui='true'
          >
            <SheetHeader>
              <SheetTitle>Điều hướng</SheetTitle>
              <SheetDescription>
                Chọn phân hệ làm việc trong hệ thống đánh giá OCOP.
              </SheetDescription>
            </SheetHeader>
            <SheetBody>
              <nav aria-label='Điều hướng di động'>
                <WorkspaceNav
                  access={access}
                  tooltipEnabled={false}
                  onNavigate={closeMobileMenu}
                  onLogout={handleMobileLogout}
                />
              </nav>
            </SheetBody>
          </SheetContent>
        </Sheet>
        <div className='flex min-w-0 flex-wrap items-center gap-x-3 gap-y-0.5'>
          <span className='text-fg hidden text-sm font-semibold md:inline'>
            Hệ thống chấm điểm sản phẩm OCOP tỉnh Cao Bằng
          </span>
          <span className='text-border hidden md:inline' aria-hidden='true'>
            |
          </span>
          <span className='application-user-summary'>
            <strong className='application-user-name'>{fullName}</strong>
            {email && <span className='application-user-email'> · {email}</span>}
          </span>
        </div>
      </div>
      <div className='application-topbar-actions'>
        <Link to='/'>Trang công khai</Link>
        <Button type='button' variant='ghost' size='sm' onClick={onLogout}>
          Đăng xuất
        </Button>
      </div>
    </header>
  );
});
