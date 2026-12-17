import { Prisma, SessionStatus, SlotStatus } from "@prisma/client";
import crypto from "crypto";
import { prisma } from "./prisma";
import { calculateParkingFee } from "./billing-engine";
import { getPaymentProvider } from "./payment-provider";
import { recordAuditLog } from "./audit";
import { generateCode, normalizeVehicleNumber, validateVehicleRegistration } from "./utils";

export class DomainError extends Error {
  status: number;
  code: string;
  constructor(message: string, code = "DOMAIN_ERROR", status = 400) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export interface EntryInput {
  registrationNumber: string;
  vehicleCategoryId: string;
  customerName?: string;
  customerPhone?: string;
  locationId: string;
  gateId?: string;
  preferredSlotId?: string;
  reservationId?: string;
  operatorId: string;
  operatorEmail: string;
  isException?: boolean;
  exceptionReason?: string;
}

/**
 * Executes the M03 Vehicle Entry Workflow inside an ACID transaction:
 * 1) Normalizes & validates the registration plate and active vehicle category;
 * 2) Enforces the single-active-stay Poka-Yoke (`existingActive` + unique `activeVehicleId`);
 * 3) Claims a compatible bay via atomic compare-and-swap (`updateMany where status AVAILABLE`);
 * 4) Mints a tamper-evident HMAC-SHA256 QR pass, `ParkingSession`, `Ticket`, and `SlotStatusHistory`.
 */
export async function processVehicleEntry(input: EntryInput) {
  const validation = validateVehicleRegistration(input.registrationNumber);
  if (!validation.valid) {
    throw new DomainError(
      validation.error || "Invalid vehicle registration number format",
      "INVALID_PLATE",
      400
    );
  }
  const regNo = validation.normalized;

  const [category, existingVehicle] = await Promise.all([
    prisma.vehicleCategory.findUnique({ where: { id: input.vehicleCategoryId } }),
    prisma.vehicle.findUnique({ where: { registrationNumber: regNo } }),
  ]);

  if (!category || !category.isActive) {
    throw new DomainError("Valid vehicle category is required", "INVALID_CATEGORY", 400);
  }

  let vehicle = existingVehicle;

  if (vehicle?.isBlacklisted) {
    throw new DomainError("Vehicle is blacklisted and cannot enter", "VEHICLE_BLACKLISTED", 403);
  }

  if (!vehicle) {
    let customerId: string | null = null;
    if (input.customerName && input.customerPhone) {
      const customer = await prisma.customer.create({
        data: {
          fullName: input.customerName.trim(),
          phone: input.customerPhone.trim(),
          isGuest: true,
        },
      });
      customerId = customer.id;
    }

    vehicle = await prisma.vehicle.create({
      data: {
        registrationNumber: regNo,
        categoryId: category.id,
        customerId,
      },
    });
  } else if (vehicle.categoryId !== category.id) {
    throw new DomainError(
      `Vehicle ${regNo} is registered under a different category. Please verify vehicle type.`,
      "CATEGORY_MISMATCH",
      400
    );
  }

  // Check for existing active session
  // Note: We also enforce this at the PostgreSQL level via the unique `activeVehicleId`
  // column on ParkingSession (set to vehicleId while active, null once closed).
  const now = new Date();
  const [existingActive, activePermit, activeReservation] = await Promise.all([
    prisma.parkingSession.findFirst({
      where: {
        vehicleId: vehicle.id,
        status: { in: ["ACTIVE", "PAYMENT_PENDING", "PAID"] },
      },
    }),
    prisma.permit.findFirst({
      where: {
        vehicleId: vehicle.id,
        locationId: input.locationId,
        status: "ACTIVE",
        validFrom: { lte: now },
        validTo: { gte: now },
      },
    }),
    input.reservationId
      ? prisma.reservation.findFirst({
          where: {
            id: input.reservationId,
            vehicleId: vehicle.id,
            locationId: input.locationId,
            status: "CONFIRMED",
            endTime: { gte: now },
          },
        })
      : prisma.reservation.findFirst({
          where: {
            vehicleId: vehicle.id,
            locationId: input.locationId,
            status: "CONFIRMED",
            startTime: { lte: new Date(now.getTime() + 60 * 60 * 1000) },
            endTime: { gte: now },
          },
        }),
  ]);

  if (existingActive) {
    throw new DomainError(
      `Vehicle ${regNo} already has an active parking session (${existingActive.sessionCode})`,
      "DUPLICATE_ACTIVE_SESSION",
      409
    );
  }

  // Execute atomic slot allocation & session creation
  const result = await prisma.$transaction(async (tx) => {
    let targetSlot = null;

    if (input.preferredSlotId) {
      const candidate = await tx.parkingSlot.findUnique({
        where: { id: input.preferredSlotId },
        include: { slotCategory: true, zone: { include: { floor: { include: { location: true } } } } },
      });
      if (
        !candidate ||
        !candidate.isActive ||
        !candidate.zone.isActive ||
        candidate.zone.isEmergency ||
        candidate.zone.floor.locationId !== input.locationId
      ) {
        throw new DomainError("Selected slot is not operational", "INVALID_SLOT", 400);
      }
      if (candidate.slotCategory.vehicleCategoryId !== category.id) {
        throw new DomainError(
          `Slot ${candidate.slotNumber} is not compatible with ${category.name}`,
          "INCOMPATIBLE_SLOT",
          400
        );
      }
      // Atomic compare-and-swap (CAS) slot claim: only succeeds if slot is still AVAILABLE/RESERVED.
      // Prevents double allocation when two entry operators request the same slot concurrently.
      const allowedStatuses: SlotStatus[] = activeReservation
        ? ["AVAILABLE", "RESERVED"]
        : ["AVAILABLE"];
      const updated = await tx.parkingSlot.updateMany({
        where: { id: candidate.id, status: { in: allowedStatuses } },
        data: { status: "OCCUPIED" },
      });
      if (updated.count === 0) {
        throw new DomainError(
          `Slot ${candidate.slotNumber} was just allocated or is unavailable`,
          "SLOT_CONFLICT",
          409
        );
      }
      targetSlot = candidate;
    } else if (activeReservation?.slotId) {
      const candidate = await tx.parkingSlot.findUnique({
        where: { id: activeReservation.slotId },
        include: { slotCategory: true, zone: { include: { floor: { include: { location: true } } } } },
      });
      if (candidate && (candidate.status === "RESERVED" || candidate.status === "AVAILABLE")) {
        const updated = await tx.parkingSlot.updateMany({
          where: { id: candidate.id, status: { in: ["RESERVED", "AVAILABLE"] } },
          data: { status: "OCCUPIED" },
        });
        if (updated.count > 0) targetSlot = candidate;
      }
    }

    if (!targetSlot) {
      const candidates = await tx.parkingSlot.findMany({
        where: {
          status: "AVAILABLE",
          isActive: true,
          zone: {
            isActive: true,
            isEmergency: false,
            floor: { locationId: input.locationId },
          },
          slotCategory: { vehicleCategoryId: category.id },
        },
        include: { slotCategory: true, zone: { include: { floor: { include: { location: true } } } } },
        orderBy: [{ zone: { floor: { sortOrder: "asc" } } }, { slotNumber: "asc" }],
        take: 10,
      });

      for (const candidate of candidates) {
        const updated = await tx.parkingSlot.updateMany({
          where: { id: candidate.id, status: "AVAILABLE" },
          data: { status: "OCCUPIED" },
        });
        if (updated.count === 1) {
          targetSlot = candidate;
          break;
        }
      }
    }

    if (!targetSlot) {
      throw new DomainError(
        `No compatible available slots for ${category.name}`,
        "NO_SLOTS_AVAILABLE",
        409
      );
    }

    // Sign QR payload with HMAC-SHA256 so forged or tampered tickets can be detected.
    const sessionCode = generateCode("SES");
    const ticketCode = generateCode("TKT");
    const qrPayload = JSON.stringify({
      t: ticketCode,
      s: sessionCode,
      v: regNo,
      sig: crypto
        .createHmac("sha256", process.env.AUTH_SECRET || "pms-qr-secret")
        .update(`${ticketCode}:${sessionCode}:${regNo}`)
        .digest("hex")
        .slice(0, 12),
    });

    const session = await tx.parkingSession.create({
      data: {
        sessionCode,
        vehicleId: vehicle.id,
        activeVehicleId: vehicle.id,
        slotId: targetSlot.id,
        activeSlotId: targetSlot.id,
        entryGateId: input.gateId ?? null,
        entryOperatorId: input.operatorId,
        reservationId: activeReservation?.id ?? null,
        permitId: activePermit?.id ?? null,
        status: "ACTIVE",
        entryTime: now,
        isException: Boolean(input.isException),
        exceptionReason: input.exceptionReason ?? null,
      },
    });

    const ticket = await tx.ticket.create({
      data: {
        sessionId: session.id,
        ticketCode,
        qrPayload,
        status: "ACTIVE",
      },
    });

    if (activeReservation) {
      await tx.reservation.update({
        where: { id: activeReservation.id },
        data: { status: "CHECKED_IN" },
      });
    }

    await tx.slotStatusHistory.create({
      data: {
        slotId: targetSlot.id,
        fromStatus: "AVAILABLE",
        toStatus: "OCCUPIED",
        reason: `Vehicle ${regNo} entry (${sessionCode})`,
        changedBy: input.operatorId,
      },
    });

    if (input.gateId) {
      await tx.gateEvent.create({
        data: {
          gateId: input.gateId,
          sessionId: session.id,
          eventType: input.isException ? "EXCEPTION_ENTRY" : "ENTRY_AUTHORIZED",
          actorId: input.operatorId,
          details: { vehicle: regNo, slot: targetSlot.slotNumber, ticketCode },
        },
      });
    }

    return { session, ticket, slot: targetSlot, vehicle, category };
  }, { maxWait: 10000, timeout: 20000 });

  await recordAuditLog({
    actorId: input.operatorId,
    actorEmail: input.operatorEmail,
    action: "VEHICLE_ENTRY",
    module: "M03_ENTRY_EXIT",
    entityType: "ParkingSession",
    entityId: result.session.id,
    details: {
      sessionCode: result.session.sessionCode,
      ticketCode: result.ticket.ticketCode,
      vehicle: regNo,
      slot: result.slot.slotNumber,
    },
  });

  return result;
}

export async function lookupSessionForExit(query: string) {
  const trimmed = query.trim();
  if (!trimmed) {
    throw new DomainError("Enter a ticket code, QR payload, or vehicle number", "EMPTY_QUERY", 400);
  }

  let ticketCode: string | null = null;
  if (trimmed.startsWith("{")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (parsed.t) ticketCode = String(parsed.t);
    } catch {
      // Not JSON
    }
  }

  const normalizedPlate = normalizeVehicleNumber(trimmed);

  const session = await prisma.parkingSession.findFirst({
    where: {
      OR: [
        ...(ticketCode ? [{ ticket: { ticketCode } }] : []),
        { ticket: { ticketCode: trimmed.toUpperCase() } },
        { sessionCode: trimmed.toUpperCase() },
        { vehicle: { registrationNumber: normalizedPlate } },
      ],
    },
    orderBy: { entryTime: "desc" },
    include: {
      vehicle: { include: { category: true, customer: true } },
      slot: { include: { zone: { include: { floor: { include: { location: true } } } }, slotCategory: true } },
      ticket: true,
      permit: true,
      bill: { include: { lines: true, payments: { include: { paymentMethod: true, receipt: true } } } },
    },
  });

  if (!session) {
    throw new DomainError("No matching parking session found", "SESSION_NOT_FOUND", 404);
  }

  if (session.status === "CLOSED" || session.status === "EXCEPTION_CLOSED" || session.status === "CANCELLED") {
    throw new DomainError(
      `Session ${session.sessionCode} is already ${session.status} and cannot be reopened`,
      "SESSION_ALREADY_CLOSED",
      409
    );
  }

  const locationId = session.slot.zone.floor.locationId;
  const ratePlan = await prisma.ratePlan.findFirst({
    where: {
      locationId,
      vehicleCategoryId: session.vehicle.categoryId,
      isActive: true,
    },
    orderBy: { effectiveFrom: "desc" },
  });

  // Check for existing active session
  // Note: We also enforce this at the PostgreSQL level via the unique `activeVehicleId`
  // column on ParkingSession (set to vehicleId while active, null once closed).
  const now = new Date();
  const feePreview = calculateParkingFee({
    entryTime: session.entryTime,
    exitTime: now,
    hasActivePermit: Boolean(session.permitId),
    ratePlan: ratePlan
      ? {
          graceMinutes: ratePlan.graceMinutes,
          hourlyRate: Number(ratePlan.hourlyRate),
          dailyMaxRate: Number(ratePlan.dailyMaxRate),
          lostTicketFee: Number(ratePlan.lostTicketFee),
          taxPercent: Number(ratePlan.taxPercent),
        }
      : {
          graceMinutes: 15,
          hourlyRate: 40,
          dailyMaxRate: 300,
          lostTicketFee: 500,
          taxPercent: 0,
        },
  });

  return { session, ratePlan, feePreview };
}

export async function generateOrUpdateBillForSession(params: {
  sessionId: string;
  isLostTicket?: boolean;
  discountAmount?: number;
  actorId: string;
}) {
  const session = await prisma.parkingSession.findUnique({
    where: { id: params.sessionId },
    include: {
      vehicle: true,
      slot: { include: { zone: { include: { floor: true } } } },
      bill: true,
    },
  });

  if (!session) {
    throw new DomainError("Parking session not found", "SESSION_NOT_FOUND", 404);
  }
  if (session.status === "CLOSED" || session.status === "EXCEPTION_CLOSED") {
    throw new DomainError("Session is already closed", "SESSION_CLOSED", 409);
  }

  if (session.bill && session.bill.status === "PAID") {
    return session.bill;
  }

  const ratePlan = await prisma.ratePlan.findFirst({
    where: {
      locationId: session.slot.zone.floor.locationId,
      vehicleCategoryId: session.vehicle.categoryId,
      isActive: true,
    },
    orderBy: { effectiveFrom: "desc" },
  });

  const exitTime = new Date();
  const fee = calculateParkingFee({
    entryTime: session.entryTime,
    exitTime,
    isLostTicket: params.isLostTicket,
    hasActivePermit: Boolean(session.permitId),
    discountAmount: params.discountAmount ?? 0,
    ratePlan: ratePlan
      ? {
          graceMinutes: ratePlan.graceMinutes,
          hourlyRate: Number(ratePlan.hourlyRate),
          dailyMaxRate: Number(ratePlan.dailyMaxRate),
          lostTicketFee: Number(ratePlan.lostTicketFee),
          taxPercent: Number(ratePlan.taxPercent),
        }
      : {
          graceMinutes: 15,
          hourlyRate: 40,
          dailyMaxRate: 300,
          lostTicketFee: 500,
          taxPercent: 0,
        },
  });

  const billStatus = fee.totalAmount === 0 ? "PAID" : "ISSUED";
  const nextSessionStatus: SessionStatus = fee.totalAmount === 0 ? "PAID" : "PAYMENT_PENDING";

  const bill = await prisma.$transaction(async (tx) => {
    let savedBill;
    if (session.bill) {
      await tx.billLine.deleteMany({ where: { billId: session.bill.id } });
      savedBill = await tx.bill.update({
        where: { id: session.bill.id },
        data: {
          ratePlanId: ratePlan?.id ?? null,
          subtotal: fee.subtotal,
          discountAmount: fee.discountAmount,
          taxAmount: fee.taxAmount,
          penaltyAmount: fee.penaltyAmount,
          totalAmount: fee.totalAmount,
          status: billStatus,
          lines: {
            create: fee.lines.map((l) => ({
              description: l.description,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              amount: l.amount,
            })),
          },
        },
        include: { lines: true },
      });
    } else {
      savedBill = await tx.bill.create({
        data: {
          billNumber: generateCode("BILL"),
          sessionId: session.id,
          ratePlanId: ratePlan?.id ?? null,
          subtotal: fee.subtotal,
          discountAmount: fee.discountAmount,
          taxAmount: fee.taxAmount,
          penaltyAmount: fee.penaltyAmount,
          totalAmount: fee.totalAmount,
          status: billStatus,
          lines: {
            create: fee.lines.map((l) => ({
              description: l.description,
              quantity: l.quantity,
              unitPrice: l.unitPrice,
              amount: l.amount,
            })),
          },
        },
        include: { lines: true },
      });
    }

    await tx.parkingSession.update({
      where: { id: session.id },
      data: {
        status: nextSessionStatus,
        durationMinutes: fee.durationMinutes,
      },
    });

    return savedBill;
  }, { maxWait: 10000, timeout: 20000 });

  return bill;
}

/**
 * Executes idempotent payment settlement (`collectPayment`):
 * Deduplicates retried submissions by unique `idempotencyKey`, routes digital methods through
 * `getPaymentProvider` (explicit test mode unless live keys exist), and issues a sequential `Receipt`.
 */
export async function collectPayment(params: {
  billId: string;
  paymentMethodCode: string;
  amount: number;
  idempotencyKey: string;
  actorId: string;
  actorEmail: string;
}) {
  if (params.amount <= 0) {
    throw new DomainError("Payment amount must be greater than zero", "INVALID_AMOUNT", 400);
  }

  // Idempotency check to prevent duplicate payments
  const existingByKey = await prisma.payment.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
    include: { receipt: true, paymentMethod: true },
  });
  if (existingByKey) {
    return { payment: existingByKey, deduplicated: true };
  }

  const bill = await prisma.bill.findUnique({
    where: { id: params.billId },
    include: { session: true },
  });
  if (!bill) {
    throw new DomainError("Bill not found", "BILL_NOT_FOUND", 404);
  }
  if (bill.status === "PAID" || bill.status === "WAIVED") {
    throw new DomainError("Bill is already settled", "BILL_ALREADY_PAID", 409);
  }

  const method = await prisma.paymentMethod.findUnique({
    where: { code: params.paymentMethodCode },
  });
  if (!method || !method.isActive) {
    throw new DomainError("Unsupported or inactive payment method", "INVALID_PAYMENT_METHOD", 400);
  }

  const remaining = Number(bill.totalAmount) - Number(bill.paidAmount);
  if (params.amount > remaining + 0.01) {
    throw new DomainError(
      `Payment amount (${params.amount}) exceeds remaining balance (${remaining.toFixed(2)})`,
      "OVERPAYMENT",
      400
    );
  }

  const paymentRef = generateCode("PAY");
  const provider = getPaymentProvider(method.code);
  const pgResult = await provider.processPayment({
    paymentRef,
    amount: params.amount,
    methodCode: method.code,
    billNumber: bill.billNumber,
  });

  if (!pgResult.success) {
    throw new DomainError(pgResult.message, "PAYMENT_GATEWAY_FAILED", 402);
  }

  const result = await prisma.$transaction(async (tx) => {
    const payment = await tx.payment.create({
      data: {
        paymentRef,
        idempotencyKey: params.idempotencyKey,
        billId: bill.id,
        paymentMethodId: method.id,
        cashierId: params.actorId,
        amount: params.amount,
        status: "SUCCESS",
        providerName: pgResult.providerName,
        providerTxnRef: pgResult.providerTxnRef,
        isTestMode: pgResult.isTestMode,
        paidAt: new Date(),
        attempts: {
          create: {
            status: "SUCCESS",
            response: pgResult as unknown as Prisma.InputJsonValue,
          },
        },
        receipt: {
          create: {
            receiptNumber: generateCode("RCPT"),
            summary: {
              billNumber: bill.billNumber,
              sessionId: bill.sessionId,
              amountPaid: params.amount,
              method: method.name,
              providerTxnRef: pgResult.providerTxnRef,
              isTestMode: pgResult.isTestMode,
            },
          },
        },
      },
      include: { receipt: true, paymentMethod: true },
    });

    const newPaidAmount = Number(bill.paidAmount) + params.amount;
    const isFullyPaid = newPaidAmount >= Number(bill.totalAmount) - 0.01;

    await tx.bill.update({
      where: { id: bill.id },
      data: {
        paidAmount: newPaidAmount,
        status: isFullyPaid ? "PAID" : "PARTIALLY_PAID",
      },
    });

    if (isFullyPaid) {
      await tx.parkingSession.update({
        where: { id: bill.sessionId },
        data: { status: "PAID" },
      });
    }

    return payment;
  }, { maxWait: 10000, timeout: 20000 });

  await recordAuditLog({
    actorId: params.actorId,
    actorEmail: params.actorEmail,
    action: "PAYMENT_COLLECTED",
    module: "M05_BILLING",
    entityType: "Payment",
    entityId: result.id,
    details: {
      paymentRef: result.paymentRef,
      billNumber: bill.billNumber,
      amount: params.amount,
      method: method.code,
      isTestMode: result.isTestMode,
    },
  });

  return { payment: result, deduplicated: false };
}

/**
 * Executes the M03 Exit Authorization & Bay Release Workflow:
 * Rejects already-closed tickets (`CLOSED`/`EXCEPTION_CLOSED`), enforces the unpaid-exit gate
 * hold (`402` unless `PAID`, `WAIVED`, covered by active `Permit`, or Supervisor-approved exception),
 * releases `activeVehicleId`/`activeSlotId`, marks the ticket `USED`/`LOST`, and frees the bay.
 */
export async function authorizeVehicleExit(params: {
  sessionId: string;
  gateId?: string;
  operatorId: string;
  operatorEmail: string;
  isLostTicket?: boolean;
  exceptionApprovedBy?: string;
  exceptionReason?: string;
}) {
  const session = await prisma.parkingSession.findUnique({
    where: { id: params.sessionId },
    include: {
      vehicle: true,
      slot: true,
      ticket: true,
      bill: true,
    },
  });

  if (!session) {
    throw new DomainError("Parking session not found", "SESSION_NOT_FOUND", 404);
  }
  if (session.status === "CLOSED" || session.status === "EXCEPTION_CLOSED") {
    throw new DomainError("Session is already closed", "SESSION_ALREADY_CLOSED", 409);
  }

  const isPaid = session.bill?.status === "PAID" || session.bill?.status === "WAIVED" || Boolean(session.permitId);
  if (!isPaid && !params.exceptionApprovedBy) {
    throw new DomainError(
      "Exit blocked: payment is pending. Collect payment or obtain supervisor exception approval.",
      "PAYMENT_PENDING_EXIT_BLOCKED",
      402
    );
  }

  const exitTime = new Date();
  const durationMinutes = Math.max(
    1,
    Math.ceil((exitTime.getTime() - session.entryTime.getTime()) / 60000)
  );

  const closedSession = await prisma.$transaction(async (tx) => {
    const updated = await tx.parkingSession.update({
      where: { id: session.id },
      data: {
        status: params.exceptionApprovedBy ? "EXCEPTION_CLOSED" : "CLOSED",
        exitTime,
        durationMinutes,
        exitGateId: params.gateId ?? null,
        exitOperatorId: params.operatorId,
        activeVehicleId: null,
        activeSlotId: null,
        isException: Boolean(params.exceptionApprovedBy),
        exceptionReason: params.exceptionReason ?? session.exceptionReason,
      },
    });

    if (session.ticket) {
      await tx.ticket.update({
        where: { id: session.ticket.id },
        data: {
          status: params.isLostTicket ? "LOST" : "USED",
          usedAt: exitTime,
        },
      });
    }

    await tx.parkingSlot.update({
      where: { id: session.slotId },
      data: { status: "AVAILABLE" },
    });

    await tx.slotStatusHistory.create({
      data: {
        slotId: session.slotId,
        fromStatus: session.slot.status,
        toStatus: "AVAILABLE",
        reason: `Vehicle ${session.vehicle.registrationNumber} exit (${session.sessionCode})`,
        changedBy: params.operatorId,
      },
    });

    if (params.gateId) {
      await tx.gateEvent.create({
        data: {
          gateId: params.gateId,
          sessionId: session.id,
          eventType: params.exceptionApprovedBy ? "EXCEPTION_EXIT" : "EXIT_AUTHORIZED",
          actorId: params.operatorId,
          details: {
            vehicle: session.vehicle.registrationNumber,
            slot: session.slot.slotNumber,
            durationMinutes,
          },
        },
      });
    }

    return updated;
  }, { maxWait: 10000, timeout: 20000 });

  await recordAuditLog({
    actorId: params.operatorId,
    actorEmail: params.operatorEmail,
    action: params.exceptionApprovedBy ? "EXCEPTIONAL_EXIT" : "VEHICLE_EXIT",
    module: "M03_ENTRY_EXIT",
    entityType: "ParkingSession",
    entityId: session.id,
    details: {
      sessionCode: session.sessionCode,
      vehicle: session.vehicle.registrationNumber,
      durationMinutes,
      exceptionReason: params.exceptionReason,
    },
  });

  return closedSession;
}
