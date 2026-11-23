-- Create roles & user_roles tables, add users.kind, seed 3 system roles, and backfill from legacy columns.
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(50) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "description" TEXT,
    "permissions" "StaffPermission"[] NOT NULL,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "order" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "roles_permissions_non_empty" CHECK (cardinality("permissions") >= 1)
);

CREATE UNIQUE INDEX "roles_code_key" ON "roles"("code");

CREATE TABLE "user_roles" (
    "userId" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "assignedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("userId","roleId")
);

CREATE INDEX "user_roles_roleId_idx" ON "user_roles"("roleId");

ALTER TABLE "user_roles"
    ADD CONSTRAINT "user_roles_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "user_roles"
    ADD CONSTRAINT "user_roles_roleId_fkey"
    FOREIGN KEY ("roleId") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "users" ADD COLUMN "kind" "UserKind" NOT NULL DEFAULT 'REGISTRANT';

CREATE INDEX "users_kind_idx" ON "users"("kind");

INSERT INTO "roles" ("id", "code", "name", "description", "permissions", "isSystem", "isActive", "order", "updatedAt")
VALUES
    (
        'role-admin',
        'ADMIN',
        'Quản trị',
        'Quản trị toàn bộ hệ thống, tài khoản, danh mục và hồ sơ',
        ARRAY[
            'ADMIN_VIEW',
            'PRODUCT_REVIEW',
            'JUDGE_ASSIGN',
            'RESULT_PUBLISH',
            'PRODUCT_WRITE_ON_BEHALF',
            'CATALOG_MANAGE',
            'USER_MANAGE'
        ]::"StaffPermission"[],
        true,
        true,
        1,
        CURRENT_TIMESTAMP
    ),
    (
        'role-viewer',
        'VIEWER',
        'Chủ trì',
        'Xem báo cáo, duyệt hoặc trả hồ sơ, điều phối giám khảo và công bố kết quả',
        ARRAY[
            'ADMIN_VIEW',
            'PRODUCT_REVIEW',
            'JUDGE_ASSIGN',
            'RESULT_PUBLISH'
        ]::"StaffPermission"[],
        true,
        true,
        2,
        CURRENT_TIMESTAMP
    ),
    (
        'role-judge',
        'JUDGE',
        'Giám khảo',
        'Chấm điểm hồ sơ được phân công',
        ARRAY['PRODUCT_SCORE']::"StaffPermission"[],
        true,
        true,
        3,
        CURRENT_TIMESTAMP
    )
ON CONFLICT ("code") DO UPDATE SET
    "name" = EXCLUDED."name",
    "description" = EXCLUDED."description",
    "permissions" = EXCLUDED."permissions",
    "isSystem" = true,
    "isActive" = true,
    "order" = EXCLUDED."order",
    "updatedAt" = CURRENT_TIMESTAMP;

UPDATE "users"
SET "kind" = CASE
    WHEN "role" <> 'REGISTRANT'
      OR EXISTS (SELECT 1 FROM unnest("roles") AS r WHERE r <> 'REGISTRANT')
      OR cardinality("staffPermissions") > 0
    THEN 'STAFF'::"UserKind"
    ELSE 'REGISTRANT'::"UserKind"
END;

INSERT INTO "user_roles" ("userId", "roleId")
SELECT u."id", r."id"
FROM "users" u
JOIN "roles" r ON (
    (r."code" = 'ADMIN' AND (u."role" = 'ADMIN' OR 'ADMIN' = ANY(u."roles") OR 'MANAGE' = ANY(u."staffPermissions")))
    OR (r."code" = 'VIEWER' AND (u."role" = 'VIEWER' OR 'VIEWER' = ANY(u."roles") OR 'VIEW' = ANY(u."staffPermissions")))
    OR (r."code" = 'JUDGE' AND (u."role" = 'JUDGE' OR 'JUDGE' = ANY(u."roles") OR 'SCORE' = ANY(u."staffPermissions")))
)
WHERE u."kind" = 'STAFF'
ON CONFLICT ("userId", "roleId") DO NOTHING;
