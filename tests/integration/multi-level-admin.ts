import "dotenv/config";
import assert from "node:assert/strict";
import { prisma } from "../../src/lib/prisma";
import { assertLocationAccess, getUserScopeContext } from "../../src/lib/scope";
import { isAreaSuperAdmin, isGlobalSuperAdmin } from "../../src/lib/rbac";

async function runMultiLevelTests() {
  const globalAdmin = await prisma.user.findUniqueOrThrow({ where: { email: "superadmin@parkflow.local" } });
  const areaMain = await prisma.user.findUniqueOrThrow({ where: { email: "area.main@parkflow.local" } });
  const areaNorth = await prisma.user.findUniqueOrThrow({ where: { email: "area.north@parkflow.local" } });
  const locMain = await prisma.parkingLocation.findUniqueOrThrow({ where: { code: "LOC-MAIN" } });
  const locNorth = await prisma.parkingLocation.findUniqueOrThrow({ where: { code: "LOC-NORTH" } });

  // 1. Global Super Admin gets GLOBAL scope
  const globalScope = await getUserScopeContext({
    id: globalAdmin.id,
    email: globalAdmin.email,
    name: globalAdmin.name,
    roles: ["SUPER_ADMIN"],
    sessionId: "test",
  });
  assert.equal(globalScope.level, "GLOBAL");
  assert.equal(globalScope.locationIds, null);
  assertLocationAccess(globalScope, locMain.id);
  assertLocationAccess(globalScope, locNorth.id);
  console.log("✅ [MLA-01] Global Super Admin has GLOBAL scope across all locations");

  // 2. Area Super Admin Main sees ONLY LOC-MAIN, blocked from LOC-NORTH
  const mainScope = await getUserScopeContext({
    id: areaMain.id,
    email: areaMain.email,
    name: areaMain.name,
    roles: ["AREA_SUPER_ADMIN"],
    sessionId: "test",
  });
  assert.deepEqual(mainScope.locationIds, [locMain.id]);
  assertLocationAccess(mainScope, locMain.id);
  assert.throws(() => assertLocationAccess(mainScope, locNorth.id), /outside your assigned scope/);
  console.log("✅ [MLA-02] Area Super Admin (Main) isolated to LOC-MAIN; blocked from LOC-NORTH");

  // 3. Area Super Admin North sees ONLY LOC-NORTH, blocked from LOC-MAIN
  const northScope = await getUserScopeContext({
    id: areaNorth.id,
    email: areaNorth.email,
    name: areaNorth.name,
    roles: ["AREA_SUPER_ADMIN"],
    sessionId: "test",
  });
  assert.deepEqual(northScope.locationIds, [locNorth.id]);
  assertLocationAccess(northScope, locNorth.id);
  assert.throws(() => assertLocationAccess(northScope, locMain.id), /outside your assigned scope/);
  console.log("✅ [MLA-03] Area Super Admin (North) isolated to LOC-NORTH; blocked from LOC-MAIN");

  // 4. Removing scope assignment immediately revokes access
  await prisma.adminScopeAssignment.updateMany({
    where: { userId: areaNorth.id },
    data: { isActive: false },
  });
  const revokedScope = await getUserScopeContext({
    id: areaNorth.id,
    email: areaNorth.email,
    name: areaNorth.name,
    roles: ["AREA_SUPER_ADMIN"],
    sessionId: "test",
  });
  assert.deepEqual(revokedScope.locationIds, []);
  assert.throws(() => assertLocationAccess(revokedScope, locNorth.id), /outside your assigned scope/);
  // Restore assignment
  await prisma.adminScopeAssignment.updateMany({
    where: { userId: areaNorth.id },
    data: { isActive: true },
  });
  console.log("✅ [MLA-04] Removing scope assignment immediately revokes access (fail-closed)");

  // 5. Role helper checks
  assert.equal(isGlobalSuperAdmin(["SUPER_ADMIN"]), true);
  assert.equal(isGlobalSuperAdmin(["AREA_SUPER_ADMIN"]), false);
  assert.equal(isAreaSuperAdmin(["AREA_SUPER_ADMIN"]), true);
  console.log("✅ [MLA-05] Role hierarchy helpers prevent privilege confusion");

  await prisma.$disconnect();
  console.log("ALL MULTI-LEVEL ADMIN INTEGRATION TESTS PASSED!");
}

runMultiLevelTests().catch(async (e) => {
  console.error(e);
  await prisma.$disconnect();
  process.exit(1);
});
