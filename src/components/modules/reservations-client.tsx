"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Image as ImageIcon,
  QrCode,
  X,
  AlertCircle,
  Ban,
} from "lucide-react";

interface Props {
  customers: { id: string; fullName: string; phone: string }[];
  vehicles: { id: string; registrationNumber: string; category: { name: string } }[];
  locations: { id: string; name: string }[];
  canCreate: boolean;
  isCustomer?: boolean;
}

interface ReservationTicketView {
  id: string;
  reservationCode: string;
  status: string;
  customerName: string;
  vehicleRegistrationNumber: string;
  vehicleCategoryName: string;
  locationName: string;
  locationCode: string;
  locationAddress: string;
  slotNumber: string | null;
  startTime: string;
  endTime: string;
  qrPayload: string;
  qrDataUrl: string;
  instructions: string;
}

function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ReservationsClient({
  customers,
  vehicles,
  locations,
  canCreate,
  isCustomer = false,
}: Props) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [reservations, setReservations] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [permits, setPermits] = useState<any[]>([]);
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? "");
  const [vehicleId, setVehicleId] = useState(vehicles[0]?.id ?? "");
  const [locationId, setLocationId] = useState(locations[0]?.id ?? "");
  const [startTime, setStartTime] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 3600000))
  );
  const [endTime, setEndTime] = useState(() =>
    toLocalDateTimeInputValue(new Date(Date.now() + 10800000))
  );
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Newly confirmed booking ticket & active preview modal
  const [confirmedTicket, setConfirmedTicket] = useState<ReservationTicketView | null>(null);
  const [modalTicket, setModalTicket] = useState<ReservationTicketView | null>(null);
  const [ticketLoadingId, setTicketLoadingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  async function loadAll() {
    const [rRes, pRes] = await Promise.all([fetch("/api/reservations"), fetch("/api/permits")]);
    if (rRes.ok) {
      const d = await rRes.json();
      setReservations(d.items || []);
    }
    if (pRes.ok) {
      const d = await pRes.json();
      setPermits(d.items || []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/reservations").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/permits").then((r) => (r.ok ? r.json() : null)),
    ]).then(([rData, pData]) => {
      if (rData) setReservations(rData.items || []);
      if (pData) setPermits(pData.items || []);
    });
  }, []);

  async function handleCreateReservation(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    setConfirmedTicket(null);

    if (!vehicleId) {
      setErr("Please select one of your registered vehicles first.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/reservations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId,
          vehicleId,
          locationId,
          startTime: new Date(startTime).toISOString(),
          endTime: new Date(endTime).toISOString(),
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setConfirmedTicket(null);
        setErr(d.error || "Failed to create reservation");
        return;
      }
      setMsg(`Reservation ${d.reservation.reservationCode} confirmed.`);
      if (d.ticket) {
        setConfirmedTicket(d.ticket);
      }
      loadAll();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleOpenTicket(reservationId: string) {
    setErr("");
    setTicketLoadingId(reservationId);
    try {
      const res = await fetch(`/api/reservations/${reservationId}/ticket?format=json`);
      const d = await res.json();
      if (!res.ok || !d.ticket) {
        setErr(d.error || "Unable to load QR ticket for this reservation.");
        return;
      }
      setModalTicket(d.ticket);
    } finally {
      setTicketLoadingId(null);
    }
  }

  async function handleCancelReservation(reservationId: string, reservationCode: string) {
    setErr("");
    setMsg("");
    setCancellingId(reservationId);
    try {
      const res = await fetch("/api/reservations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: reservationId, status: "CANCELLED" }),
      });
      const d = await res.json();
      if (!res.ok) {
        setErr(d.error || "Failed to cancel reservation");
        return;
      }
      if (confirmedTicket?.id === reservationId) setConfirmedTicket(null);
      if (modalTicket?.id === reservationId) setModalTicket(null);
      setMsg(`Reservation ${reservationCode} has been cancelled. Its QR ticket is now invalid.`);
      loadAll();
    } finally {
      setCancellingId(null);
    }
  }

  function triggerDownload(reservationId: string, format: "pdf" | "png") {
    const url = `/api/reservations/${reservationId}/ticket?format=${format}`;
    const link = document.createElement("a");
    link.href = url;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }

  return (
    <div className="space-y-6">
      {err && (
        <div
          role="alert"
          className="rounded-md border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 flex items-center gap-2"
        >
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{err}</span>
        </div>
      )}

      {msg && (
        <div
          data-testid="booking-confirmation-banner"
          className="rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-emerald-900 space-y-3"
        >
          <div className="flex items-center gap-2 text-sm font-semibold">
            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            <span>{msg}</span>
          </div>

          {confirmedTicket && (
            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <Button
                type="button"
                size="sm"
                data-testid="download-qr-pdf-btn"
                onClick={() => triggerDownload(confirmedTicket.id, "pdf")}
              >
                <Download className="h-4 w-4" /> Download QR Ticket (PDF)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="download-qr-png-btn"
                onClick={() => triggerDownload(confirmedTicket.id, "png")}
              >
                <ImageIcon className="h-4 w-4" /> Download QR (PNG)
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                data-testid="view-qr-ticket-btn"
                onClick={() => setModalTicket(confirmedTicket)}
              >
                <Eye className="h-4 w-4" /> View QR Ticket
              </Button>
            </div>
          )}
        </div>
      )}

      {canCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Create Advance Reservation (Capacity Checked)</CardTitle>
          </CardHeader>
          <CardContent>
            {isCustomer && vehicles.length === 0 ? (
              <div className="rounded-md border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 flex flex-wrap items-center justify-between gap-2">
                <span>You need to register a vehicle under your account before creating a reservation.</span>
                <Link href="/dashboard/customers" className="font-semibold text-blue-700 underline">
                  Register Vehicle →
                </Link>
              </div>
            ) : (
              <form onSubmit={handleCreateReservation} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6 items-end">
                {!isCustomer ? (
                  <div>
                    <label className="text-xs font-medium text-slate-700">Customer *</label>
                    <select
                      value={customerId}
                      onChange={(e) => setCustomerId(e.target.value)}
                      className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                    >
                      {customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.fullName}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="text-xs font-medium text-slate-700">Account Holder</label>
                    <Input
                      readOnly
                      value={customers[0]?.fullName ?? ""}
                      className="mt-1 bg-slate-50"
                    />
                  </div>
                )}
                <div>
                  <label className="text-xs font-medium text-slate-700">
                    {isCustomer ? "My Vehicle *" : "Vehicle *"}
                  </label>
                  <select
                    required
                    aria-label="Vehicle"
                    value={vehicleId}
                    onChange={(e) => setVehicleId(e.target.value)}
                    className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.registrationNumber} ({v.category.name})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Location *</label>
                  <select
                    required
                    aria-label="Location"
                    value={locationId}
                    onChange={(e) => setLocationId(e.target.value)}
                    className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    {locations.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Start Time *</label>
                  <Input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">End Time *</label>
                  <Input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Confirming..." : "Confirm Booking"}
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {/* Reservations History Table with View / Download QR Ticket */}
      <Card>
        <CardHeader>
          <CardTitle>{isCustomer ? "My Reservations" : "Reservations"}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Vehicle</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Window</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">QR Ticket</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-slate-800">
                      {r.reservationCode}
                    </td>
                    <td className="px-4 py-2.5">{r.customer?.fullName}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono font-medium">{r.vehicle?.registrationNumber}</span>
                      {r.vehicle?.category?.name && (
                        <span className="ml-1.5 text-xs text-slate-500">
                          ({r.vehicle.category.name})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-700">
                      {r.location?.name ?? "-"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(r.startTime).toLocaleString("en-IN")} →{" "}
                      {new Date(r.endTime).toLocaleString("en-IN")}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          r.status === "CONFIRMED"
                            ? "info"
                            : r.status === "CHECKED_IN" || r.status === "COMPLETED"
                              ? "success"
                              : r.status === "CANCELLED" || r.status === "EXPIRED"
                                ? "danger"
                                : "neutral"
                        }
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.ticketEligible ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            data-testid={`history-qr-btn-${r.reservationCode}`}
                            disabled={ticketLoadingId === r.id}
                            onClick={() => handleOpenTicket(r.id)}
                          >
                            <QrCode className="h-3.5 w-3.5" />
                            {ticketLoadingId === r.id ? "Loading..." : "View / Download QR Ticket"}
                          </Button>
                          {r.status === "CONFIRMED" && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              data-testid={`cancel-res-btn-${r.reservationCode}`}
                              disabled={cancellingId === r.id}
                              onClick={() => handleCancelReservation(r.id, r.reservationCode)}
                              className="text-red-600 hover:text-red-700"
                            >
                              <Ban className="h-3.5 w-3.5" /> Cancel
                            </Button>
                          )}
                        </div>
                      ) : (
                        <div
                          data-testid={`ticket-unavailable-${r.reservationCode}`}
                          className="text-xs text-slate-500 max-w-xs"
                        >
                          <span className="font-medium text-slate-600">Ticket unavailable:</span>{" "}
                          {r.ticketUnavailableReason || `Reservation status is ${r.status}.`}
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {reservations.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      No reservations found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Active & Issued Permits / Passes */}
      <Card>
        <CardHeader>
          <CardTitle>{isCustomer ? "My Permits / Passes" : "Active & Issued Permits / Passes"}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Permit No</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Vehicle</th>
                  <th className="px-4 py-2.5">Valid Until</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {permits.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.permitNumber}</td>
                    <td className="px-4 py-2.5">{p.permitType?.name}</td>
                    <td className="px-4 py-2.5 font-mono font-medium">{p.vehicle?.registrationNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {new Date(p.validTo).toLocaleDateString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={p.status === "ACTIVE" ? "success" : "danger"}>{p.status}</Badge>
                    </td>
                  </tr>
                ))}
                {permits.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No permits found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Reservation QR Ticket Preview & Download Modal */}
      {modalTicket && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Reservation QR Ticket"
          data-testid="reservation-qr-modal"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl overflow-hidden my-auto">
            {/* Branded Ticket Header */}
            <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white font-bold text-xs">
                  PF
                </div>
                <div>
                  <div className="text-sm font-bold leading-tight">ParkFlow TQM</div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-300">
                    Confirmed Reservation QR Ticket
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="Close ticket preview"
                onClick={() => setModalTicket(null)}
                className="rounded p-1 text-slate-300 hover:bg-slate-800 hover:text-white cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Reservation ID & Status */}
              <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2">
                <div>
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Reservation ID
                  </div>
                  <div className="font-mono text-sm font-bold text-slate-900">
                    {modalTicket.reservationCode}
                  </div>
                </div>
                <Badge variant={modalTicket.status === "CONFIRMED" ? "info" : "success"}>
                  {modalTicket.status}
                </Badge>
              </div>

              {/* Scannable QR Code */}
              <div className="flex flex-col items-center">
                <div className="rounded-lg border-2 border-slate-900 bg-white p-2.5">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={modalTicket.qrDataUrl}
                    alt={`Reservation QR Code ${modalTicket.reservationCode}`}
                    className="h-48 w-48"
                  />
                </div>
                <span className="mt-1.5 text-[11px] text-slate-500">
                  Scan at entry gate for verified check-in
                </span>
              </div>

              {/* Live DB Details */}
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs space-y-1.5">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Customer Name:</span>
                  <span className="font-semibold text-slate-900 text-right">
                    {modalTicket.customerName}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Vehicle Reg No:</span>
                  <span className="font-mono font-bold text-slate-900">
                    {modalTicket.vehicleRegistrationNumber}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Vehicle Category:</span>
                  <span className="font-medium text-slate-800">{modalTicket.vehicleCategoryName}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Parking Location:</span>
                  <span className="font-medium text-slate-800 text-right">
                    {modalTicket.locationName} ({modalTicket.locationCode})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Start Date &amp; Time:</span>
                  <span className="font-medium text-slate-800 text-right">
                    {new Date(modalTicket.startTime).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">End Date &amp; Time:</span>
                  <span className="font-medium text-slate-800 text-right">
                    {new Date(modalTicket.endTime).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500">Booking Status:</span>
                  <span className="font-semibold text-emerald-700">{modalTicket.status}</span>
                </div>
              </div>

              {/* Facility Entry Instructions */}
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-[11px] text-blue-900 leading-relaxed">
                <div className="font-semibold text-blue-800 mb-0.5">
                  Instructions for Facility Entry
                </div>
                <p>{modalTicket.instructions}</p>
              </div>

              {/* Download Actions */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <Button
                  type="button"
                  data-testid="modal-download-pdf-btn"
                  onClick={() => triggerDownload(modalTicket.id, "pdf")}
                  className="w-full"
                >
                  <FileText className="h-4 w-4" /> Download PDF
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  data-testid="modal-download-png-btn"
                  onClick={() => triggerDownload(modalTicket.id, "png")}
                  className="w-full"
                >
                  <ImageIcon className="h-4 w-4" /> Download PNG
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
