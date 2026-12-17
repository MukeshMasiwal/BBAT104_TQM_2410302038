"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDuration, validateVehicleRegistration } from "@/lib/utils";
import { QrCameraScanner } from "@/components/modules/qr-camera-scanner";
import { QrCode, Search, Printer, CheckCircle2, AlertCircle, LogIn, LogOut, Camera } from "lucide-react";

interface Props {
  locations: { id: string; name: string; code: string }[];
  vehicleCategories: { id: string; name: string; code: string }[];
  gates: { id: string; name: string; code: string; type: string; locationId: string }[];
  paymentMethods: { id: string; code: string; name: string; isDigital: boolean }[];
  canApproveException: boolean;
  canCollectPayment: boolean;
}

export function EntryExitClient({
  locations,
  vehicleCategories,
  gates,
  paymentMethods,
  canApproveException,
  canCollectPayment,
}: Props) {
  const [tab, setTab] = useState<"entry" | "exit" | "sessions">("entry");

  // Entry state
  const [regNo, setRegNo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [gateId, setGateId] = useState(
    gates.find(
      (g) =>
        g.locationId === (locations[0]?.id ?? "") &&
        (g.type === "ENTRY" || g.type === "BIDIRECTIONAL")
    )?.id ?? ""
  );
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState("");
  const [issuedTicket, setIssuedTicket] = useState<{
    session: { id: string; sessionCode: string; entryTime: string };
    ticket: { id: string; ticketCode: string; qrPayload: string };
    slot: {
      slotNumber: string;
      zone?: {
        name?: string;
        code?: string;
        floor?: {
          name?: string;
          location?: { name: string; code: string };
        };
      };
    };
    vehicle: { registrationNumber: string };
    category: { name: string; code?: string };
    qrDataUrl: string;
  } | null>(null);

  // Exit state
  const [lookupQuery, setLookupQuery] = useState("");
  const [showScanner, setShowScanner] = useState(false);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [exitError, setExitError] = useState("");
  const [exitSuccess, setExitSuccess] = useState("");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [exitData, setExitData] = useState<any>(null);
  const [isLostTicket, setIsLostTicket] = useState(false);
  const [payMethodCode, setPayMethodCode] = useState(paymentMethods[0]?.code ?? "CASH");
  const [exceptionReason, setExceptionReason] = useState("");
  const [exitBusy, setExitBusy] = useState(false);

  // Reservation QR verification state (Cashier gate check-in)
  const [resQrInput, setResQrInput] = useState("");
  const [showResScanner, setShowResScanner] = useState(false);
  const [resVerifyLoading, setResVerifyLoading] = useState(false);
  const [resVerifyError, setResVerifyError] = useState("");
  const [verifiedReservation, setVerifiedReservation] = useState<{
    id: string;
    reservationCode: string;
    status: string;
    customerName: string;
    vehicleRegistrationNumber: string;
    vehicleCategoryId: string;
    vehicleCategoryName: string;
    locationId: string;
    locationName: string;
    locationCode: string;
    slotNumber: string | null;
    startTime: string;
    endTime: string;
  } | null>(null);

  // Active sessions list
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [sessions, setSessions] = useState<any[]>([]);
  const [sessionFilter, setSessionFilter] = useState("");

  async function loadSessions() {
    const res = await fetch(`/api/sessions?q=${encodeURIComponent(sessionFilter)}&pageSize=25`);
    if (res.ok) {
      const d = await res.json();
      setSessions(d.items || []);
    }
  }

  useEffect(() => {
    if (tab === "sessions") {
      fetch(`/api/sessions?q=${encodeURIComponent(sessionFilter)}&pageSize=25`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (d) setSessions(d.items || []);
        });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  async function handleVerifyReservationQr(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setResVerifyError("");
    setVerifiedReservation(null);
    if (!resQrInput.trim()) {
      setResVerifyError("Scan or paste a customer reservation QR code first.");
      return;
    }
    setResVerifyLoading(true);
    try {
      const res = await fetch("/api/reservations/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ qrPayload: resQrInput.trim(), checkIn: false }),
      });
      const d = await res.json();
      if (!res.ok) {
        setResVerifyError(d.error || "Reservation QR verification failed");
        return;
      }
      setVerifiedReservation(d.reservation);
    } finally {
      setResVerifyLoading(false);
    }
  }

  async function handleCheckInReservation() {
    if (!verifiedReservation) return;
    setResVerifyError("");
    setEntryError("");
    setIssuedTicket(null);
    setResVerifyLoading(true);
    try {
      const matchingGate = gates.find(
        (g) =>
          g.locationId === verifiedReservation.locationId &&
          (g.type === "ENTRY" || g.type === "BIDIRECTIONAL")
      );
      const res = await fetch("/api/reservations/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          qrPayload: resQrInput.trim(),
          gateId: matchingGate?.id,
          checkIn: true,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setResVerifyError(d.error || "Reservation check-in failed");
        return;
      }
      setIssuedTicket(d);
      setVerifiedReservation(null);
      setResQrInput("");
    } finally {
      setResVerifyLoading(false);
    }
  }

  async function handleEntrySubmit(e: React.FormEvent) {
    e.preventDefault();
    setEntryError("");
    setIssuedTicket(null);

    const plateCheck = validateVehicleRegistration(regNo);
    if (!plateCheck.valid) {
      setEntryError(plateCheck.error || "Invalid vehicle registration number format.");
      return;
    }
    if (!categoryId) {
      setEntryError("Please select the vehicle category.");
      return;
    }

    setEntryLoading(true);
    try {
      const res = await fetch("/api/sessions/entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationNumber: plateCheck.normalized,
          vehicleCategoryId: categoryId,
          locationId,
          gateId: gateId || undefined,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setIssuedTicket(null);
        setEntryError(data.error || "Entry failed");
        return;
      }
      setIssuedTicket(data);
      setRegNo("");
      setCustomerName("");
      setCustomerPhone("");
    } catch {
      setIssuedTicket(null);
      setEntryError("Network error while creating entry");
    } finally {
      setEntryLoading(false);
    }
  }

  async function handleLookup(e?: React.FormEvent) {
    if (e) e.preventDefault();
    setExitError("");
    setExitSuccess("");
    setExitData(null);
    setLookupLoading(true);
    try {
      const res = await fetch(`/api/sessions/lookup?q=${encodeURIComponent(lookupQuery)}`);
      const data = await res.json();
      if (!res.ok) {
        setExitError(data.error || "Session lookup failed");
        return;
      }
      setExitData(data);
    } catch {
      setExitError("Network error during lookup");
    } finally {
      setLookupLoading(false);
    }
  }

  async function handleGenerateBill() {
    if (!exitData?.session?.id) return;
    setExitError("");
    setExitBusy(true);
    try {
      const res = await fetch("/api/billing/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: exitData.session.id,
          isLostTicket,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExitError(data.error || "Failed to generate bill");
        return;
      }
      await handleLookup();
    } finally {
      setExitBusy(false);
    }
  }

  async function handleCollectPayment() {
    if (!exitData?.session?.bill) return;
    setExitError("");
    setExitBusy(true);
    try {
      const bill = exitData.session.bill;
      const remaining = Math.max(0, Number(bill.totalAmount) - Number(bill.paidAmount));
      const res = await fetch("/api/billing/pay", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          billId: bill.id,
          paymentMethodCode: payMethodCode,
          amount: remaining,
          idempotencyKey: `PAY-${bill.id}-${Date.now()}`,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExitError(data.error || "Payment failed");
        return;
      }
      await handleLookup();
    } finally {
      setExitBusy(false);
    }
  }

  async function handleAuthorizeExit(isExceptionExit = false) {
    if (!exitData?.session?.id) return;
    setExitError("");
    setExitSuccess("");
    setExitBusy(true);
    try {
      const exitGate = gates.find((g) => g.type === "EXIT" || g.type === "BIDIRECTIONAL");
      const res = await fetch("/api/sessions/exit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          sessionId: exitData.session.id,
          gateId: exitGate?.id,
          isLostTicket,
          isExceptionExit,
          exceptionReason: isExceptionExit ? exceptionReason : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExitError(data.error || "Exit authorization failed");
        return;
      }
      setExitSuccess(
        `Exit authorized for ${exitData.session.vehicle.registrationNumber}. Slot ${exitData.session.slot.slotNumber} is now AVAILABLE.`
      );
      setExitData(null);
      setLookupQuery("");
      setIsLostTicket(false);
      setExceptionReason("");
    } finally {
      setExitBusy(false);
    }
  }

  const entryGatesForLocation = gates.filter(
    (g) =>
      g.locationId === locationId &&
      (g.type === "ENTRY" || g.type === "BIDIRECTIONAL")
  );

  const selectedLocationObj = locations.find((l) => l.id === locationId);

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <Button
          variant={tab === "entry" ? "primary" : "outline"}
          onClick={() => setTab("entry")}
        >
          <LogIn className="h-4 w-4" /> Vehicle Entry & QR Ticket
        </Button>
        <Button
          variant={tab === "exit" ? "primary" : "outline"}
          onClick={() => setTab("exit")}
        >
          <LogOut className="h-4 w-4" /> Exit Verification & Settlement
        </Button>
        <Button
          variant={tab === "sessions" ? "primary" : "outline"}
          onClick={() => setTab("sessions")}
        >
          <QrCode className="h-4 w-4" /> Active & Recent Sessions
        </Button>
      </div>

      {tab === "entry" && (
        <div className="space-y-6">
          {/* Customer Reservation QR Verification Panel */}
          <Card className="no-print">
            <CardHeader>
              <CardTitle>Verify Customer Reservation QR Pass</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <form onSubmit={handleVerifyReservationQr} className="flex flex-col sm:flex-row gap-2.5">
                <Input
                  value={resQrInput}
                  onChange={(e) => setResQrInput(e.target.value)}
                  placeholder="Scan or paste Reservation QR token (PF-RES-V1:...)"
                  className="flex-1 font-mono text-xs"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowResScanner((prev) => !prev)}
                >
                  <Camera className="h-4 w-4" /> {showResScanner ? "Hide Camera" : "Scan QR"}
                </Button>
                <Button type="submit" disabled={resVerifyLoading} data-testid="verify-res-qr-btn">
                  <Search className="h-4 w-4" />{" "}
                  {resVerifyLoading ? "Verifying..." : "Verify Reservation QR"}
                </Button>
              </form>

              {showResScanner && (
                <QrCameraScanner
                  onScanSuccess={(decoded) => {
                    setResQrInput(decoded);
                    setShowResScanner(false);
                  }}
                  onClose={() => setShowResScanner(false)}
                />
              )}

              {resVerifyError && (
                <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{resVerifyError}</span>
                </div>
              )}

              {verifiedReservation && (
                <div
                  data-testid="verified-reservation-card"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs"
                >
                  <div className="space-y-1 text-emerald-950">
                    <div className="font-semibold flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      <span>
                        Valid Booking {verifiedReservation.reservationCode} —{" "}
                        {verifiedReservation.customerName}
                      </span>
                    </div>
                    <div>
                      Vehicle: <strong className="font-mono">{verifiedReservation.vehicleRegistrationNumber}</strong>{" "}
                      ({verifiedReservation.vehicleCategoryName}) · Facility:{" "}
                      <strong>{verifiedReservation.locationName}</strong> ({verifiedReservation.locationCode})
                    </div>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    disabled={resVerifyLoading}
                    data-testid="checkin-res-qr-btn"
                    onClick={handleCheckInReservation}
                  >
                    Check In &amp; Issue Gate Ticket
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          <div className="grid gap-6 lg:grid-cols-2 print:block">
          <Card className="no-print">
            <CardHeader>
              <CardTitle>Register Vehicle Entry</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleEntrySubmit} className="space-y-4">
                {entryError && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                    <AlertCircle className="h-4 w-4 shrink-0" />
                    <span>{entryError}</span>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">
                    Vehicle Registration Number *
                  </label>
                  <Input
                    required
                    value={regNo}
                    onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                    placeholder="e.g. DL01AB1234 or 22BH1234AA"
                  />
                  <p className="text-[11px] text-slate-500">
                    Supports Indian Standard (DL01AB1234), Legacy (MH011234 / DEB1234), and Bharat Series (22BH1234AA).
                  </p>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Vehicle Category *</label>
                    <select
                      required
                      aria-label="Vehicle Category"
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
                      <option value="">Select vehicle category...</option>
                      {vehicleCategories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Parking Location *</label>
                    <select
                      required
                      aria-label="Parking Location"
                      value={locationId}
                      onChange={(e) => {
                        const nextLoc = e.target.value;
                        setLocationId(nextLoc);
                        const matchingGate = gates.find(
                          (g) =>
                            g.locationId === nextLoc &&
                            (g.type === "ENTRY" || g.type === "BIDIRECTIONAL")
                        );
                        setGateId(matchingGate?.id ?? "");
                      }}
                      className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
                      {locations.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">Entry Gate</label>
                  <select
                    aria-label="Entry Gate"
                    value={gateId}
                    onChange={(e) => setGateId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Auto / Default Gate</option>
                    {entryGatesForLocation.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name} ({g.code})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Driver Name (Optional)</label>
                    <Input
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Walk-in driver"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Phone (Optional)</label>
                    <Input
                      value={customerPhone}
                      onChange={(e) => setCustomerPhone(e.target.value)}
                      placeholder="9876543210"
                    />
                  </div>
                </div>

                <Button type="submit" disabled={entryLoading} className="w-full">
                  {entryLoading ? "Allocating Slot & Generating QR..." : "Authorize Entry & Issue QR Ticket"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="print:border-0 print:shadow-none">
            <CardHeader className="no-print">
              <CardTitle>Issued QR Parking Ticket</CardTitle>
            </CardHeader>
            <CardContent className="print:p-0">
              {issuedTicket ? (
                <div className="space-y-4 text-center">
                  <div className="no-print inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Entry Authorized
                  </div>

                  {/* Clean Printable QR Ticket Container */}
                  <div
                    id="printable-qr-ticket"
                    data-testid="printable-qr-ticket"
                    className="rounded-xl border border-slate-300 bg-white p-5 text-center space-y-4 mx-auto max-w-sm"
                  >
                    <div className="border-b border-dashed border-slate-300 pb-3">
                      <div className="inline-flex items-center justify-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-slate-900 text-white text-xs font-bold">
                          PF
                        </span>
                        <div className="text-left">
                          <div className="text-sm font-bold text-slate-900 leading-tight">
                            ParkFlow TQM
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-slate-500">
                            Official Parking QR Ticket
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-center">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={issuedTicket.qrDataUrl}
                        alt="Parking Ticket QR Code"
                        className="h-48 w-48 rounded-lg border border-slate-300 p-2 bg-white"
                      />
                    </div>

                    <div className="rounded-lg border border-slate-200 bg-slate-50 print:bg-white p-3.5 text-left text-xs space-y-1.5">
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Vehicle Reg No:</span>
                        <span className="font-mono font-bold text-slate-900">
                          {issuedTicket.vehicle.registrationNumber}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Vehicle Category:</span>
                        <span className="font-medium text-slate-800">{issuedTicket.category.name}</span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Parking Location:</span>
                        <span className="font-medium text-slate-800 text-right">
                          {issuedTicket.slot.zone?.floor?.location?.name ??
                            selectedLocationObj?.name ??
                            "Main Facility"}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Allocated Slot:</span>
                        <span className="font-mono font-bold text-blue-700 print:text-black">
                          {issuedTicket.slot.slotNumber}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Entry Date &amp; Time:</span>
                        <span className="font-medium text-slate-800 text-right">
                          {new Date(issuedTicket.session.entryTime).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <div className="border-t border-dashed border-slate-300 pt-1.5 mt-1.5 flex justify-between gap-2">
                        <span className="text-slate-500">Ticket ID:</span>
                        <span className="font-mono font-semibold text-slate-900">
                          {issuedTicket.ticket.ticketCode}
                        </span>
                      </div>
                      <div className="flex justify-between gap-2">
                        <span className="text-slate-500">Session ID:</span>
                        <span className="font-mono text-slate-800">
                          {issuedTicket.session.sessionCode}
                        </span>
                      </div>
                    </div>

                    <p className="text-[10px] text-slate-500 border-t border-dashed border-slate-300 pt-2">
                      Retain this QR ticket for exit verification &amp; billing settlement.
                    </p>
                  </div>

                  <Button
                    type="button"
                    variant="outline"
                    data-testid="print-qr-ticket-btn"
                    onClick={() => window.print()}
                    className="no-print w-full max-w-sm"
                  >
                    <Printer className="h-4 w-4" /> Print QR Ticket
                  </Button>
                </div>
              ) : (
                <div className="no-print py-12 text-center text-sm text-slate-500">
                  Submit a vehicle entry on the left to allocate a compatible slot and generate a QR ticket.
                </div>
              )}
            </CardContent>
          </Card>
          </div>
        </div>
      )}

      {tab === "exit" && (
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Retrieve Active Session (QR / Ticket / Vehicle Number)</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleLookup} className="flex flex-col sm:flex-row gap-3">
                <Input
                  value={lookupQuery}
                  onChange={(e) => setLookupQuery(e.target.value)}
                  placeholder="Scan QR payload, enter Ticket Code (TKT-...) or Vehicle No (DL01AB1234)"
                  className="flex-1"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowScanner((prev) => !prev)}
                >
                  <Camera className="h-4 w-4" /> {showScanner ? "Hide Camera" : "Scan QR"}
                </Button>
                <Button type="submit" disabled={lookupLoading}>
                  <Search className="h-4 w-4" /> {lookupLoading ? "Searching..." : "Lookup Session"}
                </Button>
              </form>

              {showScanner && (
                <QrCameraScanner
                  onScanSuccess={(decoded) => {
                    setLookupQuery(decoded);
                    setShowScanner(false);
                  }}
                  onClose={() => setShowScanner(false)}
                />
              )}

              {exitError && (
                <div className="mt-4 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0" />
                  <span>{exitError}</span>
                </div>
              )}
              {exitSuccess && (
                <div className="mt-4 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>{exitSuccess}</span>
                </div>
              )}
            </CardContent>
          </Card>

          {exitData && (
            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Session & Duration Details</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Session Code</span>
                    <span className="font-mono font-medium">{exitData.session.sessionCode}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Vehicle</span>
                    <span className="font-semibold">
                      {exitData.session.vehicle.registrationNumber} ({exitData.session.vehicle.category.name})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Slot</span>
                    <span className="font-mono font-semibold text-blue-700">
                      {exitData.session.slot.slotNumber}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Duration</span>
                    <span className="font-medium">{formatDuration(exitData.feePreview.durationMinutes)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Estimated Fee</span>
                    <span className="font-bold text-slate-900">
                      {formatCurrency(exitData.feePreview.totalAmount)}
                    </span>
                  </div>
                  <div className="flex justify-between items-center pt-2 border-t border-slate-100">
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isLostTicket}
                        onChange={(e) => setIsLostTicket(e.target.checked)}
                      />
                      Lost Ticket Case (adds penalty fee)
                    </label>
                    <Button size="sm" variant="outline" onClick={handleGenerateBill} disabled={exitBusy}>
                      {exitData.session.bill ? "Recalculate Bill" : "Generate Bill"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Settlement & Exit Authorization</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  {exitData.session.bill ? (
                    <div className="space-y-3 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-500">Bill Number</span>
                        <span className="font-mono">{exitData.session.bill.billNumber}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Total Amount</span>
                        <span className="font-bold">{formatCurrency(exitData.session.bill.totalAmount)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Paid Amount</span>
                        <span className="font-semibold text-emerald-700">
                          {formatCurrency(exitData.session.bill.paidAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-500">Bill Status</span>
                        <Badge variant={exitData.session.bill.status === "PAID" ? "success" : "warning"}>
                          {exitData.session.bill.status}
                        </Badge>
                      </div>

                      {exitData.session.bill.status !== "PAID" && canCollectPayment && (
                        <div className="pt-3 border-t border-slate-100 space-y-2">
                          <label className="text-xs font-medium text-slate-700">Payment Method</label>
                          <div className="flex gap-2">
                            <select
                              value={payMethodCode}
                              onChange={(e) => setPayMethodCode(e.target.value)}
                              className="flex h-9 flex-1 rounded-md border border-slate-300 bg-white px-3 text-sm"
                            >
                              {paymentMethods.map((m) => (
                                <option key={m.id} value={m.code}>
                                  {m.name} {m.isDigital ? "(Test Gateway)" : ""}
                                </option>
                              ))}
                            </select>
                            <Button onClick={handleCollectPayment} disabled={exitBusy}>
                              Collect Payment
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">
                      Click &quot;Generate Bill&quot; on the left to finalize charges before payment/exit.
                    </p>
                  )}

                  <div className="pt-3 border-t border-slate-200 space-y-2">
                    <Button
                      onClick={() => handleAuthorizeExit(false)}
                      disabled={exitBusy}
                      className="w-full"
                    >
                      Authorize Exit & Release Slot
                    </Button>

                    {canApproveException && (
                      <div className="pt-2 space-y-2">
                        <Input
                          value={exceptionReason}
                          onChange={(e) => setExceptionReason(e.target.value)}
                          placeholder="Supervisor exception reason (if unpaid)"
                        />
                        <Button
                          variant="danger"
                          size="sm"
                          onClick={() => handleAuthorizeExit(true)}
                          disabled={exitBusy}
                          className="w-full"
                        >
                          Approve Exceptional Exit
                        </Button>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      )}

      {tab === "sessions" && (
        <Card>
          <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle>Parking Sessions</CardTitle>
            <div className="flex gap-2">
              <Input
                value={sessionFilter}
                onChange={(e) => setSessionFilter(e.target.value)}
                placeholder="Search plate or ticket..."
                className="w-56"
              />
              <Button variant="outline" size="sm" onClick={loadSessions}>
                Search
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5">Session</th>
                    <th className="px-4 py-2.5">Vehicle</th>
                    <th className="px-4 py-2.5">Slot</th>
                    <th className="px-4 py-2.5">Ticket</th>
                    <th className="px-4 py-2.5">Status</th>
                    <th className="px-4 py-2.5">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sessions.map((s) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2.5 font-mono text-xs">{s.sessionCode}</td>
                      <td className="px-4 py-2.5 font-medium">{s.vehicle.registrationNumber}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{s.slot.slotNumber}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{s.ticket?.ticketCode ?? "-"}</td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            s.status === "ACTIVE"
                              ? "info"
                              : s.status === "CLOSED" || s.status === "PAID"
                                ? "success"
                                : "warning"
                          }
                        >
                          {s.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        {s.status !== "CLOSED" && s.status !== "EXCEPTION_CLOSED" && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setLookupQuery(s.ticket?.ticketCode || s.vehicle.registrationNumber);
                              setTab("exit");
                            }}
                          >
                            Process Exit
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
