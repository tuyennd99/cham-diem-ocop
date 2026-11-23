-- Expand StaffPermission enum with 8 granular permissions and add UserKind enum.
-- Kept separate from DML using the new enum values because PostgreSQL forbids
-- referencing newly added enum values inside the same transaction.
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'ADMIN_VIEW';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'PRODUCT_REVIEW';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'JUDGE_ASSIGN';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'RESULT_PUBLISH';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'PRODUCT_WRITE_ON_BEHALF';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'CATALOG_MANAGE';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'USER_MANAGE';
ALTER TYPE "StaffPermission" ADD VALUE IF NOT EXISTS 'PRODUCT_SCORE';

CREATE TYPE "UserKind" AS ENUM ('STAFF', 'REGISTRANT');
