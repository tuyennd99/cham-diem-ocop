import { useCallback, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { accessOf } from '@ocop/shared';
import { useNavigate, useRouterState } from '@tanstack/react-router';
import { Tooltip } from 'radix-ui';
import { ADMIN_SIDEBAR_COLLAPSED_STORAGE_KEY } from '../constants/auth';
import { setSession, useSession } from '../lib/auth';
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
  const access = accessOf(session?.user);
  const homePath = access.homePath;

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
          access={access}
          onLogout={handleLogout}
        />
        <div className='application-main'>
          <WorkspaceTopbar
            fullName={session?.user.fullName}
            email={session?.user.email}
            access={access}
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
