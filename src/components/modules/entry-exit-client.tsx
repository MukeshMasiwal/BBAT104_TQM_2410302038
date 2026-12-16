"use client";

import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatCurrency, formatDuration } from "@/lib/utils";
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
  const [categoryId, setCategoryId] = useState(vehicleCategories[0]?.id ?? "");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [gateId, setGateId] = useState(
    gates.find((g) => g.type === "ENTRY" || g.type === "BIDIRECTIONAL")?.id ?? ""
  );
  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [entryLoading, setEntryLoading] = useState(false);
  const [entryError, setEntryError] = useState("");
  const [issuedTicket, setIssuedTicket] = useState<{
    session: { sessionCode: string; entryTime: string };
    ticket: { ticketCode: string; qrPayload: string };
    slot: { slotNumber: string };
    vehicle: { registrationNumber: string };
    category: { name: string };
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

  async function handleEntrySubmit(e: React.FormEvent) {
    e.preventDefault();
    setEntryError("");
    setIssuedTicket(null);
    setEntryLoading(true);
    try {
      const res = await fetch("/api/sessions/entry", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          registrationNumber: regNo,
          vehicleCategoryId: categoryId,
          locationId,
          gateId: gateId || undefined,
          customerName: customerName || undefined,
          customerPhone: customerPhone || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEntryError(data.error || "Entry failed");
        return;
      }
      setIssuedTicket(data);
      setRegNo("");
      setCustomerName("");
      setCustomerPhone("");
    } catch {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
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
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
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
                    placeholder="e.g. DL01AB1234"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-700">Vehicle Category *</label>
                    <select
                      required
                      value={categoryId}
                      onChange={(e) => setCategoryId(e.target.value)}
                      className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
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
                      value={locationId}
                      onChange={(e) => setLocationId(e.target.value)}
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
                    value={gateId}
                    onChange={(e) => setGateId(e.target.value)}
                    className="flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Auto / Default Gate</option>
                    {gates
                      .filter((g) => g.type === "ENTRY" || g.type === "BIDIRECTIONAL")
                      .map((g) => (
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

          <Card>
            <CardHeader>
              <CardTitle>Issued QR Parking Ticket</CardTitle>
            </CardHeader>
            <CardContent>
              {issuedTicket ? (
                <div className="space-y-4 text-center">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Entry Authorized
                  </div>
                  <div className="flex justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={issuedTicket.qrDataUrl}
                      alt="Parking Ticket QR Code"
                      className="h-44 w-44 rounded-lg border border-slate-200 p-2 bg-white"
                    />
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-left text-xs space-y-1.5">
                    <div className="flex justify-between">
                      <span className="text-slate-500">Ticket Code:</span>
                      <span className="font-mono font-semibold text-slate-900">{issuedTicket.ticket.ticketCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Session:</span>
                      <span className="font-mono text-slate-800">{issuedTicket.session.sessionCode}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Vehicle:</span>
                      <span className="font-semibold text-slate-900">{issuedTicket.vehicle.registrationNumber}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Category:</span>
                      <span>{issuedTicket.category.name}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Allocated Slot:</span>
                      <span className="font-mono font-bold text-blue-700">{issuedTicket.slot.slotNumber}</span>
                    </div>
                  </div>
                  <Button variant="outline" onClick={() => window.print()} className="w-full">
                    <Printer className="h-4 w-4" /> Print Ticket
                  </Button>
                </div>
              ) : (
                <div className="py-12 text-center text-sm text-slate-500">
                  Submit a vehicle entry on the left to allocate a compatible slot and generate a QR ticket.
                </div>
              )}
            </CardContent>
          </Card>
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
