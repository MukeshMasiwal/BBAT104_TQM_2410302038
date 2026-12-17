"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatCurrency } from "@/lib/utils";
import { AlertTriangle, MapPin } from "lucide-react";

export function AreaAdminClient() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);
  const [selectedLocId, setSelectedLocId] = useState<string>("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Scoped Staff Form
  const [staffName, setStaffName] = useState("");
  const [staffEmail, setStaffEmail] = useState("");
  const [staffRole, setStaffRole] = useState("VALET");
  const [staffPassword, setStaffPassword] = useState("");

  // Local Tariff Form
  const [catId, setCatId] = useState("");
  const [hourlyRate, setHourlyRate] = useState("60");
  const [dailyMax, setDailyMax] = useState("400");

  async function loadAreaData(locId?: string) {
    const qs = locId ? `?locationId=${encodeURIComponent(locId)}` : "";
    const res = await fetch(`/api/area-admin${qs}`);
    if (res.ok) {
      const d = await res.json();
      setData(d);
      if (!selectedLocId && d.selectedLocationId) setSelectedLocId(d.selectedLocationId);
      if (!catId && d.vehicleCategories?.length) setCatId(d.vehicleCategories[0].id);
    } else {
      const e = await res.json();
      setErr(e.error || "Failed to load area data");
    }
  }

  useEffect(() => {
    fetch("/api/area-admin")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setData(d);
        if (d.selectedLocationId) setSelectedLocId(d.selectedLocationId);
        if (d.vehicleCategories?.length) setCatId(d.vehicleCategories[0].id);
      });
  }, []);

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/area-admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "STAFF",
        locationId: selectedLocId,
        name: staffName,
        email: staffEmail,
        password: staffPassword,
        roleCode: staffRole,
        department: "Operations",
        designation: staffRole.replace(/_/g, " "),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to create staff");
      return;
    }
    setMsg(`Created operational staff ${d.staff.user.email} in assigned location.`);
    setStaffName("");
    setStaffEmail("");
    loadAreaData(selectedLocId);
  }

  async function handleUpdateTariff(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/area-admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "TARIFF",
        locationId: selectedLocId,
        vehicleCategoryId: catId,
        name: "Area Custom Tariff",
        graceMinutes: 15,
        hourlyRate: Number(hourlyRate),
        dailyMaxRate: Number(dailyMax),
        lostTicketFee: 500,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to update tariff");
      return;
    }
    setMsg(`Updated local tariff for ${d.ratePlan.vehicleCategory.name}.`);
    loadAreaData(selectedLocId);
  }

  if (!data) {
    return <div className="text-sm text-slate-500">Loading Area Super Admin Console...</div>;
  }

  const assignedLocations = data.assignedLocations || [];
  const hasMultipleAreas = assignedLocations.length > 1;

  if (assignedLocations.length === 0) {
    return (
      <Alert variant="warning">
        <AlertTitle>No Assigned Areas</AlertTitle>
        <AlertDescription>
          Your Area Super Admin account currently has no active parking locations or zones assigned. Contact a Global Super Admin.
        </AlertDescription>
      </Alert>
    );
  }

  const currentLoc =
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    assignedLocations.find((l: any) => l.id === selectedLocId) || assignedLocations[0];

  return (
    <div className="space-y-6">
      {err && <Alert variant="destructive"><AlertTitle>Error</AlertTitle><AlertDescription>{err}</AlertDescription></Alert>}
      {msg && <Alert variant="success"><AlertTitle>Success</AlertTitle><AlertDescription>{msg}</AlertDescription></Alert>}

      {data.alerts?.length > 0 && (
        <div className="space-y-2" data-testid="area-admin-alerts">
          {data.alerts.map((a: { severity: string; message: string }, idx: number) => (
            <Alert key={idx} variant={a.severity === "warning" ? "warning" : "info"}>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Administrative Alert ({currentLoc.code})</AlertTitle>
              <AlertDescription>{a.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      {/* Assigned Scope Header & Conditional Area Selector */}
      <Card>
        <CardContent className="pt-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-blue-50 p-2.5 text-blue-600">
              <MapPin className="h-5 w-5" />
            </div>
            <div>
              <div className="text-xs text-slate-500">
                Assigned Administrative Scope ({data.scopeLevel})
              </div>
              <div className="text-base font-semibold text-slate-900">
                {currentLoc.name} <span className="font-mono text-xs text-slate-500">({currentLoc.code})</span>
              </div>
            </div>
          </div>

          {hasMultipleAreas && (
            <div className="flex items-center gap-2">
              <label className="text-xs font-medium text-slate-600">Switch Area:</label>
              <select
                value={selectedLocId}
                onChange={(e) => {
                  setSelectedLocId(e.target.value);
                  loadAreaData(e.target.value);
                }}
                className="h-9 rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {assignedLocations.map((l: any) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.code})
                  </option>
                ))}
              </select>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Scoped KPIs */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Area Slots (Available / Total)</div>
            <div className="text-2xl font-bold mt-1">
              {data.metrics.availableSlots} <span className="text-sm font-normal text-slate-400">/ {data.metrics.totalSlots}</span>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Occupied Slots</div>
            <div className="text-2xl font-bold mt-1">{data.metrics.occupiedSlots}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Area Revenue</div>
            <div className="text-2xl font-bold mt-1">{formatCurrency(data.metrics.revenue)}</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Assigned Operational Staff</div>
            <div className="text-2xl font-bold mt-1">{data.metrics.staffCount}</div>
          </CardContent>
        </Card>
      </div>

      {/* Create Operational Staff in Assigned Scope */}
      <Card>
        <CardHeader>
          <CardTitle>Create Operational Staff (Scoped to {currentLoc.code})</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateStaff} className="grid gap-3 sm:grid-cols-5 items-end">
            <div>
              <label className="text-xs font-medium text-slate-700">Name *</label>
              <Input required value={staffName} onChange={(e) => setStaffName(e.target.value)} placeholder="Suman Rao" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Email *</label>
              <Input type="email" required value={staffEmail} onChange={(e) => setStaffEmail(e.target.value)} placeholder="suman@parkflow.local" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Operational Role *</label>
              <select
                value={staffRole}
                onChange={(e) => setStaffRole(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="PARKING_MANAGER">Parking Manager</option>
                <option value="PARKING_SUPERVISOR">Parking Supervisor</option>
                <option value="VALET">Valet</option>
                <option value="CASHIER">Cashier</option>
                <option value="MAINTENANCE_STAFF">Maintenance Staff</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Password *</label>
              <Input type="password" required value={staffPassword} onChange={(e) => setStaffPassword(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit">Add Staff</Button>
          </form>
        </CardContent>
      </Card>

      {/* Local Tariff Configuration */}
      <Card>
        <CardHeader>
          <CardTitle>Local Tariff Configuration ({currentLoc.code})</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpdateTariff} className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <label className="text-xs font-medium text-slate-700">Vehicle Category</label>
              <select
                value={catId}
                onChange={(e) => setCatId(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {data.vehicleCategories.map((c: any) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Hourly Rate (₹)</label>
              <Input type="number" required value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Daily Max (₹)</label>
              <Input type="number" required value={dailyMax} onChange={(e) => setDailyMax(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit">Update Local Tariff</Button>
          </form>
        </CardContent>
      </Card>

      {/* Scoped Staff & Audit Logs */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Scoped Staff Directory</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Name</th>
                    <th className="px-4 py-2">Role</th>
                    <th className="px-4 py-2">Location</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {data.staff.map((s: any) => (
                    <tr key={s.id}>
                      <td className="px-4 py-2 font-medium">{s.user?.name}</td>
                      <td className="px-4 py-2">{s.user?.userRoles?.[0]?.role?.name}</td>
                      <td className="px-4 py-2 font-mono">{s.location?.code}</td>
                    </tr>
                  ))}
                  {data.staff.length === 0 && (
                    <tr><td colSpan={3} className="px-4 py-4 text-center text-slate-500">No staff assigned to this location yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Scoped Audit Trail</CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2">Action</th>
                    <th className="px-4 py-2">Actor</th>
                    <th className="px-4 py-2">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {data.auditLogs.map((l: any) => (
                    <tr key={l.id}>
                      <td className="px-4 py-2 font-medium">
                        <Badge variant="neutral">{l.action}</Badge>
                      </td>
                      <td className="px-4 py-2">{l.actorEmail}</td>
                      <td className="px-4 py-2 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                    </tr>
                  ))}
                  {data.auditLogs.length === 0 && (
                    <tr><td colSpan={3} className="px-4 py-4 text-center text-slate-500">No scoped audit logs yet.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
