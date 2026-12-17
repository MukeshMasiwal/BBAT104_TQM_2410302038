import { PrismaClient, RoleCode, SlotStatus } from "@prisma/client";
import bcrypt from "bcryptjs";
import crypto from "crypto";

const prisma = new PrismaClient();

async function main() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_PROD_SEED !== "true") {
    throw new Error("Refusing to run seed in production without ALLOW_PROD_SEED=true");
  }
  console.log("Seeding ParkFlow TQM database...");

  // 1. Roles
  const roleDefs: { code: RoleCode; name: string; description: string }[] = [
    { code: "SUPER_ADMIN", name: "Global Super Admin", description: "Full platform-wide control" },
    { code: "AREA_SUPER_ADMIN", name: "Area Super Admin", description: "Scoped location/area administration" },
    { code: "ADMIN", name: "Admin", description: "Administrative & user management" },
    { code: "PARKING_MANAGER", name: "Parking Manager", description: "Site operations & tariffs" },
    { code: "PARKING_SUPERVISOR", name: "Parking Supervisor", description: "Shift & exception approvals" },
    { code: "VALET", name: "Valet", description: "Vehicle parking, slot guidance & retrieval" },
    { code: "CASHIER", name: "Cashier", description: "Entry/exit QR console, fee collection & shift closing" },
    { code: "PARKING_ATTENDANT", name: "Parking Attendant", description: "Bay monitoring & guidance" },
    { code: "RESERVATION_OFFICER", name: "Reservation Officer", description: "Bookings & permits" },
    { code: "MAINTENANCE_STAFF", name: "Maintenance Staff", description: "Assets & repairs" },
    { code: "FINANCE_OFFICER", name: "Accounts / Finance Officer", description: "Reconciliation & refunds" },
    { code: "AUDITOR", name: "Auditor / Quality Officer", description: "Audit logs & TQM KPIs" },
    { code: "CUSTOMER", name: "Customer / Driver", description: "Self-service portal" },
  ];

  const rolesMap: Record<string, string> = {};
  for (const r of roleDefs) {
    const role = await prisma.role.upsert({
      where: { code: r.code },
      update: { name: r.name, description: r.description },
      create: r,
    });
    rolesMap[r.code] = role.id;
  }

  // 2. Demo Users for all 13 roles
  const adminHash = await bcrypt.hash("Admin@123", 10);
  const staffHash = await bcrypt.hash("Staff@123", 10);
  const custHash = await bcrypt.hash("Customer@123", 10);

  const demoUsers: {
    email: string;
    name: string;
    role: RoleCode;
    hash: string;
    dept?: string;
    desig?: string;
    empCode?: string;
  }[] = [
    { email: "superadmin@parkflow.local", name: "Aarav Mehta", role: "SUPER_ADMIN", hash: adminHash, dept: "IT & Governance", desig: "Global Super Admin", empCode: "EMP-001" },
    { email: "area.main@parkflow.local", name: "Ritu Kapoor", role: "AREA_SUPER_ADMIN", hash: adminHash, dept: "Area Operations", desig: "Area Super Admin (Main)", empCode: "EMP-013" },
    { email: "area.north@parkflow.local", name: "Sanjay Gupta", role: "AREA_SUPER_ADMIN", hash: adminHash, dept: "Area Operations", desig: "Area Super Admin (North)", empCode: "EMP-014" },
    { email: "admin@parkflow.local", name: "Priya Sharma", role: "ADMIN", hash: adminHash, dept: "Administration", desig: "Facility Admin (Main)", empCode: "EMP-002" },
    { email: "manager@parkflow.local", name: "Vikram Nair", role: "PARKING_MANAGER", hash: staffHash, dept: "Operations", desig: "Site Manager", empCode: "EMP-003" },
    { email: "supervisor@parkflow.local", name: "Neha Verma", role: "PARKING_SUPERVISOR", hash: staffHash, dept: "Operations", desig: "Shift Supervisor", empCode: "EMP-004" },
    { email: "valet@parkflow.local", name: "Rohan Singh", role: "VALET", hash: staffHash, dept: "Operations", desig: "Valet", empCode: "EMP-015" },
    { email: "cashier@parkflow.local", name: "Ananya Joshi", role: "CASHIER", hash: staffHash, dept: "Billing", desig: "Senior Cashier", empCode: "EMP-007" },
    { email: "attendant@parkflow.local", name: "Suresh Yadav", role: "PARKING_ATTENDANT", hash: staffHash, dept: "Operations", desig: "Bay Attendant", empCode: "EMP-008" },
    { email: "reservation@parkflow.local", name: "Meera Iyer", role: "RESERVATION_OFFICER", hash: staffHash, dept: "Front Desk", desig: "Reservation Officer", empCode: "EMP-009" },
    { email: "maintenance@parkflow.local", name: "Deepak Kumar", role: "MAINTENANCE_STAFF", hash: staffHash, dept: "Engineering", desig: "Technician", empCode: "EMP-010" },
    { email: "finance@parkflow.local", name: "Siddharth Rao", role: "FINANCE_OFFICER", hash: staffHash, dept: "Accounts", desig: "Finance Officer", empCode: "EMP-011" },
    { email: "auditor@parkflow.local", name: "Kavita Desai", role: "AUDITOR", hash: staffHash, dept: "Quality (TQM)", desig: "Quality Auditor", empCode: "EMP-012" },
    { email: "customer@parkflow.local", name: "Mukesh Chandra", role: "CUSTOMER", hash: custHash },
  ];

  const usersMap: Record<string, string> = {};
  for (const u of demoUsers) {
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: { name: u.name },
      create: {
        email: u.email,
        name: u.name,
        passwordHash: u.hash,
        isActive: true,
        userRoles: { create: { roleId: rolesMap[u.role] } },
      },
    });
    usersMap[u.email] = user.id;

    if (u.empCode) {
      await prisma.staff.upsert({
        where: { employeeCode: u.empCode },
        update: {},
        create: {
          userId: user.id,
          employeeCode: u.empCode,
          department: u.dept!,
          designation: u.desig!,
        },
      });
    }
  }

  // 3. Vehicle Categories
  const cat2W = await prisma.vehicleCategory.upsert({
    where: { code: "2W" },
    update: {},
    create: { code: "2W", name: "Two-Wheeler", description: "Motorcycles & Scooters" },
  });
  const cat4W = await prisma.vehicleCategory.upsert({
    where: { code: "4W" },
    update: {},
    create: { code: "4W", name: "Four-Wheeler", description: "Cars, SUVs & Sedans" },
  });
  const catEV = await prisma.vehicleCategory.upsert({
    where: { code: "EV" },
    update: {},
    create: { code: "EV", name: "Electric Vehicle", description: "EVs requiring charging bay" },
  });

  // 4. Slot Categories
  const sc2W = await prisma.slotCategory.upsert({
    where: { code: "SLOT-2W" },
    update: {},
    create: { code: "SLOT-2W", name: "Standard 2W Bay", vehicleCategoryId: cat2W.id },
  });
  const sc4W = await prisma.slotCategory.upsert({
    where: { code: "SLOT-4W" },
    update: {},
    create: { code: "SLOT-4W", name: "Standard 4W Bay", vehicleCategoryId: cat4W.id },
  });
  const scEV = await prisma.slotCategory.upsert({
    where: { code: "SLOT-EV" },
    update: {},
    create: { code: "SLOT-EV", name: "EV Charging Bay", vehicleCategoryId: catEV.id, isEv: true },
  });

  // 5. Location, Floors, Zones, Slots
  const loc = await prisma.parkingLocation.upsert({
    where: { code: "LOC-MAIN" },
    update: {},
    create: {
      code: "LOC-MAIN",
      name: "Central Campus Parking Complex",
      address: "Sector 14, Academic & Commercial Hub",
      operatingHours: "24/7",
      totalCapacity: 24,
    },
  });

  const floorG = await prisma.parkingFloor.upsert({
    where: { locationId_floorCode: { locationId: loc.id, floorCode: "G" } },
    update: {},
    create: { locationId: loc.id, floorCode: "G", name: "Ground Floor", sortOrder: 1 },
  });
  const floorB1 = await prisma.parkingFloor.upsert({
    where: { locationId_floorCode: { locationId: loc.id, floorCode: "B1" } },
    update: {},
    create: { locationId: loc.id, floorCode: "B1", name: "Basement 1", sortOrder: 2 },
  });

  const zoneA = await prisma.parkingZone.upsert({
    where: { floorId_code: { floorId: floorG.id, code: "ZA" } },
    update: {},
    create: { floorId: floorG.id, code: "ZA", name: "Zone A (Two-Wheelers)" },
  });
  const zoneB = await prisma.parkingZone.upsert({
    where: { floorId_code: { floorId: floorG.id, code: "ZB" } },
    update: {},
    create: { floorId: floorG.id, code: "ZB", name: "Zone B (Four-Wheelers)" },
  });
  const zoneC = await prisma.parkingZone.upsert({
    where: { floorId_code: { floorId: floorB1.id, code: "ZC" } },
    update: {},
    create: { floorId: floorB1.id, code: "ZC", name: "Zone C (EV & Basement 4W)" },
  });

  const createSlots = async (
    zoneId: string,
    slotCategoryId: string,
    prefix: string,
    count: number,
    overrides: Record<number, SlotStatus> = {}
  ) => {
    for (let i = 1; i <= count; i++) {
      const slotNumber = `${prefix}-${String(i).padStart(2, "0")}`;
      await prisma.parkingSlot.upsert({
        where: { zoneId_slotNumber: { zoneId, slotNumber } },
        update: {},
        create: {
          zoneId,
          slotCategoryId,
          slotNumber,
          status: overrides[i] ?? "AVAILABLE",
        },
      });
    }
  };

  await createSlots(zoneA.id, sc2W.id, "A", 8, { 8: "BLOCKED" });
  await createSlots(zoneB.id, sc4W.id, "B", 10, { 9: "RESERVED" });
  await createSlots(zoneC.id, scEV.id, "EV", 6, { 6: "MAINTENANCE" });

  // 5b. Second Location (North Campus Annex) for Multi-Area Scope Isolation
  const locNorth = await prisma.parkingLocation.upsert({
    where: { code: "LOC-NORTH" },
    update: {},
    create: {
      code: "LOC-NORTH",
      name: "North Campus Annex",
      address: "North Gate Sector 18",
      operatingHours: "06:00 - 23:00",
      totalCapacity: 8,
    },
  });
  const northFloor = await prisma.parkingFloor.upsert({
    where: { locationId_floorCode: { locationId: locNorth.id, floorCode: "G" } },
    update: {},
    create: { locationId: locNorth.id, floorCode: "G", name: "Ground Level", sortOrder: 1 },
  });
  const northZone = await prisma.parkingZone.upsert({
    where: { floorId_code: { floorId: northFloor.id, code: "ZN" } },
    update: {},
    create: { floorId: northFloor.id, code: "ZN", name: "Zone N (North 4W)" },
  });
  await createSlots(northZone.id, sc4W.id, "N", 8);

  // Assign Area Super Admins & Facility Admin to their respective locations (idempotent)
  const areaMainUserId = usersMap["area.main@parkflow.local"];
  const areaNorthUserId = usersMap["area.north@parkflow.local"];
  const facilityAdminUserId = usersMap["admin@parkflow.local"];
  const globalAdminId = usersMap["superadmin@parkflow.local"];
  if (areaMainUserId) {
    const existingMainScope = await prisma.adminScopeAssignment.count({ where: { userId: areaMainUserId } });
    if (existingMainScope === 0) {
      await prisma.adminScopeAssignment.create({
        data: { userId: areaMainUserId, scope: "LOCATION", locationId: loc.id, assignedBy: globalAdminId },
      });
    }
  }
  if (areaNorthUserId) {
    const existingNorthScope = await prisma.adminScopeAssignment.count({ where: { userId: areaNorthUserId } });
    if (existingNorthScope === 0) {
      await prisma.adminScopeAssignment.create({
        data: { userId: areaNorthUserId, scope: "LOCATION", locationId: locNorth.id, assignedBy: globalAdminId },
      });
    }
  }
  if (facilityAdminUserId) {
    await prisma.staff.updateMany({
      where: { userId: facilityAdminUserId, locationId: null },
      data: { locationId: loc.id, designation: "Facility Admin (Main)" },
    });
    const existingAdminScope = await prisma.adminScopeAssignment.count({ where: { userId: facilityAdminUserId } });
    if (existingAdminScope === 0) {
      await prisma.adminScopeAssignment.create({
        data: { userId: facilityAdminUserId, scope: "LOCATION", locationId: loc.id, assignedBy: globalAdminId },
      });
    }
  }

  // 6. Gates & Devices
  const entryGate = await prisma.gate.upsert({
    where: { code: "GATE-IN-1" },
    update: {},
    create: { locationId: loc.id, code: "GATE-IN-1", name: "Main Entry Gate 1", type: "ENTRY" },
  });
  await prisma.gate.upsert({
    where: { code: "GATE-OUT-1" },
    update: {},
    create: { locationId: loc.id, code: "GATE-OUT-1", name: "Main Exit Gate 1", type: "EXIT" },
  });

  await prisma.device.upsert({
    where: { deviceCode: "DEV-ANPR-01" },
    update: {},
    create: {
      deviceCode: "DEV-ANPR-01",
      name: "Entry ANPR Camera 1",
      type: "ANPR_CAMERA",
      gateId: entryGate.id,
      apiKeyHash: crypto.createHash("sha256").update("demo-device-key-01").digest("hex"),
    },
  });

  // 7. Payment Methods & Rate Plans
  for (const pm of [
    { code: "CASH", name: "Cash", isDigital: false },
    { code: "UPI", name: "UPI (Test Gateway)", isDigital: true },
    { code: "CARD", name: "Card (Test Gateway)", isDigital: true },
  ]) {
    await prisma.paymentMethod.upsert({
      where: { code: pm.code },
      update: {},
      create: pm,
    });
  }

  const existingRates = await prisma.ratePlan.count();
  if (existingRates === 0) {
    await prisma.ratePlan.createMany({
      data: [
        { locationId: loc.id, vehicleCategoryId: cat2W.id, name: "Standard 2W Tariff", graceMinutes: 15, hourlyRate: 20, dailyMaxRate: 120, lostTicketFee: 250, taxPercent: 0 },
        { locationId: loc.id, vehicleCategoryId: cat4W.id, name: "Standard 4W Tariff", graceMinutes: 15, hourlyRate: 50, dailyMaxRate: 350, lostTicketFee: 500, taxPercent: 0 },
        { locationId: loc.id, vehicleCategoryId: catEV.id, name: "EV Charging + Parking", graceMinutes: 15, hourlyRate: 70, dailyMaxRate: 450, lostTicketFee: 500, taxPercent: 0 },
      ],
    });
  }

  // 8. Permit Types
  await prisma.permitType.upsert({
    where: { code: "MONTHLY-4W" },
    update: {},
    create: { code: "MONTHLY-4W", name: "Monthly Pass (4W)", durationDays: 30, price: 2500 },
  });
  await prisma.permitType.upsert({
    where: { code: "ANNUAL-2W" },
    update: {},
    create: { code: "ANNUAL-2W", name: "Annual Pass (2W)", durationDays: 365, price: 8000 },
  });

  // 9. Sample Customers & Vehicles
  const cust1 = await prisma.customer.upsert({
    where: { userId: usersMap["customer@parkflow.local"] },
    update: {},
    create: {
      userId: usersMap["customer@parkflow.local"],
      fullName: "Mukesh Chandra",
      phone: "9876543210",
      email: "customer@parkflow.local",
    },
  });

  await prisma.vehicle.upsert({
    where: { registrationNumber: "DL01AB1234" },
    update: {},
    create: {
      registrationNumber: "DL01AB1234",
      categoryId: cat4W.id,
      customerId: cust1.id,
      make: "Hyundai",
      model: "Creta",
      color: "White",
    },
  });
  await prisma.vehicle.upsert({
    where: { registrationNumber: "MH12XY9876" },
    update: {},
    create: {
      registrationNumber: "MH12XY9876",
      categoryId: cat2W.id,
      customerId: cust1.id,
      make: "Honda",
      model: "Activa",
      color: "Blue",
    },
  });

  // 10. Shifts & Assets
  const morningShift = await prisma.shift.findFirst({ where: { name: "Morning Shift" } });
  if (!morningShift) {
    const sh = await prisma.shift.create({
      data: { name: "Morning Shift", startTime: "06:00", endTime: "14:00" },
    });
    const cashierStaff = await prisma.staff.findUnique({ where: { employeeCode: "EMP-007" } });
    if (cashierStaff) {
      await prisma.shiftAssignment.create({
        data: {
          staffId: cashierStaff.id,
          shiftId: sh.id,
          shiftDate: new Date(),
          locationId: loc.id,
          openingCash: 1000,
          status: "ACTIVE",
        },
      });
    }
  }

  const vendor = await prisma.vendor.findFirst({ where: { name: "SecureGate Systems" } });
  if (!vendor) {
    const v = await prisma.vendor.create({
      data: { name: "SecureGate Systems", contact: "9811223344", category: "Barriers & ANPR" },
    });
    await prisma.asset.create({
      data: {
        assetCode: "AST-BAR-01",
        name: "Entry Boom Barrier 1",
        type: "BARRIER",
        locationId: loc.id,
        vendorId: v.id,
        status: "OPERATIONAL",
      },
    });
    const evSlot = await prisma.parkingSlot.findFirst({ where: { slotNumber: "EV-06" } });
    await prisma.asset.create({
      data: {
        assetCode: "AST-EV-06",
        name: "EV Fast Charger Bay 06",
        type: "EV_CHARGER",
        locationId: loc.id,
        slotId: evSlot?.id ?? null,
        vendorId: v.id,
        status: "FAULTY",
      },
    });
  }

  // 11. System Config & Backup Log
  await prisma.systemConfig.upsert({
    where: { key: "DATA_RETENTION_DAYS" },
    update: {},
    create: { key: "DATA_RETENTION_DAYS", value: "365", description: "Audit & session retention policy" },
  });

  console.log("Seeding completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed failed:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
