import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  STAFF_PERMISSION,
  USER_KIND,
  type StaffPermission,
} from '@ocop/shared';
import { AdminProductsController } from '../controllers/admin-products.controller';
import { MyProductsController } from '../controllers/my-products.controller';
import { RoleGuard } from '../guards/role.guard';
import type { AdminScoringRepository } from '../repositories/admin/admin-scoring.repository';
import type { AuthenticatedPrincipal } from '../types/auth';
import { PrintDataService } from './print-data.service';

function makePrincipal(
  kind: (typeof USER_KIND)[keyof typeof USER_KIND],
  permissions: StaffPermission[],
  sub = 'user-1',
): AuthenticatedPrincipal {
  return {
    sub,
    email: 'user@example.com',
    kind,
    tokenVersion: 0,
    organizationUnitId: null,
    organizationUnit: null,
    staffPermissions: permissions,
    roles:
      kind === USER_KIND.STAFF
        ? [
            {
              id: 'role-custom',
              code: 'CUSTOM',
              name: 'Custom',
              isSystem: false,
              isActive: true,
              permissions,
            },
          ]
        : [],
  };
}

describe('PrintDataService', () => {
  function createHarness() {
    const scoring = {
      findProductRegistrationPrintData: jest.fn(),
      findProductResultsPrintData: jest.fn(),
      findProductBlankCriteriaPrintData: jest.fn(),
      findCriteriaSetPrintData: jest.fn(),
      findEvaluationPrintData: jest.fn(),
    };
    const service = new PrintDataService(
      scoring as unknown as AdminScoringRepository,
    );
    return { service, scoring };
  }

  it('serves registrant registration and results print data and throws 404 when missing', async () => {
    const { service, scoring } = createHarness();
    scoring.findProductRegistrationPrintData.mockResolvedValueOnce({
      kind: 'REGISTRATION',
    });
    scoring.findProductResultsPrintData.mockResolvedValueOnce({
      kind: 'PRODUCT_RESULTS',
    });

    await expect(
      service.myProductRegistrationPrintData('prod-1', 'owner-1'),
    ).resolves.toEqual({ kind: 'REGISTRATION' });
    expect(scoring.findProductRegistrationPrintData).toHaveBeenCalledWith(
      'prod-1',
      { canManage: false, canView: false, registrantId: 'owner-1' },
    );

    await expect(
      service.myProductResultsPrintData('prod-1', 'owner-1'),
    ).resolves.toEqual({ kind: 'PRODUCT_RESULTS' });
    expect(scoring.findProductResultsPrintData).toHaveBeenCalledWith('prod-1', {
      canManage: false,
      canView: false,
      registrantId: 'owner-1',
    });

    scoring.findProductRegistrationPrintData.mockResolvedValueOnce(null);
    await expect(
      service.myProductRegistrationPrintData('missing', 'owner-1'),
    ).rejects.toThrow(NotFoundException);

    scoring.findProductResultsPrintData.mockResolvedValueOnce(null);
    await expect(
      service.myProductResultsPrintData('missing', 'owner-1'),
    ).rejects.toThrow(NotFoundException);
  });

  it('enforces staff scoring access and 404 on criteria set and evaluation print data', async () => {
    const { service, scoring } = createHarness();
    const scorer = makePrincipal(
      USER_KIND.STAFF,
      [STAFF_PERMISSION.PRODUCT_SCORE],
      'judge-1',
    );
    const viewer = makePrincipal(
      USER_KIND.STAFF,
      [STAFF_PERMISSION.ADMIN_VIEW],
      'viewer-1',
    );
    const registrant = makePrincipal(USER_KIND.REGISTRANT, [], 'reg-1');
    const unauthorizedStaff = makePrincipal(
      USER_KIND.STAFF,
      [STAFF_PERMISSION.USER_MANAGE],
      'user-mgr',
    );

    scoring.findCriteriaSetPrintData.mockResolvedValueOnce({
      kind: 'BLANK_CRITERIA',
    });
    await expect(
      service.getCriteriaSetPrintData('set-1', scorer),
    ).resolves.toEqual({ kind: 'BLANK_CRITERIA' });
    expect(scoring.findCriteriaSetPrintData).toHaveBeenCalledWith('set-1', {
      canViewAll: false,
      scorerUserId: 'judge-1',
    });

    scoring.findEvaluationPrintData.mockResolvedValueOnce({
      kind: 'EVALUATION',
    });
    await expect(
      service.getEvaluationPrintData('eval-1', viewer),
    ).resolves.toEqual({ kind: 'EVALUATION' });
    expect(scoring.findEvaluationPrintData).toHaveBeenCalledWith('eval-1', {
      canManage: false,
      canView: true,
      canScore: false,
      scorerUserId: 'viewer-1',
    });

    await expect(
      service.getCriteriaSetPrintData('set-1', registrant),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.getEvaluationPrintData('eval-1', unauthorizedStaff),
    ).rejects.toThrow(ForbiddenException);

    scoring.findCriteriaSetPrintData.mockResolvedValueOnce(null);
    await expect(
      service.getCriteriaSetPrintData('missing', viewer),
    ).rejects.toThrow(NotFoundException);

    scoring.findEvaluationPrintData.mockResolvedValueOnce(null);
    await expect(
      service.getEvaluationPrintData('missing', viewer),
    ).rejects.toThrow(NotFoundException);
  });

  it('enforces manage/view staff access and 404 on admin product registration and results print data', async () => {
    const { service, scoring } = createHarness();
    const manager = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    ]);
    const viewer = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.ADMIN_VIEW,
    ]);
    const scorerOnly = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.PRODUCT_SCORE,
    ]);
    const registrant = makePrincipal(USER_KIND.REGISTRANT, []);

    scoring.findProductRegistrationPrintData.mockResolvedValueOnce({
      kind: 'REGISTRATION',
    });
    await expect(
      service.productRegistrationPrintData('prod-1', manager),
    ).resolves.toEqual({ kind: 'REGISTRATION' });
    expect(scoring.findProductRegistrationPrintData).toHaveBeenCalledWith(
      'prod-1',
      { canManage: true, canView: false },
    );

    scoring.findProductResultsPrintData.mockResolvedValueOnce({
      kind: 'PRODUCT_RESULTS',
    });
    await expect(
      service.productResultsPrintData('prod-1', viewer),
    ).resolves.toEqual({ kind: 'PRODUCT_RESULTS' });
    expect(scoring.findProductResultsPrintData).toHaveBeenCalledWith('prod-1', {
      canManage: false,
      canView: true,
    });

    await expect(
      service.productRegistrationPrintData('prod-1', scorerOnly),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.productResultsPrintData('prod-1', registrant),
    ).rejects.toThrow(ForbiddenException);

    scoring.findProductRegistrationPrintData.mockResolvedValueOnce(null);
    await expect(
      service.productRegistrationPrintData('missing', viewer),
    ).rejects.toThrow(NotFoundException);

    scoring.findProductResultsPrintData.mockResolvedValueOnce(null);
    await expect(
      service.productResultsPrintData('missing', manager),
    ).rejects.toThrow(NotFoundException);
  });

  it('scopes product blank criteria print data strictly to owner or staff viewer/manager and never exposes evaluation data', async () => {
    const { service, scoring } = createHarness();
    const manager = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    ]);
    const viewer = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.ADMIN_VIEW,
    ]);
    const scorerOnly = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.PRODUCT_SCORE,
    ]);
    const registrant = makePrincipal(USER_KIND.REGISTRANT, [], 'owner-1');

    const blankPayload = {
      kind: 'BLANK_CRITERIA',
      criteriaSet: { id: 'cs-1', categoryId: 'fresh-produce' },
      product: { id: 'prod-1', name: 'Cam sành', categoryId: 'fresh-produce' },
    };
    scoring.findProductBlankCriteriaPrintData.mockResolvedValueOnce(
      blankPayload,
    );

    const mine = await service.myProductCriteriaPrintData('prod-1', 'owner-1');
    expect(mine).toEqual(blankPayload);
    expect(mine).not.toHaveProperty('judge');
    expect(mine).not.toHaveProperty('total');
    expect(scoring.findProductBlankCriteriaPrintData).toHaveBeenCalledWith(
      'prod-1',
      { canManage: false, canView: false, registrantId: 'owner-1' },
    );

    scoring.findProductBlankCriteriaPrintData.mockResolvedValueOnce(null);
    await expect(
      service.myProductCriteriaPrintData('other-owner-prod', 'owner-1'),
    ).rejects.toThrow(NotFoundException);

    scoring.findProductBlankCriteriaPrintData.mockResolvedValueOnce(
      blankPayload,
    );
    await expect(
      service.productCriteriaPrintData('prod-1', viewer),
    ).resolves.toEqual(blankPayload);
    expect(scoring.findProductBlankCriteriaPrintData).toHaveBeenLastCalledWith(
      'prod-1',
      { canManage: false, canView: true },
    );

    scoring.findProductBlankCriteriaPrintData.mockResolvedValueOnce(
      blankPayload,
    );
    await expect(
      service.productCriteriaPrintData('prod-1', manager),
    ).resolves.toEqual(blankPayload);
    expect(scoring.findProductBlankCriteriaPrintData).toHaveBeenLastCalledWith(
      'prod-1',
      { canManage: true, canView: false },
    );

    await expect(
      service.productCriteriaPrintData('prod-1', scorerOnly),
    ).rejects.toThrow(ForbiddenException);
    await expect(
      service.productCriteriaPrintData('prod-1', registrant),
    ).rejects.toThrow(ForbiddenException);
  });

  it('configures controller guards so REGISTRANT accesses /my/products/:id/criteria/print-data and STAFF VIEW/MANAGER accesses /admin/products/:id/criteria/print-data', () => {
    const guard = new RoleGuard(new Reflector());
    const myCtx = (user: AuthenticatedPrincipal) =>
      ({
        getHandler: () =>
          Reflect.get(
            MyProductsController.prototype,
            'criteriaPrintData',
          ) as object,
        getClass: () => MyProductsController,
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      }) as never;
    const adminCtx = (user: AuthenticatedPrincipal) =>
      ({
        getHandler: () =>
          Reflect.get(
            AdminProductsController.prototype,
            'criteriaPrintData',
          ) as object,
        getClass: () => AdminProductsController,
        switchToHttp: () => ({ getRequest: () => ({ user }) }),
      }) as never;

    const owner = makePrincipal(USER_KIND.REGISTRANT, [], 'owner-1');
    const chairOnly = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.ADMIN_VIEW,
    ]);
    const managerOnly = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.PRODUCT_WRITE_ON_BEHALF,
    ]);
    const judgeOnly = makePrincipal(USER_KIND.STAFF, [
      STAFF_PERMISSION.PRODUCT_SCORE,
    ]);

    expect(guard.canActivate(myCtx(owner))).toBe(true);
    expect(() => guard.canActivate(myCtx(chairOnly))).toThrow(
      ForbiddenException,
    );
    expect(guard.canActivate(adminCtx(chairOnly))).toBe(true);
    expect(guard.canActivate(adminCtx(managerOnly))).toBe(true);
    expect(() => guard.canActivate(adminCtx(judgeOnly))).toThrow(
      ForbiddenException,
    );
    expect(() => guard.canActivate(adminCtx(owner))).toThrow(
      ForbiddenException,
    );
  });
});
