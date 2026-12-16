import { RoleCode } from "@prisma/client";

export type ActionType =
  | "view"
  | "create"
  | "edit"
  | "delete"
  | "approve"
  | "export"
  | "manage_users"
  | "manage_finance"
  | "access_reports"
  | "access_audit";

export type ModuleCode =
  | "M01_CUSTOMERS"
  | "M02_FACILITY"
  | "M03_ENTRY_EXIT"
  | "M04_RESERVATIONS"
  | "M05_BILLING"
  | "M06_STAFF"
  | "M07_MAINTENANCE"
  | "M08_REPORTS"
  | "M09_COMPLAINTS"
  | "M10_ADMIN"
  | "TQM_QUALITY";

export const ROLE_LABELS: Record<RoleCode, string> = {
  SUPER_ADMIN: "Global Super Admin",
  AREA_SUPER_ADMIN: "Area Super Admin",
  ADMIN: "Admin",
  PARKING_MANAGER: "Parking Manager",
  PARKING_SUPERVISOR: "Parking Supervisor",
  ENTRY_OPERATOR: "Security / Entry Operator",
  EXIT_OPERATOR: "Exit Operator",
  CASHIER: "Cashier",
  PARKING_ATTENDANT: "Parking Attendant / Valet",
  RESERVATION_OFFICER: "Reservation Officer",
  MAINTENANCE_STAFF: "Maintenance Staff",
  FINANCE_OFFICER: "Accounts / Finance Officer",
  AUDITOR: "Auditor / Quality Officer",
  CUSTOMER: "Customer / Driver",
};

type RolePermissionMap = Record<RoleCode, Partial<Record<ModuleCode, ActionType[]>>>;

const ALL_ACTIONS: ActionType[] = [
  "view",
  "create",
  "edit",
  "delete",
  "approve",
  "export",
  "manage_users",
  "manage_finance",
  "access_reports",
  "access_audit",
];

/**
 * Canonical 14-role least-privilege RBAC matrix enforcing TQM governance & separation of duties.
 * - Multi-level admins (`SUPER_ADMIN` global vs `AREA_SUPER_ADMIN` zone/location-scoped) are
 *   further constrained by `src/lib/scope.ts` (`getUserScopeContext`).
 * - Financial maker-checker rules disallow self-approval even when a role carries `approve`.
 */
export const PERMISSION_MATRIX: RolePermissionMap = {
  SUPER_ADMIN: {
    M01_CUSTOMERS: ALL_ACTIONS,
    M02_FACILITY: ALL_ACTIONS,
    M03_ENTRY_EXIT: ALL_ACTIONS,
    M04_RESERVATIONS: ALL_ACTIONS,
    M05_BILLING: ALL_ACTIONS,
    M06_STAFF: ALL_ACTIONS,
    M07_MAINTENANCE: ALL_ACTIONS,
    M08_REPORTS: ALL_ACTIONS,
    M09_COMPLAINTS: ALL_ACTIONS,
    M10_ADMIN: ALL_ACTIONS,
    TQM_QUALITY: ALL_ACTIONS,
  },
  AREA_SUPER_ADMIN: {
    M01_CUSTOMERS: ["view", "create", "edit", "export"],
    M02_FACILITY: ["view", "create", "edit", "approve"],
    M03_ENTRY_EXIT: ["view", "create", "edit", "approve", "export"],
    M04_RESERVATIONS: ["view", "create", "edit", "delete", "approve"],
    M05_BILLING: ["view", "create", "edit", "approve", "export", "manage_finance"],
    M06_STAFF: ["view", "create", "edit", "approve", "manage_users"],
    M07_MAINTENANCE: ["view", "create", "edit", "approve"],
    M08_REPORTS: ["view", "export", "access_reports"],
    M09_COMPLAINTS: ["view", "create", "edit", "approve"],
    M10_ADMIN: ["view", "create", "edit", "manage_users", "access_audit"],
    TQM_QUALITY: ["view", "create", "edit", "approve", "export"],
  },
  ADMIN: {
    M01_CUSTOMERS: ["view", "create", "edit", "delete", "export"],
    M02_FACILITY: ["view", "create", "edit", "delete", "approve"],
    M03_ENTRY_EXIT: ["view", "create", "edit", "approve", "export"],
    M04_RESERVATIONS: ["view", "create", "edit", "delete", "approve"],
    M05_BILLING: ["view", "create", "edit", "approve", "export", "manage_finance"],
    M06_STAFF: ["view", "create", "edit", "approve", "manage_users"],
    M07_MAINTENANCE: ["view", "create", "edit", "approve"],
    M08_REPORTS: ["view", "export", "access_reports"],
    M09_COMPLAINTS: ["view", "create", "edit", "approve"],
    M10_ADMIN: ["view", "create", "edit", "manage_users", "access_audit"],
    TQM_QUALITY: ["view", "create", "edit", "approve", "export"],
  },
  PARKING_MANAGER: {
    M01_CUSTOMERS: ["view", "create", "edit", "export"],
    M02_FACILITY: ["view", "create", "edit", "approve"],
    M03_ENTRY_EXIT: ["view", "approve", "export"],
    M04_RESERVATIONS: ["view", "create", "edit", "approve"],
    M05_BILLING: ["view", "approve", "export", "manage_finance"],
    M06_STAFF: ["view", "create", "edit", "approve"],
    M07_MAINTENANCE: ["view", "create", "edit", "approve"],
    M08_REPORTS: ["view", "export", "access_reports"],
    M09_COMPLAINTS: ["view", "edit", "approve"],
    TQM_QUALITY: ["view", "create", "edit", "approve", "export"],
  },
  PARKING_SUPERVISOR: {
    M01_CUSTOMERS: ["view", "create", "edit"],
    M02_FACILITY: ["view", "edit", "approve"],
    M03_ENTRY_EXIT: ["view", "create", "edit", "approve"],
    M04_RESERVATIONS: ["view", "edit", "approve"],
    M05_BILLING: ["view", "approve"],
    M06_STAFF: ["view", "create", "edit", "approve"],
    M07_MAINTENANCE: ["view", "create", "edit", "approve"],
    M08_REPORTS: ["view", "access_reports"],
    M09_COMPLAINTS: ["view", "create", "edit", "approve"],
    TQM_QUALITY: ["view", "create"],
  },
  ENTRY_OPERATOR: {
    M01_CUSTOMERS: ["view", "create"],
    M02_FACILITY: ["view"],
    M03_ENTRY_EXIT: ["view", "create"],
    M04_RESERVATIONS: ["view"],
    M09_COMPLAINTS: ["view", "create"],
  },
  EXIT_OPERATOR: {
    M01_CUSTOMERS: ["view"],
    M02_FACILITY: ["view"],
    M03_ENTRY_EXIT: ["view", "create", "edit"],
    M05_BILLING: ["view", "create"],
    M09_COMPLAINTS: ["view", "create"],
  },
  CASHIER: {
    M01_CUSTOMERS: ["view"],
    M03_ENTRY_EXIT: ["view"],
    M05_BILLING: ["view", "create", "manage_finance"],
    M06_STAFF: ["view", "edit"],
    M08_REPORTS: ["view", "access_reports"],
  },
  PARKING_ATTENDANT: {
    M02_FACILITY: ["view", "edit"],
    M03_ENTRY_EXIT: ["view"],
    M07_MAINTENANCE: ["view", "create"],
    M09_COMPLAINTS: ["view", "create"],
  },
  RESERVATION_OFFICER: {
    M01_CUSTOMERS: ["view", "create", "edit"],
    M02_FACILITY: ["view"],
    M04_RESERVATIONS: ["view", "create", "edit", "delete"],
    M05_BILLING: ["view", "create"],
  },
  MAINTENANCE_STAFF: {
    M02_FACILITY: ["view", "edit"],
    M07_MAINTENANCE: ["view", "create", "edit"],
    M09_COMPLAINTS: ["view", "edit"],
  },
  FINANCE_OFFICER: {
    M05_BILLING: ["view", "approve", "export", "manage_finance"],
    M08_REPORTS: ["view", "export", "access_reports"],
    M10_ADMIN: ["access_audit"],
  },
  AUDITOR: {
    M01_CUSTOMERS: ["view"],
    M02_FACILITY: ["view"],
    M03_ENTRY_EXIT: ["view"],
    M04_RESERVATIONS: ["view"],
    M05_BILLING: ["view", "export"],
    M06_STAFF: ["view"],
    M07_MAINTENANCE: ["view"],
    M08_REPORTS: ["view", "export", "access_reports"],
    M09_COMPLAINTS: ["view"],
    M10_ADMIN: ["view", "access_audit"],
    TQM_QUALITY: ["view", "create", "edit", "export"],
  },
  CUSTOMER: {
    M01_CUSTOMERS: ["view", "create", "edit"],
    M02_FACILITY: ["view"],
    M04_RESERVATIONS: ["view", "create", "edit"],
    M05_BILLING: ["view"],
    M09_COMPLAINTS: ["view", "create"],
  },
};

/**
 * Evaluates whether the union of a user's assigned roles grants `action` on `module`.
 * Uses deny-by-default semantics: unlisted modules or actions return `false`.
 */
export function hasPermission(
  roles: RoleCode[],
  module: ModuleCode,
  action: ActionType
): boolean {
  return roles.some((role) => {
    const perms = PERMISSION_MATRIX[role]?.[module];
    return perms ? perms.includes(action) : false;
  });
}

export function getAccessibleModules(roles: RoleCode[]): ModuleCode[] {
  const modules = new Set<ModuleCode>();
  for (const role of roles) {
    const map = PERMISSION_MATRIX[role];
    if (!map) continue;
    for (const [mod, actions] of Object.entries(map)) {
      if (actions && actions.length > 0) {
        modules.add(mod as ModuleCode);
      }
    }
  }
  return Array.from(modules);
}

export function isGlobalSuperAdmin(roles: RoleCode[]): boolean {
  return roles.includes("SUPER_ADMIN");
}

export function isAreaSuperAdmin(roles: RoleCode[]): boolean {
  return roles.includes("AREA_SUPER_ADMIN");
}
