"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle } from "lucide-react";

export function AdminClient({ canManageUsers }: { canManageUsers: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [users, setUsers] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [devices, setDevices] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [alerts, setAlerts] = useState<any[]>([]);

  async function loadAdmin() {
    const res = await fetch("/api/admin");
    if (res.ok) {
      const d = await res.json();
      setAuditLogs(d.auditLogs || []);
      setUsers(d.users || []);
      setDevices(d.devices || []);
      setAlerts(d.alerts || []);
    }
  }

  useEffect(() => {
    fetch("/api/admin")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setAuditLogs(d.auditLogs || []);
        setUsers(d.users || []);
        setDevices(d.devices || []);
        setAlerts(d.alerts || []);
      });
  }, []);

  async function toggleUser(userId: string, isActive: boolean) {
    const res = await fetch("/api/admin", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ userId, isActive }),
    });
    if (res.ok) loadAdmin();
  }

  return (
    <div className="space-y-6">
      {alerts.length > 0 && (
        <div className="space-y-2" data-testid="facility-admin-alerts">
          {alerts.map((a, idx) => (
            <Alert key={idx} variant={a.severity === "warning" ? "warning" : "info"}>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Administrative Alert ({a.locationCode})</AlertTitle>
              <AlertDescription>{a.message}</AlertDescription>
            </Alert>
          ))}
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>User Accounts & RBAC Status</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Roles</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-2.5 font-medium">{u.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
                    <td className="px-4 py-2.5 text-xs">
                      {u.userRoles?.map((ur: { role: { name: string } }) => ur.role.name).join(", ")}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={u.isActive ? "success" : "danger"}>
                        {u.isActive ? "Active" : "Disabled"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {canManageUsers && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => toggleUser(u.id, !u.isActive)}
                        >
                          {u.isActive ? "Disable" : "Enable"}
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

      <Card>
        <CardHeader>
          <CardTitle>Integrated Gate Devices (ANPR / QR / Barrier)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Device Code</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Type</th>
                  <th className="px-4 py-2.5">Gate</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {devices.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{d.deviceCode}</td>
                    <td className="px-4 py-2.5 font-medium">{d.name}</td>
                    <td className="px-4 py-2.5 text-xs">{d.type}</td>
                    <td className="px-4 py-2.5 text-xs">{d.gate?.name ?? "-"}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={d.isActive ? "success" : "danger"}>
                        {d.isActive ? "Online" : "Offline"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tamper-Resistant Audit Trail (Latest 100)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Entity</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-4 py-2 text-xs text-slate-500">
                      {new Date(l.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-2 text-xs">{l.actorEmail ?? "System"}</td>
                    <td className="px-4 py-2 font-mono text-xs">{l.module}</td>
                    <td className="px-4 py-2 font-medium text-xs">{l.action}</td>
                    <td className="px-4 py-2 font-mono text-xs text-slate-500">{l.entityType}</td>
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
