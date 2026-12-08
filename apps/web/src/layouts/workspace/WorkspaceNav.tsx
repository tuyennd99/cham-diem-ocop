import { memo } from 'react';
import type { ReactElement } from 'react';
import { STAFF_PERMISSION, type AccessProfile } from '@ocop/shared';
import { Link, useLocation } from '@tanstack/react-router';
import {
  BarChart3,
  Building2,
  ClipboardCheck,
  FileSpreadsheet,
  FileText,
  FolderTree,
  Globe,
  LayoutDashboard,
  LogOut,
  Package,
  ShieldCheck,
  UserCog,
  Users,
} from 'lucide-react';
import { Tooltip } from 'radix-ui';

export function NavItemTooltip({
  label,
  enabled,
  children,
}: {
  label: string;
  enabled: boolean;
  children: ReactElement;
}) {
  if (!enabled) return children;
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className='admin-nav-tooltip' side='right' sideOffset={8}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

export interface WorkspaceNavProps {
  access: AccessProfile;
  tooltipEnabled: boolean;
  onNavigate?: () => void;
  onLogout: () => void;
}

export const WorkspaceNav = memo(function WorkspaceNav({
  access,
  tooltipEnabled,
  onNavigate,
  onLogout,
}: WorkspaceNavProps) {
  const pathname = useLocation({ select: (location) => location.pathname });
  const canView = access.can(STAFF_PERMISSION.ADMIN_VIEW);
  const canScore = access.can(STAFF_PERMISSION.PRODUCT_SCORE);
  const canManageUsers = access.can(STAFF_PERMISSION.USER_MANAGE);
  const canSeeProductsNav = access.canAny([
    STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    STAFF_PERMISSION.USER_MANAGE,
    STAFF_PERMISSION.CATALOG_MANAGE,
  ]);

  const registrationsNavLabel = canSeeProductsNav
    ? 'Danh sách phiếu chờ đánh giá'
    : 'Duyệt phiếu đăng ký sản phẩm';

  return (
    <div className='admin-nav-groups'>
      {access.isRegistrant && (
        <div className='admin-nav-group'>
          <span className='admin-nav-group-label'>Người đăng ký</span>
          <NavItemTooltip label='Hồ sơ của tôi' enabled={tooltipEnabled}>
            <Link
              to='/my/products'
              title='Hồ sơ của tôi'
              activeOptions={{ exact: pathname === '/my/products/new', includeSearch: false }}
              onClick={onNavigate}
            >
              <Package className='size-4' aria-hidden='true' />
              <span>Hồ sơ của tôi</span>
            </Link>
          </NavItemTooltip>
          <NavItemTooltip label='Tạo phiếu đăng ký sản phẩm' enabled={tooltipEnabled}>
            <Link to='/my/products/new' title='Tạo phiếu đăng ký sản phẩm' onClick={onNavigate}>
              <FileText className='size-4' aria-hidden='true' />
              <span>Tạo phiếu đăng ký sản phẩm</span>
            </Link>
          </NavItemTooltip>
          <NavItemTooltip label='Cấu hình chung' enabled={tooltipEnabled}>
            <Link to='/my/settings' title='Cấu hình chung' onClick={onNavigate}>
              <Building2 className='size-4' aria-hidden='true' />
              <span>Cấu hình chung</span>
            </Link>
          </NavItemTooltip>
        </div>
      )}
      {canView && (
        <div className='admin-nav-group'>
          <span className='admin-nav-group-label'>Làm việc</span>
          <NavItemTooltip label='Tổng quan' enabled={tooltipEnabled}>
            <Link
              to='/admin'
              title='Tổng quan'
              activeOptions={{ exact: true, includeSearch: false }}
              onClick={onNavigate}
            >
              <LayoutDashboard className='size-4' aria-hidden='true' />
              <span>Tổng quan</span>
            </Link>
          </NavItemTooltip>
          <NavItemTooltip label='Danh mục sản phẩm' enabled={tooltipEnabled}>
            <Link to='/admin/product-groups' title='Danh mục sản phẩm' onClick={onNavigate}>
              <FolderTree className='size-4' aria-hidden='true' />
              <span>Danh mục sản phẩm</span>
            </Link>
          </NavItemTooltip>
          {canSeeProductsNav && (
            <NavItemTooltip label='Sản phẩm' enabled={tooltipEnabled}>
              <Link to='/admin/products' title='Sản phẩm' onClick={onNavigate}>
                <Package className='size-4' aria-hidden='true' />
                <span>Sản phẩm</span>
              </Link>
            </NavItemTooltip>
          )}
          <NavItemTooltip label={registrationsNavLabel} enabled={tooltipEnabled}>
            <Link to='/admin/registrations' title={registrationsNavLabel} onClick={onNavigate}>
              <FileText className='size-4' aria-hidden='true' />
              <span>{registrationsNavLabel}</span>
            </Link>
          </NavItemTooltip>
        </div>
      )}
      {(canView || canScore) && (
        <div className='admin-nav-group'>
          <span className='admin-nav-group-label'>Đánh giá</span>
          <NavItemTooltip label='Danh sách phiếu đã đánh giá' enabled={tooltipEnabled}>
            <Link
              to='/admin/scoring-forms'
              title='Danh sách phiếu đã đánh giá'
              onClick={onNavigate}
            >
              <ClipboardCheck className='size-4' aria-hidden='true' />
              <span>Danh sách phiếu đã đánh giá</span>
            </Link>
          </NavItemTooltip>
          {canView && (
            <NavItemTooltip label='Báo cáo thống kê' enabled={tooltipEnabled}>
              <Link to='/admin/reports' title='Báo cáo thống kê' onClick={onNavigate}>
                <BarChart3 className='size-4' aria-hidden='true' />
                <span>Báo cáo thống kê</span>
              </Link>
            </NavItemTooltip>
          )}
          {canScore && (
            <NavItemTooltip label='Danh sách hồ sơ được phân công' enabled={tooltipEnabled}>
              <Link to='/judge' title='Danh sách hồ sơ được phân công' onClick={onNavigate}>
                <FileSpreadsheet className='size-4' aria-hidden='true' />
                <span>Danh sách hồ sơ được phân công</span>
              </Link>
            </NavItemTooltip>
          )}
        </div>
      )}
      {canManageUsers && (
        <div className='admin-nav-group'>
          <span className='admin-nav-group-label'>Quản trị</span>
          <NavItemTooltip label='Người dùng' enabled={tooltipEnabled}>
            <Link
              to='/admin/users'
              title='Người dùng'
              search={{ permission: undefined, roleId: undefined }}
              activeOptions={{ includeSearch: false }}
              onClick={onNavigate}
            >
              <Users className='size-4' aria-hidden='true' />
              <span>Người dùng</span>
            </Link>
          </NavItemTooltip>
          <NavItemTooltip label='Vai trò' enabled={tooltipEnabled}>
            <Link to='/admin/roles' title='Vai trò' onClick={onNavigate}>
              <ShieldCheck className='size-4' aria-hidden='true' />
              <span>Vai trò</span>
            </Link>
          </NavItemTooltip>
          <NavItemTooltip label='Đơn vị' enabled={tooltipEnabled}>
            <Link to='/admin/units' title='Đơn vị' onClick={onNavigate}>
              <Building2 className='size-4' aria-hidden='true' />
              <span>Đơn vị</span>
            </Link>
          </NavItemTooltip>
        </div>
      )}
      <div className='admin-nav-group'>
        <span className='admin-nav-group-label'>Tài khoản</span>
        <NavItemTooltip label='Tài khoản' enabled={tooltipEnabled}>
          <Link to='/account' title='Tài khoản' onClick={onNavigate}>
            <UserCog className='size-4' aria-hidden='true' />
            <span>Tài khoản</span>
          </Link>
        </NavItemTooltip>
        <NavItemTooltip label='Trang công khai' enabled={tooltipEnabled}>
          <Link to='/' title='Trang công khai' onClick={onNavigate}>
            <Globe className='size-4' aria-hidden='true' />
            <span>Trang công khai</span>
          </Link>
        </NavItemTooltip>
        <NavItemTooltip label='Đăng xuất' enabled={tooltipEnabled}>
          <button type='button' className='admin-nav-logout' title='Đăng xuất' onClick={onLogout}>
            <LogOut className='size-4' aria-hidden='true' />
            <span>Đăng xuất</span>
          </button>
        </NavItemTooltip>
      </div>
    </div>
  );
});
