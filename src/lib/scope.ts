import { AccessScope } from "@prisma/client";
import { prisma } from "./prisma";
import { AuthorizationError, requireAuth, SessionUser } from "./auth";
import { isAreaSuperAdmin, isGlobalSuperAdmin } from "./rbac";

export interface ScopeContext {
  level: AccessScope;
  /** null = unrestricted (GLOBAL); string[] = strictly limited to these location IDs */
  locationIds: string[] | null;
  /** null = unrestricted (GLOBAL or location-wide); string[] = specific zone IDs */
  zoneIds: string[] | null;
}

/**
 * Resolves the authoritative server-side scope for the current user.
 * Never trusts client-supplied locationId/zoneId parameters without checking this context.
 */
export async function getUserScopeContext(user: SessionUser): Promise<ScopeContext> {
  if (isGlobalSuperAdmin(user.roles)) {
    return { level: "GLOBAL", locationIds: null, zoneIds: null };
  }

  const assignments = await prisma.adminScopeAssignment.findMany({
    where: { userId: user.id, isActive: true },
    include: {
      zone: {
        include: { floor: true },
      },
    },
  });

  if (isAreaSuperAdmin(user.roles)) {
    if (assignments.length === 0) {
      // Fail-closed: an Area Super Admin with no active assignments has zero scope access.
      return { level: "LOCATION", locationIds: [], zoneIds: [] };
    }

    const locSet = new Set<string>();
    const zoneSet = new Set<string>();
    let hasAreaScope = false;

    for (const a of assignments) {
      if (a.scope === "GLOBAL") {
        // Guard against accidental GLOBAL assignment on non-Global Super Admin
        continue;
      }
      if (a.locationId) locSet.add(a.locationId);
      if (a.zoneId && a.zone) {
        hasAreaScope = true;
        zoneSet.add(a.zoneId);
        locSet.add(a.zone.floor.locationId);
      }
    }

    return {
      level: hasAreaScope ? "AREA" : "LOCATION",
      locationIds: Array.from(locSet),
      zoneIds: zoneSet.size > 0 ? Array.from(zoneSet) : null,
    };
  }

  // Operational roles with explicit scope assignments are constrained
  if (assignments.length > 0) {
    const locSet = new Set<string>();
    for (const a of assignments) {
      if (a.scope === "GLOBAL") continue;
      if (a.locationId) locSet.add(a.locationId);
      if (a.zone?.floor?.locationId) locSet.add(a.zone.floor.locationId);
    }
    return { level: "LOCATION", locationIds: Array.from(locSet), zoneIds: null };
  }

  // Facility Admins without explicit AdminScopeAssignment fall back to their Staff location,
  // or fail-closed (empty locationIds) so they can never view another facility's alerts/data.
  if (user.roles.includes("ADMIN")) {
    const staff = await prisma.staff.findUnique({
      where: { userId: user.id },
      select: { locationId: true },
    });
    if (staff?.locationId) {
      return { level: "LOCATION", locationIds: [staff.locationId], zoneIds: null };
    }
    return { level: "LOCATION", locationIds: [], zoneIds: [] };
  }

  return { level: "GLOBAL", locationIds: null, zoneIds: null };
}

export function assertLocationAccess(scope: ScopeContext, locationId: string): void {
  if (scope.locationIds === null) return;
  if (!scope.locationIds.includes(locationId)) {
    throw new AuthorizationError(
      "Forbidden: requested parking location is outside your assigned scope",
      403
    );
  }
}

export function assertZoneAccess(
  scope: ScopeContext,
  zoneId: string,
  locationId: string
): void {
  assertLocationAccess(scope, locationId);
  if (scope.zoneIds !== null && !scope.zoneIds.includes(zoneId)) {
    throw new AuthorizationError(
      "Forbidden: requested parking zone is outside your assigned area scope",
      403
    );
  }
}

export async function requireGlobalSuperAdmin(): Promise<SessionUser> {
  const user = await requireAuth();
  if (!isGlobalSuperAdmin(user.roles)) {
    throw new AuthorizationError(
      "Forbidden: Global Super Admin privileges are required",
      403
    );
  }
  return user;
}
