"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { formatCurrency } from "@/lib/utils";
import { AlertTriangle, Building2, Globe, ShieldCheck, Users } from "lucide-react";

export function PlatformClient() {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [platform, setPlatform] = useState<any>(null);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [admins, setAdmins] = useState<any[]>([]);
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  // Create Area Admin form
  const [adminName, setAdminName] = useState("");
  const [adminEmail, setAdminEmail] = useState("");
  const [adminPassword, setAdminPassword] = useState("Admin@123");
  const [adminRole, setAdminRole] = useState<"AREA_SUPER_ADMIN" | "SUPER_ADMIN">("AREA_SUPER_ADMIN");
  const [selectedLocIds, setSelectedLocIds] = useState<string[]>([]);

  // Create Location form
  const [locCode, setLocCode] = useState("");
  const [locName, setLocName] = useState("");
  const [locAddress, setLocAddress] = useState("");
  const [locCapacity, setLocCapacity] = useState("30");

  // Edit scopes modal/inline state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editingLocIds, setEditingLocIds] = useState<string[]>([]);

  async function refreshAll() {
    const [pRes, aRes] = await Promise.all([
      fetch("/api/platform"),
      fetch("/api/platform/area-admins"),
    ]);
    if (pRes.ok) setPlatform(await pRes.json());
    if (aRes.ok) {
      const d = await aRes.json();
      setAdmins(d.items || []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/platform").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/platform/area-admins").then((r) => (r.ok ? r.json() : null)),
    ]).then(([p, a]) => {
      if (p) setPlatform(p);
      if (a) setAdmins(a.items || []);
    });
  }, []);

  async function handleCreateAdmin(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/platform/area-admins", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: adminName,
        email: adminEmail,
        password: adminPassword,
        roleCode: adminRole,
        locationIds: adminRole === "AREA_SUPER_ADMIN" ? selectedLocIds : [],
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to create administrator");
      return;
    }
    setMsg(`Created ${adminRole} account for ${d.user.email}.`);
    setAdminName("");
    setAdminEmail("");
    setSelectedLocIds([]);
    refreshAll();
  }

  async function handleCreateLocation(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/platform", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        kind: "LOCATION",
        code: locCode,
        name: locName,
        address: locAddress,
        totalCapacity: Number(locCapacity),
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to create location");
      return;
    }
    setMsg(`Created parking location ${d.location.name} (${d.location.code}).`);
    setLocCode("");
    setLocName("");
    setLocAddress("");
    refreshAll();
  }

  async function handleAdminAction(payload: Record<string, unknown>, successText: string) {
    setErr("");
    setMsg("");
    const res = await fetch("/api/platform/area-admins", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Action failed");
      return;
    }
    setMsg(successText);
    setEditingUserId(null);
    refreshAll();
  }

  if (!platform) {
    return <div className="text-sm text-slate-500">Loading Global Control Centre...</div>;
  }

  const { summary, areaPerformance, locations, health, recentAudits, alerts } = platform;

  return (
    <div className="space-y-6">
      {err && <Alert variant="destructive"><AlertTitle>Error</AlertTitle><AlertDescription>{err}</AlertDescription></Alert>}
      {msg && <Alert variant="success"><AlertTitle>Success</AlertTitle><AlertDescription>{msg}</AlertDescription></Alert>}

      {alerts?.length > 0 && (
        <div className="space-y-2">
          {alerts.map((a: { severity: string; message: string }, idx: number) => (
            <Alert key={idx} variant={a.severity === "warning" ? "warning" : "info"}>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Administrative Alert</AlertTitle>
              <AlertDescription>{a.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      {/* Platform KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Parking Locations & Zones</span>
              <Building2 className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold mt-1">
              {summary.activeLocations} <span className="text-sm font-normal text-slate-400">/ {summary.totalLocations} active</span>
            </div>
            <div className="text-xs text-slate-500 mt-1">{summary.totalZones} total zones</div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Users & Administrators</span>
              <Users className="h-4 w-4 text-indigo-600" />
            </div>
            <div className="text-2xl font-bold mt-1">{summary.totalUsers}</div>
            <div className="text-xs text-slate-500 mt-1">
              {summary.globalAdminsCount} Global · {summary.areaAdminsCount} Area Admins
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>Consolidated Occupancy & Revenue</span>
              <Globe className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold mt-1">{formatCurrency(summary.consolidatedRevenue)}</div>
            <div className="text-xs text-slate-500 mt-1">
              {summary.consolidatedOccupied} / {summary.consolidatedSlots} slots occupied
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="pt-5">
            <div className="flex items-center justify-between text-xs text-slate-500">
              <span>System & Neon DB Health</span>
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
            </div>
            <div className="text-2xl font-bold mt-1 text-emerald-700">
              {health.database === "connected" ? "Healthy" : "Degraded"}
            </div>
            <div className="text-xs text-slate-500 mt-1">DB latency: {health.latencyMs}ms</div>
          </CardContent>
        </Card>
      </div>

      {/* Area-wise Performance Comparison */}
      <Card>
        <CardHeader>
          <CardTitle>Area-Wise Performance Comparison</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Zones</th>
                  <th className="px-4 py-2.5">Occupancy</th>
                  <th className="px-4 py-2.5">Revenue</th>
                  <th className="px-4 py-2.5">Staff</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {areaPerformance.map((a: any) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{a.code}</td>
                    <td className="px-4 py-2.5 font-medium">{a.name}</td>
                    <td className="px-4 py-2.5">{a.zonesCount}</td>
                    <td className="px-4 py-2.5">
                      {a.occupiedSlots}/{a.totalSlots} ({a.occupancyRate}%)
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{formatCurrency(a.revenue)}</td>
                    <td className="px-4 py-2.5">{a.staffCount}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={a.isActive ? "success" : "danger"}>
                        {a.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Create Area Super Admin */}
      <Card>
        <CardHeader>
          <CardTitle>Create Area Super Admin / Global Super Admin</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateAdmin} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div>
                <label className="text-xs font-medium text-slate-700">Name *</label>
                <Input required value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Anita Verma" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Email *</label>
                <Input type="email" required value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="anita.area@parkflow.local" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Admin Level *</label>
                <select
                  value={adminRole}
                  onChange={(e) => setAdminRole(e.target.value as "AREA_SUPER_ADMIN" | "SUPER_ADMIN")}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="AREA_SUPER_ADMIN">Area Super Admin (Scoped)</option>
                  <option value="SUPER_ADMIN">Global Super Admin</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Initial Password *</label>
                <Input type="password" required value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} className="mt-1" />
              </div>
            </div>

            {adminRole === "AREA_SUPER_ADMIN" && (
              <div>
                <label className="text-xs font-medium text-slate-700 block mb-1.5">
                  Assign Parking Locations (Scope)
                </label>
                <div className="flex flex-wrap gap-3">
                  {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                  {locations.map((loc: any) => (
                    <label key={loc.id} className="inline-flex items-center gap-2 text-xs border border-slate-200 rounded-md px-3 py-1.5 bg-slate-50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedLocIds.includes(loc.id)}
                        onChange={(e) => {
                          setSelectedLocIds((prev) =>
                            e.target.checked ? [...prev, loc.id] : prev.filter((id) => id !== loc.id)
                          );
                        }}
                      />
                      <span>{loc.name} ({loc.code})</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <Button type="submit">Create Administrator</Button>
          </form>
        </CardContent>
      </Card>

      {/* Area Super Admin Directory & Controls */}
      <Card>
        <CardHeader>
          <CardTitle>Platform & Area Administrators</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Admin</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Assigned Scope</th>
                  <th className="px-4 py-2.5">Sessions</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Controls</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {admins.map((u) => {
                  const roleCode = u.userRoles?.[0]?.role?.code;
                  const assignedLocs = u.scopeAssignments
                    // eslint-disable-next-line @typescript-eslint/no-explicit-any
                    ?.map((s: any) => s.location?.code || s.zone?.code)
                    .filter(Boolean);
                  return (
                    <tr key={u.id}>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{u.name}</div>
                        <div className="text-xs text-slate-500">{u.email}</div>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge variant={roleCode === "SUPER_ADMIN" ? "info" : "neutral"}>
                          {roleCode === "SUPER_ADMIN" ? "Global Super Admin" : "Area Super Admin"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs">
                        {roleCode === "SUPER_ADMIN" ? (
                          <span className="font-semibold text-blue-700">GLOBAL</span>
                        ) : assignedLocs?.length ? (
                          assignedLocs.join(", ")
                        ) : (
                          <span className="text-amber-600">Unassigned</span>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-xs">{u.loginSessions?.length ?? 0} active</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={u.isActive ? "success" : "danger"}>
                          {u.isActive ? "Active" : "Suspended"}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex flex-wrap gap-1.5">
                          {roleCode === "AREA_SUPER_ADMIN" && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setEditingUserId(editingUserId === u.id ? null : u.id);
                                setEditingLocIds(
                                  // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                  u.scopeAssignments?.map((s: any) => s.location?.id).filter(Boolean) ?? []
                                );
                              }}
                            >
                              Edit Scope
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleAdminAction(
                                { action: "TOGGLE_STATUS", userId: u.id, isActive: !u.isActive },
                                `${u.email} ${!u.isActive ? "activated" : "suspended"}.`
                              )
                            }
                          >
                            {u.isActive ? "Suspend" : "Activate"}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              handleAdminAction(
                                { action: "REVOKE_SESSIONS", userId: u.id },
                                `Revoked active sessions for ${u.email}.`
                              )
                            }
                          >
                            Revoke Sessions
                          </Button>
                        </div>
                        {editingUserId === u.id && (
                          <div className="mt-2 p-2.5 rounded border border-slate-200 bg-slate-50 space-y-2">
                            <div className="flex flex-wrap gap-2">
                              {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                              {locations.map((loc: any) => (
                                <label key={loc.id} className="inline-flex items-center gap-1.5 text-xs">
                                  <input
                                    type="checkbox"
                                    checked={editingLocIds.includes(loc.id)}
                                    onChange={(e) =>
                                      setEditingLocIds((prev) =>
                                        e.target.checked ? [...prev, loc.id] : prev.filter((id) => id !== loc.id)
                                      )
                                    }
                                  />
                                  {loc.code}
                                </label>
                              ))}
                            </div>
                            <Button
                              size="sm"
                              onClick={() =>
                                handleAdminAction(
                                  { action: "UPDATE_SCOPES", userId: u.id, locationIds: editingLocIds },
                                  `Updated scope assignments for ${u.email}.`
                                )
                              }
                            >
                              Save Scope
                            </Button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Create New Parking Location */}
      <Card>
        <CardHeader>
          <CardTitle>Add Parking Location</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreateLocation} className="grid gap-3 sm:grid-cols-5 items-end">
            <div>
              <label className="text-xs font-medium text-slate-700">Code *</label>
              <Input required value={locCode} onChange={(e) => setLocCode(e.target.value.toUpperCase())} placeholder="LOC-SOUTH" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Name *</label>
              <Input required value={locName} onChange={(e) => setLocName(e.target.value)} placeholder="South Gate Plaza" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Address *</label>
              <Input required value={locAddress} onChange={(e) => setLocAddress(e.target.value)} placeholder="Sector 21" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Capacity *</label>
              <Input type="number" required value={locCapacity} onChange={(e) => setLocCapacity(e.target.value)} className="mt-1" />
            </div>
            <Button type="submit">Add Location</Button>
          </form>
        </CardContent>
      </Card>

      {/* Recent Platform Audit Logs */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Platform-Wide Audit Events</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                <tr>
                  <th className="px-4 py-2">Time</th>
                  <th className="px-4 py-2">Actor</th>
                  <th className="px-4 py-2">Action</th>
                  <th className="px-4 py-2">Module</th>
                  <th className="px-4 py-2">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                {recentAudits.map((l: any) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 text-slate-500">{new Date(l.createdAt).toLocaleString()}</td>
                    <td className="px-4 py-2">{l.actorEmail ?? "System"}</td>
                    <td className="px-4 py-2 font-medium">{l.action}</td>
                    <td className="px-4 py-2 font-mono">{l.module}</td>
                    <td className="px-4 py-2 font-mono text-slate-500">{l.entityType}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
