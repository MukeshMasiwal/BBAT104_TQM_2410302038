import { describe, it, expect } from "vitest";
import { calculateParkingFee } from "@/lib/billing-engine";
import {
  canViewAllParkingSessions,
  hasPermission,
  isCustomerOnly,
  isGlobalSuperAdmin,
  PERMISSION_MATRIX,
} from "@/lib/rbac";
import {
  isValidVehicleNumber,
  normalizeVehicleNumber,
  validateVehicleRegistration,
} from "@/lib/utils";
import type { RoleCode } from "@prisma/client";

const standard4W = {
  graceMinutes: 15,
  hourlyRate: 50,
  dailyMaxRate: 350,
  lostTicketFee: 500,
  taxPercent: 0,
};

describe("Billing Engine (M05)", () => {
  it("charges 0 within grace period", () => {
    const entry = new Date("2026-12-16T10:00:00Z");
    const exit = new Date("2026-12-16T10:12:00Z");
    const res = calculateParkingFee({ entryTime: entry, exitTime: exit, ratePlan: standard4W });
    expect(res.totalAmount).toBe(0);
    expect(res.durationMinutes).toBe(12);
  });

  it("charges hourly ceiling beyond grace period", () => {
    const entry = new Date("2026-12-16T10:00:00Z");
    const exit = new Date("2026-12-16T11:20:00Z"); // 80 mins -> 2 hours
    const res = calculateParkingFee({ entryTime: entry, exitTime: exit, ratePlan: standard4W });
    expect(res.billableHours).toBe(2);
    expect(res.totalAmount).toBe(100);
  });

  it("caps daily parking at dailyMaxRate", () => {
    const entry = new Date("2026-12-16T08:00:00Z");
    const exit = new Date("2026-12-16T20:00:00Z"); // 12 hours * 50 = 600 -> capped at 350
    const res = calculateParkingFee({ entryTime: entry, exitTime: exit, ratePlan: standard4W });
    expect(res.totalAmount).toBe(350);
  });

  it("adds lost ticket penalty fee", () => {
    const entry = new Date("2026-12-16T10:00:00Z");
    const exit = new Date("2026-12-16T10:40:00Z"); // 1h = 50 + 500 lost = 550
    const res = calculateParkingFee({
      entryTime: entry,
      exitTime: exit,
      ratePlan: standard4W,
      isLostTicket: true,
    });
    expect(res.penaltyAmount).toBe(500);
    expect(res.totalAmount).toBe(550);
  });

  it("waives base fee for active permit", () => {
    const entry = new Date("2026-12-16T10:00:00Z");
    const exit = new Date("2026-12-16T15:00:00Z");
    const res = calculateParkingFee({
      entryTime: entry,
      exitTime: exit,
      ratePlan: standard4W,
      hasActivePermit: true,
    });
    expect(res.totalAmount).toBe(0);
  });

  it("rejects negative parking duration", () => {
    const entry = new Date("2026-12-16T12:00:00Z");
    const exit = new Date("2026-12-16T11:00:00Z");
    expect(() =>
      calculateParkingFee({ entryTime: entry, exitTime: exit, ratePlan: standard4W })
    ).toThrow(/Invalid parking duration/);
  });
});

describe("RBAC Permission Matrix (M10)", () => {
  it("grants Cashier full operational Entry/Exit permissions without admin privileges", () => {
    expect(hasPermission(["CASHIER"], "M03_ENTRY_EXIT", "view")).toBe(true);
    expect(hasPermission(["CASHIER"], "M03_ENTRY_EXIT", "create")).toBe(true);
    expect(hasPermission(["CASHIER"], "M03_ENTRY_EXIT", "edit")).toBe(true);
    expect(hasPermission(["CASHIER"], "M03_ENTRY_EXIT", "approve")).toBe(false);
    expect(hasPermission(["CASHIER"], "M05_BILLING", "create")).toBe(true);
    expect(hasPermission(["CASHIER"], "M05_BILLING", "approve")).toBe(false);
    expect(hasPermission(["CASHIER"], "M10_ADMIN", "manage_users")).toBe(false);
  });

  it("restricts Entry & Exit (QR) console exclusively to Cashier", () => {
    const allRoles = Object.keys(PERMISSION_MATRIX) as RoleCode[];
    for (const role of allRoles) {
      if (role === "CASHIER") {
        expect(hasPermission([role], "M03_ENTRY_EXIT", "view")).toBe(true);
        expect(hasPermission([role], "M03_ENTRY_EXIT", "create")).toBe(true);
      } else {
        expect(hasPermission([role], "M03_ENTRY_EXIT", "view")).toBe(false);
        expect(hasPermission([role], "M03_ENTRY_EXIT", "create")).toBe(false);
      }
    }
  });

  it("grants Valet facility/maintenance/complaint access without Cashier or Admin permissions", () => {
    expect(hasPermission(["VALET"], "M02_FACILITY", "view")).toBe(true);
    expect(hasPermission(["VALET"], "M02_FACILITY", "edit")).toBe(true);
    expect(hasPermission(["VALET"], "M07_MAINTENANCE", "create")).toBe(true);
    expect(hasPermission(["VALET"], "M09_COMPLAINTS", "create")).toBe(true);
    expect(hasPermission(["VALET"], "M03_ENTRY_EXIT", "view")).toBe(false);
    expect(hasPermission(["VALET"], "M03_ENTRY_EXIT", "create")).toBe(false);
    expect(hasPermission(["VALET"], "M05_BILLING", "view")).toBe(false);
    expect(hasPermission(["VALET"], "M05_BILLING", "create")).toBe(false);
    expect(hasPermission(["VALET"], "M10_ADMIN", "manage_users")).toBe(false);
  });

  it("removes Staff & Shifts, Billing & Cashier, and Entry/Exit from Global Super Admin", () => {
    expect(isGlobalSuperAdmin(["SUPER_ADMIN"])).toBe(true);
    expect(hasPermission(["SUPER_ADMIN"], "M06_STAFF", "view")).toBe(false);
    expect(hasPermission(["SUPER_ADMIN"], "M05_BILLING", "view")).toBe(false);
    expect(hasPermission(["SUPER_ADMIN"], "M03_ENTRY_EXIT", "view")).toBe(false);
    // Retains legitimate global admin capabilities
    expect(hasPermission(["SUPER_ADMIN"], "M10_ADMIN", "manage_users")).toBe(true);
    expect(hasPermission(["SUPER_ADMIN"], "M08_REPORTS", "access_reports")).toBe(true);
    expect(hasPermission(["SUPER_ADMIN"], "TQM_QUALITY", "view")).toBe(true);
  });

  it("restricts visibility of other customers' recent sessions to Cashier, Parking Manager, and Admin", () => {
    expect(canViewAllParkingSessions(["CASHIER"])).toBe(true);
    expect(canViewAllParkingSessions(["PARKING_MANAGER"])).toBe(true);
    expect(canViewAllParkingSessions(["ADMIN"])).toBe(true);
    expect(canViewAllParkingSessions(["CUSTOMER"])).toBe(false);
    expect(canViewAllParkingSessions(["VALET"])).toBe(false);
    expect(canViewAllParkingSessions(["SUPER_ADMIN"])).toBe(false);
    expect(canViewAllParkingSessions(["PARKING_SUPERVISOR"])).toBe(false);
    expect(canViewAllParkingSessions(["MAINTENANCE_STAFF"])).toBe(false);
    expect(isCustomerOnly(["CUSTOMER"])).toBe(true);
    expect(isCustomerOnly(["CASHIER"])).toBe(false);
  });

  it("allows Finance Officer and Admin to approve refunds", () => {
    expect(hasPermission(["FINANCE_OFFICER"], "M05_BILLING", "approve")).toBe(true);
    expect(hasPermission(["ADMIN"], "M05_BILLING", "approve")).toBe(true);
  });

  it("allows Auditor to view audit logs and TQM quality without managing users", () => {
    expect(hasPermission(["AUDITOR"], "M10_ADMIN", "access_audit")).toBe(true);
    expect(hasPermission(["AUDITOR"], "TQM_QUALITY", "view")).toBe(true);
    expect(hasPermission(["AUDITOR"], "M10_ADMIN", "manage_users")).toBe(false);
  });
});

describe("Indian Vehicle Registration Validation (M01)", () => {
  it("accepts valid standard Indian registration numbers", () => {
    for (const plate of [
      "DL01AB1234",
      "MH12DE1433",
      "KA05MG9999",
      "DL01CAB1234",
      "DL4C4488",
      "KA02W2712",
      "TS09EX4567",
      "TG07AB9876",
    ]) {
      const res = validateVehicleRegistration(plate);
      expect(res.valid, `${plate} should be valid`).toBe(true);
      expect(res.format).toBe("STANDARD");
    }
  });

  it("accepts valid legacy Indian formats", () => {
    for (const plate of ["MH011234", "DL014567", "DEB1234", "BMR4567", "MYA5678", "KLO4321"]) {
      const res = validateVehicleRegistration(plate);
      expect(res.valid, `${plate} should be valid legacy`).toBe(true);
      expect(res.format).toBe("LEGACY");
    }
  });

  it("accepts valid Bharat Series (BH) formats", () => {
    for (const plate of ["22BH1234AA", "23BH5678AB", "24BH0001A", "26BH9999ZZ"]) {
      const res = validateVehicleRegistration(plate);
      expect(res.valid, `${plate} should be valid BH`).toBe(true);
      expect(res.format).toBe("BHARAT_SERIES");
    }
  });

  it("normalizes lowercase, spaces, and hyphens without corrupting valid numbers", () => {
    expect(normalizeVehicleNumber("  dl-01 ab 1234 ")).toBe("DL01AB1234");
    const std = validateVehicleRegistration("mh 12 de 1433");
    expect(std.valid).toBe(true);
    expect(std.normalized).toBe("MH12DE1433");

    const bh = validateVehicleRegistration("22 bh 1234 aa");
    expect(bh.valid).toBe(true);
    expect(bh.normalized).toBe("22BH1234AA");
  });

  it("rejects missing characters, invalid state codes, and invalid sections with clear errors", () => {
    // Missing characters
    expect(validateVehicleRegistration("DL01AB12").valid).toBe(false);
    expect(validateVehicleRegistration("DL01AB123").valid).toBe(false);
    expect(validateVehicleRegistration("22BH123AA").valid).toBe(false);
    expect(isValidVehicleNumber("12")).toBe(false);

    // Invalid state codes
    const badState = validateVehicleRegistration("ZZ01AB1234");
    expect(badState.valid).toBe(false);
    expect(badState.error).toMatch(/Invalid Indian state\/UT code/i);
    expect(validateVehicleRegistration("QQQ1234").valid).toBe(false);

    // Invalid numeric/alphabetic sections
    expect(validateVehicleRegistration("DL00AB1234").valid).toBe(false);
    expect(validateVehicleRegistration("DL01AB0000").valid).toBe(false);
    expect(validateVehicleRegistration("MH1AB1234").valid).toBe(false);
    expect(validateVehicleRegistration("20BH1234AA").valid).toBe(false); // BH started in 2021
    expect(validateVehicleRegistration("22BH0000AA").valid).toBe(false);
    expect(validateVehicleRegistration("22BH1234IO").valid).toBe(false); // I and O disallowed
  });

  it("does NOT silently mutate illegal characters into a valid plate", () => {
    const dirty = validateVehicleRegistration("DL@01!AB1234");
    expect(dirty.valid).toBe(false);
    expect(dirty.error).toMatch(/invalid characters/i);
    expect(validateVehicleRegistration("MH.12/DE*1433").valid).toBe(false);
  });
});
