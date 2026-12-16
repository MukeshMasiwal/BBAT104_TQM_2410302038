import { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

interface AuditParams {
  actorId?: string | null;
  actorEmail?: string | null;
  locationId?: string | null;
  action: string;
  module: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
}

/**
 * Appends an immutable operational/security audit record (`AuditLog`) scoped to `locationId`
 * where applicable. Failures are logged without rolling back completed financial settlements.
 */
export async function recordAuditLog(params: AuditParams): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: params.actorId ?? null,
        actorEmail: params.actorEmail ?? null,
        locationId: params.locationId ?? null,
        action: params.action,
        module: params.module,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        details: (params.details ?? {}) as Prisma.InputJsonValue,
        ipAddress: params.ipAddress ?? null,
      },
    });
  } catch (err) {
    console.error("Failed to write audit log:", err);
  }
}
