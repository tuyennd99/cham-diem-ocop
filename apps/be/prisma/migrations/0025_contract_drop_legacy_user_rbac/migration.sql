-- Drop legacy RBAC index and columns from users
DROP INDEX IF EXISTS "users_role_idx";

ALTER TABLE "users"
  DROP COLUMN IF EXISTS "role",
  DROP COLUMN IF EXISTS "roles",
  DROP COLUMN IF EXISTS "staffPermissions";

-- Temporarily convert roles.permissions to text[] so legacy enum values can be stripped cleanly
ALTER TABLE "roles"
  ALTER COLUMN "permissions" DROP DEFAULT,
  ALTER COLUMN "permissions" TYPE text[]
    USING ("permissions"::text[]);

UPDATE "roles"
SET "permissions" = array_remove(
  array_remove(
    array_remove("permissions", 'VIEW'),
    'MANAGE'
  ),
  'SCORE'
)
WHERE "permissions" && ARRAY['VIEW', 'MANAGE', 'SCORE'];

-- Recreate StaffPermission enum with only the 8 fine-grained permissions
DROP TYPE "StaffPermission";

CREATE TYPE "StaffPermission" AS ENUM (
  'ADMIN_VIEW',
  'PRODUCT_REVIEW',
  'JUDGE_ASSIGN',
  'RESULT_PUBLISH',
  'PRODUCT_WRITE_ON_BEHALF',
  'CATALOG_MANAGE',
  'USER_MANAGE',
  'PRODUCT_SCORE'
);

ALTER TABLE "roles"
  ALTER COLUMN "permissions" TYPE "StaffPermission"[]
    USING ("permissions"::"StaffPermission"[]);

-- Drop legacy Role enum
DROP TYPE IF EXISTS "Role";
