import { describe, it, expect } from "vitest";
import { calculateParkingFee } from "@/lib/billing-engine";
import { hasPermission } from "@/lib/rbac";
import { isValidVehicleNumber, normalizeVehicleNumber } from "@/lib/utils";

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
  it("denies refund approval to Entry Operator and Cashier", () => {
    expect(hasPermission(["ENTRY_OPERATOR"], "M05_BILLING", "approve")).toBe(false);
    expect(hasPermission(["CASHIER"], "M05_BILLING", "approve")).toBe(false);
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

describe("Vehicle Plate Validation (M01)", () => {
  it("normalizes and validates standard registration numbers", () => {
    expect(normalizeVehicleNumber("dl-01 ab 1234")).toBe("DL01AB1234");
    expect(isValidVehicleNumber("DL01AB1234")).toBe(true);
    expect(isValidVehicleNumber("12")).toBe(false);
  });
});
