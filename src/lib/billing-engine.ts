export interface RatePlanInput {
  graceMinutes: number;
  hourlyRate: number;
  dailyMaxRate: number;
  lostTicketFee: number;
  taxPercent: number;
}

export interface FeeCalculationInput {
  entryTime: Date;
  exitTime: Date;
  ratePlan: RatePlanInput;
  isLostTicket?: boolean;
  hasActivePermit?: boolean;
  discountAmount?: number;
}

export interface BillLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  amount: number;
}

export interface FeeCalculationResult {
  durationMinutes: number;
  billableHours: number;
  subtotal: number;
  penaltyAmount: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  lines: BillLineItem[];
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

export function calculateParkingFee(input: FeeCalculationInput): FeeCalculationResult {
  // Poka-Yoke guard: server timestamps must never produce negative parking durations.
  const diffMs = input.exitTime.getTime() - input.entryTime.getTime();
  if (diffMs < 0) {
    throw new Error("Invalid parking duration: exit time cannot precede entry time");
  }

  // Minimum 1 minute billable duration for any valid session; ceiling rounding for hours.
  const durationMinutes = Math.max(1, Math.ceil(diffMs / 60000));
  const { graceMinutes, hourlyRate, dailyMaxRate, lostTicketFee, taxPercent } = input.ratePlan;

  const lines: BillLineItem[] = [];
  let subtotal = 0;
  let billableHours = 0;

  if (input.hasActivePermit) {
    // Active monthly/annual/corporate permits waive standard hourly/daily charges.
    lines.push({
      description: `Permit-covered parking (${durationMinutes} mins)`,
      quantity: 1,
      unitPrice: 0,
      amount: 0,
    });
  } else if (durationMinutes <= graceMinutes) {
    // Grace period applies only to base parking; lost-ticket penalties still apply if triggered.
    lines.push({
      description: `Within ${graceMinutes}-minute grace period (${durationMinutes} mins)`,
      quantity: 1,
      unitPrice: 0,
      amount: 0,
    });
  } else {
    const fullDays = Math.floor(durationMinutes / (24 * 60));
    const remainingMinutes = durationMinutes % (24 * 60);
    const remainingHours = Math.ceil(remainingMinutes / 60);
    billableHours = Math.ceil(durationMinutes / 60);

    if (fullDays > 0) {
      const daysCharge = round2(fullDays * dailyMaxRate);
      subtotal += daysCharge;
      lines.push({
        description: `Full day parking (${fullDays} day${fullDays > 1 ? "s" : ""} @ daily max)`,
        quantity: fullDays,
        unitPrice: dailyMaxRate,
        amount: daysCharge,
      });
    }

    if (remainingHours > 0) {
      const rawRemainingCharge = round2(remainingHours * hourlyRate);
      const cappedRemainingCharge = Math.min(rawRemainingCharge, dailyMaxRate);
      subtotal = round2(subtotal + cappedRemainingCharge);
      lines.push({
        description:
          cappedRemainingCharge < rawRemainingCharge
            ? `Hourly parking (${remainingHours}h, capped at daily max)`
            : `Hourly parking (${remainingHours}h @ ${hourlyRate}/hr)`,
        quantity: remainingHours,
        unitPrice: hourlyRate,
        amount: cappedRemainingCharge,
      });
    }
  }

  const penaltyAmount = input.isLostTicket ? round2(lostTicketFee) : 0;
  if (penaltyAmount > 0) {
    lines.push({
      description: "Lost ticket penalty fee",
      quantity: 1,
      unitPrice: penaltyAmount,
      amount: penaltyAmount,
    });
  }

  const grossBeforeDiscount = round2(subtotal + penaltyAmount);
  const rawDiscount = Math.max(0, input.discountAmount ?? 0);
  const discountAmount = Math.min(round2(rawDiscount), grossBeforeDiscount);

  const taxableBase = round2(grossBeforeDiscount - discountAmount);
  const taxAmount = round2((taxableBase * Math.max(0, taxPercent)) / 100);
  const totalAmount = round2(taxableBase + taxAmount);

  return {
    durationMinutes,
    billableHours,
    subtotal,
    penaltyAmount,
    discountAmount,
    taxAmount,
    totalAmount,
    lines,
  };
}
