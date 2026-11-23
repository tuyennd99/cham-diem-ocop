import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { LEGACY_STAFF_PERMISSION as STAFF_PERMISSION } from '@ocop/shared';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { Tooltip } from 'radix-ui';
import { ADMIN_SIDEBAR_COLLAPSED_STORAGE_KEY } from '../constants/auth';
import { homeFor, setSession, useSession } from '../lib/auth';
import { hasStaffPermission } from '../lib/session-contract';
import { WorkspaceSidebar } from './workspace/WorkspaceSidebar';
import { WorkspaceTopbar } from './workspace/WorkspaceTopbar';

export function AppLayout({ children }: { children: ReactNode }) {
  const navigate = useNavigate();
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem(ADMIN_SIDEBAR_COLLAPSED_STORAGE_KEY) === 'true';
    }
    return false;
  });
  const session = useSession();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const density = pathname.startsWith('/admin')
    ? 'compact'
    : pathname.startsWith('/my')
      ? 'comfortable'
      : undefined;
  const role = session?.user.role;
  const permissions = session?.user.staffPermissions ?? [];
  const canView = hasStaffPermission(session?.user, STAFF_PERMISSION.VIEW);
  const canManage = hasStaffPermission(session?.user, STAFF_PERMISSION.MANAGE);
  const canScore = hasStaffPermission(session?.user, STAFF_PERMISSION.SCORE);
  const homePath = role ? homeFor(role, permissions) : '/';

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        localStorage.setItem(ADMIN_SIDEBAR_COLLAPSED_STORAGE_KEY, String(next));
      }
      return next;
    });
  }, []);

  const handleLogout = useCallback(() => {
    setSession(null);
    void navigate({ to: '/login' });
  }, [navigate]);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (density) {
      document.documentElement.dataset.density = density;
    } else {
      delete document.documentElement.dataset.density;
    }
    return () => {
      delete document.documentElement.dataset.density;
    };
  }, [density]);

  return (
    <Tooltip.Provider delayDuration={200}>
      <div
        className='application-shell'
        data-admin-ui='true'
        data-density={density}
        data-sidebar-collapsed={sidebarCollapsed ? 'true' : undefined}
      >
        <WorkspaceSidebar
          homePath={homePath}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleSidebar}
          role={role}
          canView={canView}
          canManage={canManage}
          canScore={canScore}
          onLogout={handleLogout}
        />
        <div className='application-main'>
          <WorkspaceTopbar
            fullName={session?.user.fullName}
            email={session?.user.email}
            role={role}
            canView={canView}
            canManage={canManage}
            canScore={canScore}
            onLogout={handleLogout}
          />
          <main className='application-content' id='content'>
            {children}
          </main>
        </div>
      </div>
    </Tooltip.Provider>
  );
}
