-- 1. Add isSampleData flag to Vehicle for clear synthetic test data labeling
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "isSampleData" BOOLEAN NOT NULL DEFAULT false;

-- 2. Safely merge existing ENTRY_OPERATOR and EXIT_OPERATOR Role records into a single role before enum replacement
DO $$
DECLARE
  entry_role_id TEXT;
  exit_role_id TEXT;
BEGIN
  SELECT "id" INTO entry_role_id FROM "Role" WHERE "code" = 'ENTRY_OPERATOR';
  SELECT "id" INTO exit_role_id FROM "Role" WHERE "code" = 'EXIT_OPERATOR';

  IF entry_role_id IS NOT NULL AND exit_role_id IS NOT NULL THEN
    -- Reassign any UserRole pointing to EXIT_OPERATOR to ENTRY_OPERATOR (preserving row IDs, skipping duplicates)
    UPDATE "UserRole" ur
    SET "roleId" = entry_role_id
    WHERE ur."roleId" = exit_role_id
      AND NOT EXISTS (
        SELECT 1 FROM "UserRole" existing
        WHERE existing."userId" = ur."userId" AND existing."roleId" = entry_role_id
      );

    -- Reassign any RolePermission pointing to EXIT_OPERATOR to ENTRY_OPERATOR (skipping duplicates)
    UPDATE "RolePermission" rp
    SET "roleId" = entry_role_id
    WHERE rp."roleId" = exit_role_id
      AND NOT EXISTS (
        SELECT 1 FROM "RolePermission" existing
        WHERE existing."roleId" = entry_role_id AND existing."permissionId" = rp."permissionId"
      );

    -- Clean up any remaining duplicates and remove obsolete EXIT_OPERATOR Role row
    DELETE FROM "UserRole" WHERE "roleId" = exit_role_id;
    DELETE FROM "RolePermission" WHERE "roleId" = exit_role_id;
    DELETE FROM "Role" WHERE "id" = exit_role_id;
  END IF;
END $$;

-- 3. Replace RoleCode enum: replace ENTRY_OPERATOR & EXIT_OPERATOR with VALET
CREATE TYPE "RoleCode_new" AS ENUM (
  'SUPER_ADMIN',
  'AREA_SUPER_ADMIN',
  'ADMIN',
  'PARKING_MANAGER',
  'PARKING_SUPERVISOR',
  'VALET',
  'CASHIER',
  'PARKING_ATTENDANT',
  'RESERVATION_OFFICER',
  'MAINTENANCE_STAFF',
  'FINANCE_OFFICER',
  'AUDITOR',
  'CUSTOMER'
);

ALTER TABLE "Role"
  ALTER COLUMN "code" TYPE "RoleCode_new"
  USING (
    CASE
      WHEN "code"::text IN ('ENTRY_OPERATOR', 'EXIT_OPERATOR') THEN 'VALET'
      ELSE "code"::text
    END
  )::"RoleCode_new";

ALTER TYPE "RoleCode" RENAME TO "RoleCode_old";
ALTER TYPE "RoleCode_new" RENAME TO "RoleCode";
DROP TYPE "RoleCode_old";

-- 4. Update Role display names & Staff designations for migrated operators
UPDATE "Role"
SET "name" = 'Valet', "description" = 'Vehicle parking, slot guidance & retrieval'
WHERE "code" = 'VALET';

UPDATE "Role"
SET "name" = 'Parking Attendant', "description" = 'Bay monitoring & guidance'
WHERE "code" = 'PARKING_ATTENDANT';

UPDATE "Staff"
SET "designation" = 'Valet'
WHERE "designation" IN ('Entry Gate Operator', 'Exit Gate Operator');
