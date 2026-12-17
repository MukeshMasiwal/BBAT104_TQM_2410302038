"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface Props {
  customers: { id: string; fullName: string; phone: string }[];
  vehicles: { id: string; registrationNumber: string; category: { name: string } }[];
  locations: { id: string; name: string }[];
  canCreate: boolean;
  isCustomer?: boolean;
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
  const [startTime, setStartTime] = useState(() => new Date(Date.now() + 3600000).toISOString().slice(0, 16));
  const [endTime, setEndTime] = useState(() => new Date(Date.now() + 10800000).toISOString().slice(0, 16));
  const [err, setErr] = useState("");
  const [msg, setMsg] = useState("");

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
    if (!vehicleId) {
      setErr("Please select one of your registered vehicles first.");
      return;
    }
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
      setErr(d.error || "Failed to create reservation");
      return;
    }
    setMsg(`Reservation ${d.reservation.reservationCode} confirmed.`);
    loadAll();
  }

  return (
    <div className="space-y-6">
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
      {msg && <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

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
                <Button type="submit">Confirm Booking</Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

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
                  <th className="px-4 py-2.5">Window</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reservations.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.reservationCode}</td>
                    <td className="px-4 py-2.5">{r.customer?.fullName}</td>
                    <td className="px-4 py-2.5 font-mono font-medium">{r.vehicle?.registrationNumber}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {new Date(r.startTime).toLocaleString()} → {new Date(r.endTime).toLocaleString()}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={r.status === "CONFIRMED" ? "info" : r.status === "CHECKED_IN" ? "success" : "neutral"}>
                        {r.status}
                      </Badge>
                    </td>
                  </tr>
                ))}
                {reservations.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">
                      No reservations found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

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
    </div>
  );
}
