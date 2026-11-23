import { JwtService } from '@nestjs/jwt';
import { Prisma, Role, UserKind } from '@prisma/client';
import { STAFF_PERMISSION, USER_KIND } from '@ocop/shared';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { JWT_AUDIENCE, JWT_ISSUER } from '../src/constants/auth';
import { AdminRepository } from '../src/repositories/admin.repository';
import { PrismaService } from '../src/prisma/prisma.service';
import { databaseObject } from '../src/prisma/sql';
import { apiRequest, withTestApp } from './support/db-app';

const password = 'StaffPassword1!';

async function staff(
  prisma: PrismaService,
  roleIds: string[],
  overrides: {
    kind?: UserKind;
    verified?: boolean;
    isActive?: boolean;
    organizationUnitId?: string | null;
  } = {},
) {
  const kind = overrides.kind ?? UserKind.STAFF;
  const legacyRole = roleIds.includes('role-admin')
    ? Role.ADMIN
    : roleIds.includes('role-judge')
      ? Role.JUDGE
      : kind === UserKind.REGISTRANT
        ? Role.REGISTRANT
        : Role.VIEWER;
  return prisma.user.create({
    data: {
      email: `${randomUUID()}@example.invalid`,
      password: await bcrypt.hash(password, 4),
      fullName: 'Staff fixture',
      verified: overrides.verified ?? true,
      isActive: overrides.isActive ?? true,
      kind,
      role: legacyRole,
      organizationUnitId: overrides.organizationUnitId ?? null,
      ...(roleIds.length > 0
        ? { userRoles: { create: roleIds.map((roleId) => ({ roleId })) } }
        : {}),
    },
  });
}

function bearer(token: string) {
  return {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
  };
}

function token(
  jwt: JwtService,
  user: { id: string; email: string; kind: UserKind; tokenVersion: number },
  extra = {},
) {
  return jwt.signAsync(
    {
      sub: user.id,
      email: user.email,
      kind: user.kind,
      tokenVersion: user.tokenVersion,
      ...extra,
    },
    {
      secret: process.env.JWT_SECRET,
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
      expiresIn: 3600,
    },
  );
}

const access = (
  roleIds: string[],
  organizationUnitId: string | null = null,
  isActive = true,
) => ({
  roleIds,
  organizationUnitId,
  isActive,
  reason: 'Access review',
});

describe('H3 database permissions and staff access (#72)', () => {
  it('enforces USR-01..03 on reads, writes, current assignments and private files', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const jwt = app.get(JwtService);
      const [manager, viewer, scorer, combined, viewScore, registrant] =
        await Promise.all([
          staff(prisma, ['role-admin']),
          staff(prisma, ['role-viewer']),
          staff(prisma, ['role-judge']),
          staff(prisma, ['role-admin', 'role-judge']),
          staff(prisma, ['role-viewer', 'role-judge']),
          staff(prisma, [], { kind: UserKind.REGISTRANT }),
        ]);
      const [category, otherCategory] = await prisma.productCategory.findMany({
        take: 2,
        orderBy: { id: 'asc' },
      });
      const product = await prisma.product.create({
        data: {
          registrantId: registrant.id,
          categoryId: category.id,
          name: 'Submitted',
          formData: {},
          status: 'SUBMITTED',
        },
      });
      const outside = await prisma.product.create({
        data: {
          registrantId: registrant.id,
          categoryId: otherCategory.id,
          name: 'Outside',
          formData: {},
          status: 'SUBMITTED',
        },
      });
      const draft = await prisma.product.create({
        data: {
          registrantId: registrant.id,
          categoryId: category.id,
          name: 'Private draft',
          formData: {},
        },
      });
      await prisma.judgeAssignment.createMany({
        data: [scorer, combined, viewScore].map(({ id }) => ({
          judgeId: id,
          categoryId: category.id,
          criterionIds: [],
        })),
      });
      const draftEvaluation = await prisma.evaluation.create({
        data: { productId: product.id, judgeId: scorer.id },
      });
      const submitted = await prisma.evaluation.create({
        data: {
          productId: product.id,
          judgeId: combined.id,
          status: 'SUBMITTED',
          total: 0,
        },
      });
      const fileKey = randomUUID();
      writeFileSync(join(process.env.STORAGE_PATH!, fileKey), 'staff evidence');
      const attachment = await prisma.attachment.create({
        data: {
          productId: product.id,
          filePath: fileKey,
          fileName: 'Evidence.pdf',
          type: 'EVIDENCE',
        },
      });
      const [
        manageToken,
        viewToken,
        scoreToken,
        combinedToken,
        viewScoreToken,
        registrantToken,
      ] = await Promise.all(
        [manager, viewer, scorer, combined, viewScore, registrant].map((user) =>
          token(jwt, user),
        ),
      );
      const request = (
        auth: string,
        path: string,
        method = 'GET',
        body?: unknown,
      ) =>
        apiRequest<any>(baseUrl, path, {
          method,
          headers: bearer(auth),
          ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });

      expect((await request(manageToken, '/admin/dashboard')).status).toBe(200);
      expect(
        (
          await request(
            manageToken,
            `/judge/products/${product.id}/evaluation`,
            'PUT',
            { scores: [] },
          )
        ).status,
      ).toBe(403);
      for (const auth of [viewToken, scoreToken]) {
        expect((await request(auth, '/admin/judges')).status).toBe(403);
        expect((await request(auth, '/admin/judges', 'POST', {})).status).toBe(
          403,
        );
        expect(
          (
            await request(auth, '/admin/assignments', 'PUT', {
              assignments: [],
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await request(
              auth,
              `/admin/users/${scorer.id}/staff-access`,
              'PUT',
              access(['role-viewer']),
            )
          ).status,
        ).toBe(403);
      }
      expect((await request(viewToken, '/admin/dashboard')).status).toBe(200);
      expect((await request(viewToken, '/admin/assignments')).status).toBe(200);
      expect(
        (
          await request(
            viewToken,
            `/judge/products/${product.id}/evaluation`,
            'PUT',
            { scores: [] },
          )
        ).status,
      ).toBe(403);
      const listed = await request(viewToken, '/admin/products');
      expect(listed.status).toBe(200);
      expect(listed.body.data.map((item: any) => item.id)).not.toContain(
        draft.id,
      );
      expect(
        listed.body.data.find((item: any) => item.id === product.id),
      ).not.toHaveProperty('evaluations');
      expect(
        (await request(viewToken, `/admin/products/${draft.id}/results`)).status,
      ).toBe(404);
      const results = await request(
        viewToken,
        `/admin/products/${product.id}/results`,
      );
      expect(results.body.data.evaluations.map((item: any) => item.id)).toEqual([
        submitted.id,
      ]);
      const manageResults = await request(
        manageToken,
        `/admin/products/${product.id}/results`,
      );
      expect(
        manageResults.body.data.evaluations.map((item: any) => item.id),
      ).toContain(draftEvaluation.id);
      expect((await request(scoreToken, '/admin/dashboard')).status).toBe(403);
      expect(
        (await request(scoreToken, `/judge/products/${outside.id}/evaluation`))
          .status,
      ).toBe(403);
      expect(
        (await request(combinedToken, '/judge/products')).body.data.map(
          (item: any) => item.id,
        ),
      ).toEqual([product.id]);
      expect(
        (
          await request(
            combinedToken,
            `/judge/products/${outside.id}/evaluation`,
          )
        ).status,
      ).toBe(403);
      expect((await request(viewScoreToken, '/admin/dashboard')).status).toBe(
        200,
      );
      expect(
        (
          await request(
            viewScoreToken,
            `/judge/products/${product.id}/evaluation`,
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await request(
            viewScoreToken,
            `/judge/products/${product.id}/evaluation`,
            'PUT',
            { scores: [] },
          )
        ).status,
      ).toBe(200);

      await prisma.judgeAssignment.delete({
        where: {
          judgeId_categoryId: { judgeId: viewScore.id, categoryId: category.id },
        },
      });
      expect(
        (await request(viewScoreToken, `/admin/products/${product.id}`)).status,
      ).toBe(200);
      expect(
        (
          await fetch(
            `${baseUrl}/api/admin/products/${product.id}/attachments/${attachment.id}`,
            { headers: bearer(viewScoreToken) },
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await request(
            viewScoreToken,
            `/admin/evaluations/${submitted.id}/print-data`,
          )
        ).status,
      ).toBe(200);
      expect(
        (
          await request(
            viewScoreToken,
            `/judge/products/${product.id}/evaluation`,
          )
        ).status,
      ).toBe(403);
      expect(
        (
          await fetch(
            `${baseUrl}/api/judge/products/${product.id}/attachments/${attachment.id}`,
            { headers: bearer(viewScoreToken) },
          )
        ).status,
      ).toBe(403);
      expect([403, 404]).toContain(
        (
          await request(
            viewScoreToken,
            `/admin/evaluations/${draftEvaluation.id}/print-data`,
          )
        ).status,
      );

      expect((await request(registrantToken, '/my/products')).status).toBe(200);
      expect((await request(combinedToken, '/my/products')).status).toBe(403);
      const binaryPath = `/api/judge/products/${product.id}/attachments/${attachment.id}`;
      expect(
        (await fetch(`${baseUrl}${binaryPath}`, { headers: bearer(scoreToken) }))
          .status,
      ).toBe(200);
      expect(
        (await fetch(`${baseUrl}${binaryPath}`, { headers: bearer(viewToken) }))
          .status,
      ).toBe(403);
      await prisma.judgeAssignment.delete({
        where: {
          judgeId_categoryId: { judgeId: scorer.id, categoryId: category.id },
        },
      });
      expect(
        (await request(scoreToken, `/judge/products/${product.id}/evaluation`))
          .status,
      ).toBe(403);
      expect(
        (
          await request(
            scoreToken,
            `/judge/products/${product.id}/evaluation`,
            'PUT',
            { scores: [] },
          )
        ).status,
      ).toBe(403);
      expect(
        (await fetch(`${baseUrl}${binaryPath}`, { headers: bearer(scoreToken) }))
          .status,
      ).toBe(403);
      expect((await request(scoreToken, '/judge/products')).body.data).toEqual(
        [],
      );
      const judges = await request(manageToken, '/admin/judges');
      expect(judges.body.data.map((item: any) => item.id)).toEqual(
        expect.arrayContaining([combined.id, scorer.id]),
      );
      const dashboard = await request(manageToken, '/admin/dashboard');
      expect(dashboard.body.data.judges.map((item: any) => item.judgeId)).toContain(
        combined.id,
      );
    });
  });

  it('hydrates login/me, validates access input, revokes tokens for role/unit/status changes, and audits atomically', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const jwt = app.get(JwtService);
      const [manager, target, registrant] = await Promise.all([
        staff(prisma, ['role-admin']),
        staff(prisma, ['role-viewer']),
        staff(prisma, [], { kind: UserKind.REGISTRANT }),
      ]);
      const unit = await prisma.organizationUnit.create({
        data: { code: 'TEST', name: 'Test unit' },
      });
      const inactiveUnit = await prisma.organizationUnit.create({
        data: { code: 'OLD', name: 'Inactive', isActive: false },
      });
      const managerToken = await token(jwt, manager);
      const update = (id: string, body: unknown) =>
        apiRequest<any>(baseUrl, `/admin/users/${id}/staff-access`, {
          method: 'PUT',
          headers: bearer(managerToken),
          body: JSON.stringify(body),
        });
      for (const invalid of [
        { ...access(['role-viewer']), role: 'ADMIN' },
        { ...access(['role-viewer']), roleIds: ['missing-role'] },
        access(['role-viewer', 'role-viewer']),
        access([]),
        access(['role-viewer'], inactiveUnit.id),
        access(['role-viewer'], 'missing'),
        { ...access(['role-viewer']), reason: '   ' },
        { ...access(['role-viewer']), isActive: null },
        { roleIds: ['role-viewer'], isActive: true, reason: 'Missing unit' },
      ]) {
        expect((await update(target.id, invalid)).status).toBe(400);
      }
      expect((await update(registrant.id, access(['role-admin']))).status).toBe(
        400,
      );

      let current = target;
      for (const changes of [
        access(['role-viewer', 'role-judge']),
        access(['role-viewer', 'role-judge'], unit.id),
        access(['role-viewer', 'role-judge'], unit.id, false),
      ]) {
        const oldToken = await token(jwt, current);
        const result = await update(target.id, changes);
        expect(result.status).toBe(200);
        const after = await prisma.user.findUniqueOrThrow({
          where: { id: target.id },
        });
        expect(after.tokenVersion).toBe(current.tokenVersion + 1);
        expect(
          (await apiRequest(baseUrl, '/auth/me', { headers: bearer(oldToken) }))
            .status,
        ).toBe(401);
        expect(
          (
            await prisma.auditLog.findMany({
              where: { entityId: target.id },
              orderBy: { createdAt: 'desc' },
            })
          )[0],
        ).toMatchObject({
          actorId: manager.id,
          action: 'user.staff_access_update',
          reason: 'Access review',
          beforeData: {
            organizationUnitId: current.organizationUnitId,
            isActive: current.isActive,
          },
          afterData: {
            organizationUnitId: changes.organizationUnitId,
            isActive: changes.isActive,
          },
        });
        current = after;
      }

      expect(
        (await update(target.id, access(['role-admin', 'role-judge'], unit.id)))
          .status,
      ).toBe(200);
      const login = await apiRequest<any>(baseUrl, '/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: target.email, password }),
      });
      expect(login.status).toBe(200);
      expect(login.body.data.user).toMatchObject({
        kind: USER_KIND.STAFF,
        organizationUnitId: unit.id,
        organizationUnit: { id: unit.id, code: unit.code, name: unit.name },
      });
      expect(login.body.data.user.staffPermissions).toEqual(
        expect.arrayContaining([
          STAFF_PERMISSION.ADMIN_VIEW,
          STAFF_PERMISSION.USER_MANAGE,
          STAFF_PERMISSION.PRODUCT_SCORE,
        ]),
      );
      expect(login.body.data.user).not.toHaveProperty('password');
      expect(login.body.data.user).not.toHaveProperty('tokenVersion');
      const me = await apiRequest<any>(baseUrl, '/auth/me', {
        headers: bearer(login.body.data.accessToken),
      });
      expect(me.body.data).toEqual(login.body.data.user);

      const before = await prisma.user.findUniqueOrThrow({
        where: { id: target.id },
      });
      const auditCount = await prisma.auditLog.count();
      const repository = app.get(AdminRepository);
      await prisma.$executeRaw(
        Prisma.sql`ALTER TABLE ${databaseObject('audit_logs')}
        ADD CONSTRAINT test_reject_staff_access_audit CHECK ("action" <> 'user.staff_access_update') NOT VALID`,
      );
      try {
        await expect(
          repository.updateStaffAccess(
            target.id,
            access(['role-viewer'], null),
            manager.id,
            {},
          ),
        ).rejects.toThrow();
      } finally {
        await prisma.$executeRaw(
          Prisma.sql`ALTER TABLE ${databaseObject('audit_logs')} DROP CONSTRAINT test_reject_staff_access_audit`,
        );
      }
      expect(
        await prisma.user.findUniqueOrThrow({ where: { id: target.id } }),
      ).toEqual(before);
      expect(await prisma.auditLog.count()).toBe(auditCount);
    });
  });

  it('preserves the final active verified USER_MANAGE account under simultaneous requests', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const jwt = app.get(JwtService);
      const managers = await Promise.all([
        staff(prisma, ['role-admin', 'role-judge']),
        staff(prisma, ['role-admin', 'role-judge']),
      ]);
      await staff(prisma, ['role-admin'], { verified: false });
      await staff(prisma, ['role-admin'], { isActive: false });
      const tokens = await Promise.all(managers.map((user) => token(jwt, user)));
      const results = await Promise.all(
        managers.map((user, index) =>
          apiRequest(baseUrl, `/admin/users/${user.id}/staff-access`, {
            method: 'PUT',
            headers: bearer(tokens[index]),
            body: JSON.stringify(access(['role-viewer'])),
          }),
        ),
      );
      expect(results.map((result) => result.status).sort()).toEqual([200, 409]);
      const remaining = await prisma.user.findMany({
        where: {
          kind: UserKind.STAFF,
          isActive: true,
          verified: true,
          userRoles: {
            some: {
              role: {
                is: {
                  isActive: true,
                  permissions: { has: 'USER_MANAGE' },
                },
              },
            },
          },
        },
      });
      expect(remaining).toHaveLength(1);
      expect(
        await prisma.auditLog.count({
          where: { action: 'user.staff_access_update' },
        }),
      ).toBe(1);
      const last = remaining[0];
      const lastToken = await token(jwt, last);
      expect(
        (
          await apiRequest(baseUrl, `/admin/users/${last.id}/staff-access`, {
            method: 'PUT',
            headers: bearer(lastToken),
            body: JSON.stringify(access(['role-admin', 'role-judge'], null, false)),
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await apiRequest(baseUrl, `/admin/judges/${last.id}`, {
            method: 'DELETE',
            headers: bearer(lastToken),
            body: JSON.stringify({ reason: 'Suspend final manager' }),
          })
        ).status,
      ).toBe(409);
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: last.id } }))
          .tokenVersion,
      ).toBe(0);
      expect(
        await prisma.auditLog.count({ where: { entityId: last.id } }),
      ).toBe(0);
    });
  });

  it('blocks withdrawing PRODUCT_SCORE on open assignments and rejects unavailable scorers', async () => {
    await withTestApp(async ({ app, prisma, baseUrl }) => {
      const [manager, scorer, unverified, inactive, registrant] =
        await Promise.all([
          staff(prisma, ['role-admin']),
          staff(prisma, ['role-admin', 'role-judge']),
          staff(prisma, ['role-judge'], { verified: false }),
          staff(prisma, ['role-judge'], { isActive: false }),
          staff(prisma, [], { kind: UserKind.REGISTRANT }),
        ]);
      const category = await prisma.productCategory.findFirstOrThrow();
      const managerToken = await token(app.get(JwtService), manager);
      const replace = (judgeId: string) =>
        apiRequest(baseUrl, '/admin/assignments', {
          method: 'PUT',
          headers: bearer(managerToken),
          body: JSON.stringify({
            assignments: [{ judgeId, categoryId: category.id, criterionIds: [] }],
          }),
        });
      expect((await replace(scorer.id)).status).toBe(200);
      for (const user of [manager, unverified, inactive, registrant]) {
        expect((await replace(user.id)).status).toBe(400);
      }
      for (const user of [unverified, inactive]) {
        expect(
          (
            await apiRequest(baseUrl, '/judge/products', {
              headers: bearer(await token(app.get(JwtService), user)),
            })
          ).status,
        ).toBe(401);
      }
      const product = await prisma.product.create({
        data: {
          registrantId: registrant.id,
          categoryId: category.id,
          name: 'Open',
          status: 'SUBMITTED',
          formData: {},
        },
      });
      const before = await prisma.user.findUniqueOrThrow({
        where: { id: scorer.id },
      });
      const scorerActiveToken = await token(app.get(JwtService), scorer);
      for (const input of [
        access(['role-viewer']),
        access(['role-admin', 'role-judge'], null, false),
      ]) {
        const blocked = await apiRequest<{ message: string }>(
          baseUrl,
          `/admin/users/${scorer.id}/staff-access`,
          {
            method: 'PUT',
            headers: bearer(managerToken),
            body: JSON.stringify(input),
          },
        );
        expect(blocked.status).toBe(409);
        expect(blocked.body.message).toContain(
          'Reassign open products before removing scoring access',
        );
      }
      expect(
        await prisma.user.findUniqueOrThrow({ where: { id: scorer.id } }),
      ).toEqual(before);
      expect(
        (
          await apiRequest(baseUrl, '/auth/me', {
            headers: bearer(scorerActiveToken),
          })
        ).status,
      ).toBe(200);
      expect(
        await prisma.judgeAssignment.count({ where: { judgeId: scorer.id } }),
      ).toBe(1);
      expect(
        await prisma.auditLog.count({
          where: { action: 'user.staff_access_update' },
        }),
      ).toBe(0);
      await prisma.product.update({
        where: { id: product.id },
        data: { status: 'COMPLETED' },
      });
      const oldToken = await token(app.get(JwtService), scorer);
      expect(
        (
          await apiRequest(baseUrl, `/admin/judges/${scorer.id}`, {
            method: 'DELETE',
            headers: bearer(managerToken),
            body: JSON.stringify({ reason: 'Retire scorer' }),
          })
        ).status,
      ).toBe(200);
      expect(
        (await prisma.user.findUniqueOrThrow({ where: { id: scorer.id } }))
          .tokenVersion,
      ).toBe(1);
      expect(
        (await apiRequest(baseUrl, '/auth/me', { headers: bearer(oldToken) }))
          .status,
      ).toBe(401);
      expect(
        await prisma.judgeAssignment.count({ where: { judgeId: scorer.id } }),
      ).toBe(0);
      expect(
        await prisma.auditLog.findFirstOrThrow({
          where: { entityId: scorer.id },
        }),
      ).toMatchObject({
        actorId: manager.id,
        action: 'judge.deactivate',
        reason: 'Retire scorer',
      });
      expect(
        await prisma.auditLog.count({
          where: { entityId: scorer.id, action: 'user.staff_access_update' },
        }),
      ).toBe(0);
    });
  });
});
