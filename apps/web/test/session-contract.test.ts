import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { STAFF_PERMISSION, USER_KIND, type StaffRoleSummary } from '@ocop/shared';
import { authApi } from '../src/api/auth';
import baseRequest from '../src/api/base-request';
import { getSession, homeFor, setSession } from '../src/lib/auth';
import { queryClient } from '../src/lib/query-client';
import {
  getSessionScope,
  hasStaffPermission,
  isRegistrantUser,
  isStaffUser,
  normalizeSession,
  parseStoredSession,
} from '../src/lib/session-contract';
import { SESSION_STORAGE_KEY, sessionStore } from '../src/stores/session-store';
import type { Session } from '../src/types/auth';

const viewerRole: StaffRoleSummary = {
  id: 'role-viewer',
  code: 'VIEWER',
  name: 'Chủ trì',
  isSystem: true,
  isActive: true,
  permissions: [
    STAFF_PERMISSION.ADMIN_VIEW,
    STAFF_PERMISSION.PRODUCT_REVIEW,
    STAFF_PERMISSION.JUDGE_ASSIGN,
    STAFF_PERMISSION.RESULT_PUBLISH,
  ],
};

const adminRole: StaffRoleSummary = {
  id: 'role-admin',
  code: 'ADMIN',
  name: 'Quản trị',
  isSystem: true,
  isActive: true,
  permissions: [
    STAFF_PERMISSION.ADMIN_VIEW,
    STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    STAFF_PERMISSION.CATALOG_MANAGE,
    STAFF_PERMISSION.USER_MANAGE,
  ],
};

const judgeRole: StaffRoleSummary = {
  id: 'role-judge',
  code: 'JUDGE',
  name: 'Giám khảo',
  isSystem: true,
  isActive: true,
  permissions: [STAFF_PERMISSION.PRODUCT_SCORE],
};

const viewer: Session = {
  accessToken: 'token',
  user: {
    id: 'viewer-1',
    email: 'viewer@example.test',
    fullName: 'Viewer',
    phone: null,
    kind: USER_KIND.STAFF,
    roles: [viewerRole],
    verified: true,
    staffPermissions: [...viewerRole.permissions],
    organizationUnitId: 'unit-1',
    organizationUnit: { id: 'unit-1', code: 'U1', name: 'Unit 1' },
  },
};

describe('client session permissions', () => {
  it('persists and restores staff roles, permissions, and organization unit', () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
          removeItem: (key: string) => values.delete(key),
        },
      },
    });
    try {
      setSession(viewer);
      assert.deepEqual(parseStoredSession(values.get(SESSION_STORAGE_KEY) ?? null), viewer);
      assert.deepEqual(getSession(), viewer);
    } finally {
      setSession(null);
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });

  it('rejects stale pre-#72 stored sessions missing user.kind or with non-object roles', () => {
    assert.equal(
      normalizeSession({
        accessToken: 'legacy',
        user: {
          id: 'legacy-1',
          email: 'legacy@example.test',
          fullName: 'Legacy User',
          phone: null,
          role: 'VIEWER',
          roles: ['VIEWER'],
          verified: true,
          staffPermissions: ['VIEW'],
          organizationUnitId: null,
          organizationUnit: null,
        },
      }),
      null,
    );
  });

  it('keeps public startup working when localStorage is blocked', async () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        get localStorage() {
          throw new DOMException('Blocked', 'SecurityError');
        },
      },
    });
    try {
      const storeUrl = new URL('../src/stores/session-store.ts', import.meta.url);
      storeUrl.searchParams.set('blocked-storage', '1');
      const freshStore = await import(storeUrl.href);
      assert.equal(freshStore.getSession(), null);
    } finally {
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });

  it('does not let an old /auth/me response overwrite a newer session', async () => {
    const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
    const values = new Map<string, string>();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        localStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
          removeItem: (key: string) => values.delete(key),
        },
      },
    });
    const previousAdapter = baseRequest.defaults.adapter;
    let releaseResponse: () => void = () => {};
    try {
      setSession(viewer);
      baseRequest.defaults.adapter = (config) =>
        new Promise((resolve) => {
          releaseResponse = () =>
            resolve({
              data: { data: { ...viewer.user, fullName: 'Old response' } },
              status: 200,
              statusText: 'OK',
              headers: {},
              config,
            });
        });
      const request = authApi.me();
      await new Promise((resolve) => setImmediate(resolve));
      const newerSession: Session = {
        ...viewer,
        accessToken: 'new-token',
        user: { ...viewer.user, id: 'new-user' },
      };
      setSession(newerSession);
      releaseResponse();
      await request;
      assert.deepEqual(getSession(), newerSession);
    } finally {
      baseRequest.defaults.adapter = previousAdapter;
      try {
        setSession(null);
      } catch {
        /* Restore test globals even when storage is unavailable. */
      }
      if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
      else Reflect.deleteProperty(globalThis, 'window');
    }
  });

  it('routes Chair to /admin/registrations, Admin to /admin/products, Judge to /judge, and Registrant to /my/products', () => {
    assert.equal(homeFor(viewer.user), '/admin/registrations');
    assert.equal(
      homeFor({
        kind: USER_KIND.STAFF,
        roles: [adminRole],
      }),
      '/admin/products',
    );
    assert.equal(
      homeFor({
        kind: USER_KIND.STAFF,
        roles: [judgeRole],
      }),
      '/judge',
    );
    assert.equal(
      homeFor({
        kind: USER_KIND.STAFF,
        roles: [viewerRole, judgeRole],
      }),
      '/judge',
    );
    assert.equal(
      homeFor({
        kind: USER_KIND.STAFF,
        roles: [adminRole, judgeRole],
      }),
      '/admin/products',
    );
    assert.equal(
      homeFor({
        kind: USER_KIND.REGISTRANT,
        roles: [],
        staffPermissions: [STAFF_PERMISSION.USER_MANAGE],
      }),
      '/my/products',
    );
  });

  it('enforces REGISTRANT isolation from staff permissions regardless of stray roles or permissions', () => {
    const regSession = normalizeSession({
      accessToken: 'reg-token',
      user: {
        ...viewer.user,
        kind: USER_KIND.REGISTRANT,
        roles: [adminRole],
        staffPermissions: [STAFF_PERMISSION.USER_MANAGE],
      },
    });
    assert.ok(regSession);
    assert.equal(isRegistrantUser(regSession.user), true);
    assert.equal(isStaffUser(regSession.user), false);
    assert.deepEqual(regSession.user.roles, []);
    assert.deepEqual(regSession.user.staffPermissions, []);
    assert.equal(hasStaffPermission(regSession.user, STAFF_PERMISSION.USER_MANAGE), false);
  });

  it('computes effective permissions from active roles only and clears private data when scopeKey changes', () => {
    const manager: Session = {
      ...viewer,
      user: {
        ...viewer.user,
        kind: USER_KIND.STAFF,
        roles: [adminRole],
        staffPermissions: [...adminRole.permissions],
      },
    };
    const key = ['admin-users', 'owners', { page: 1 }];
    sessionStore.setState({ session: manager });
    queryClient.setQueryData(key, [{ id: 'private-owner' }]);

    // Name-only change preserves scopeKey and cached query data.
    sessionStore.setState({
      session: { ...manager, user: { ...manager.user, fullName: 'Renamed' } },
    });
    assert.deepEqual(queryClient.getQueryData(key), [{ id: 'private-owner' }]);

    // Role change changes scopeKey and clears private query data.
    sessionStore.setState({
      session: {
        ...manager,
        user: {
          ...manager.user,
          roles: [viewerRole],
          staffPermissions: [...viewerRole.permissions],
        },
      },
    });
    assert.notEqual(getSessionScope(manager), getSessionScope(sessionStore.getState().session));
    assert.equal(queryClient.getQueryData(key), undefined);
    sessionStore.setState({ session: null });
  });
});
