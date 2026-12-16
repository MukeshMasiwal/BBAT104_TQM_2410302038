"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";

export function StaffClient({
  canManageUsers,
  canEditShifts,
}: {
  canManageUsers: boolean;
  canEditShifts: boolean;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [staff, setStaff] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [roles, setRoles] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [assignments, setAssignments] = useState<any[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("Staff@123");
  const [roleCode, setRoleCode] = useState("ENTRY_OPERATOR");
  const [department, setDepartment] = useState("Operations");
  const [designation] = useState("Gate Operator");
  const [closingCash, setClosingCash] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadAll() {
    const [sRes, shRes] = await Promise.all([fetch("/api/staff"), fetch("/api/shifts")]);
    if (sRes.ok) {
      const d = await sRes.json();
      setStaff(d.items || []);
      setRoles(d.roles || []);
    }
    if (shRes.ok) {
      const d = await shRes.json();
      setAssignments(d.items || []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/staff").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/shifts").then((r) => (r.ok ? r.json() : null)),
    ]).then(([sData, shData]) => {
      if (sData) {
        setStaff(sData.items || []);
        setRoles(sData.roles || []);
      }
      if (shData) {
        setAssignments(shData.items || []);
      }
    });
  }, []);

  async function handleCreateStaff(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/staff", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, password, roleCode, department, designation }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to create staff");
      return;
    }
    setMsg(`Created staff account ${d.staff.employeeCode} (${email}).`);
    setName("");
    setEmail("");
    loadAll();
  }

  async function handleCloseShift(assignmentId: string) {
    setErr("");
    setMsg("");
    const cash = Number(closingCash[assignmentId] ?? 0);
    const res = await fetch("/api/shifts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        assignmentId,
        closingCash: cash,
        handoverNote: "Shift closed and cash reconciled via portal",
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to close shift");
      return;
    }
    setMsg(`Shift closed. Cash variance: ${formatCurrency(d.assignment.variance ?? 0)}`);
    loadAll();
  }

  return (
    <div className="space-y-6">
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
      {msg && <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      {canManageUsers && (
        <Card>
          <CardHeader>
            <CardTitle>Create Staff Account & Assign Role</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreateStaff} className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6 items-end">
              <div>
                <label className="text-xs font-medium text-slate-700">Name *</label>
                <Input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Ravi Kumar" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Email *</label>
                <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="ravi@parkflow.local" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Role *</label>
                <select
                  value={roleCode}
                  onChange={(e) => setRoleCode(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  {roles.map((r) => (
                    <option key={r.id} value={r.code}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Department *</label>
                <Input required value={department} onChange={(e) => setDepartment(e.target.value)} className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Password *</label>
                <Input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} className="mt-1" />
              </div>
              <Button type="submit">Create Staff</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Staff Directory</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Emp Code</th>
                  <th className="px-4 py-2.5">Name</th>
                  <th className="px-4 py-2.5">Email</th>
                  <th className="px-4 py-2.5">Role</th>
                  <th className="px-4 py-2.5">Department</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{s.employeeCode}</td>
                    <td className="px-4 py-2.5 font-medium">{s.user?.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.user?.email}</td>
                    <td className="px-4 py-2.5">
                      {s.user?.userRoles?.map((ur: { role: { name: string } }) => ur.role.name).join(", ")}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">{s.department}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={s.user?.isActive ? "success" : "danger"}>
                        {s.user?.isActive ? "Active" : "Disabled"}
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
          <CardTitle>Shift Assignments & Cashier Closing</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Staff</th>
                  <th className="px-4 py-2.5">Shift</th>
                  <th className="px-4 py-2.5">Date</th>
                  <th className="px-4 py-2.5">Opening</th>
                  <th className="px-4 py-2.5">Variance</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Close Shift</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {assignments.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-medium">{a.staff?.user?.name}</td>
                    <td className="px-4 py-2.5">{a.shift?.name}</td>
                    <td className="px-4 py-2.5 text-xs">{new Date(a.shiftDate).toLocaleDateString()}</td>
                    <td className="px-4 py-2.5">{formatCurrency(a.openingCash)}</td>
                    <td className="px-4 py-2.5">{a.variance !== null ? formatCurrency(a.variance) : "-"}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={a.status === "CLOSED" ? "success" : "info"}>{a.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {a.status !== "CLOSED" && canEditShifts && (
                        <div className="flex gap-2 items-center">
                          <Input
                            type="number"
                            placeholder="Closing cash"
                            className="w-28 h-8 text-xs"
                            value={closingCash[a.id] ?? ""}
                            onChange={(e) => setClosingCash({ ...closingCash, [a.id]: e.target.value })}
                          />
                          <Button size="sm" onClick={() => handleCloseShift(a.id)}>
                            Close
                          </Button>
                        </div>
                      )}
                    </td>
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
