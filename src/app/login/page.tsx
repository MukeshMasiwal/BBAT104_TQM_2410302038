"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { PERMISSION_MATRIX, type ModuleCode } from "@/lib/rbac";
import { Lock, Mail, ArrowLeft, ShieldCheck, LogIn } from "lucide-react";

const MODULE_LABELS: Record<ModuleCode, string> = {
  M01_CUSTOMERS: "M01 · Customers & Vehicles",
  M02_FACILITY: "M02 · Facility & Slots",
  M03_ENTRY_EXIT: "M03 · Entry, Exit & QR",
  M04_RESERVATIONS: "M04 · Reservations & Permits",
  M05_BILLING: "M05 · Billing & Payments",
  M06_STAFF: "M06 · Staff & Shifts",
  M07_MAINTENANCE: "M07 · Maintenance & Assets",
  M08_REPORTS: "M08 · Reports & Analytics",
  M09_COMPLAINTS: "M09 · Complaints & Support",
  M10_ADMIN: "M10 · Admin & Audit Logs",
  TQM_QUALITY: "TQM · Quality & KPIs",
};

/**
 * Active demo evaluation role cards (no passwords or credentials stored in frontend code).
 * One-click demo sign-in authenticates server-side via `/api/auth/demo-login`.
 */
const DEMO_ACCOUNTS = [
  { role: "Global Super Admin", roleCode: "SUPER_ADMIN" as const, email: "superadmin@parkflow.local" },
  { role: "Admin", roleCode: "ADMIN" as const, email: "admin@parkflow.local" },
  { role: "Parking Manager", roleCode: "PARKING_MANAGER" as const, email: "manager@parkflow.local" },
  { role: "Parking Supervisor", roleCode: "PARKING_SUPERVISOR" as const, email: "supervisor@parkflow.local" },
  { role: "Cashier", roleCode: "CASHIER" as const, email: "cashier@parkflow.local" },
  { role: "Valet", roleCode: "VALET" as const, email: "valet@parkflow.local" },
  { role: "Maintenance Staff", roleCode: "MAINTENANCE_STAFF" as const, email: "maintenance@parkflow.local" },
  { role: "Customer", roleCode: "CUSTOMER" as const, email: "customer@parkflow.local" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [selectedRole, setSelectedRole] = useState<(typeof DEMO_ACCOUNTS)[number]>(DEMO_ACCOUNTS[4]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const selectedPerms = PERMISSION_MATRIX[selectedRole.roleCode] ?? {};
  const permEntries = Object.entries(selectedPerms) as [ModuleCode, string[]][];

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      // Hard navigation ensures fresh SSR cookie read without Next.js client router/refresh race
      window.location.assign("/dashboard");
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  async function handleDemoLogin(roleCode: (typeof DEMO_ACCOUNTS)[number]["roleCode"]) {
    setError("");
    setDemoLoading(true);
    try {
      const res = await fetch("/api/auth/demo-login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roleCode }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Demo login failed");
        return;
      }
      window.location.assign("/dashboard");
    } catch {
      setError("Network error while signing in");
    } finally {
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4 py-8">
      <div className="w-full max-w-5xl space-y-6">
        <div className="grid gap-6 md:grid-cols-2 items-start">
          <Card className="w-full">
            <CardHeader>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-md bg-slate-900 text-white text-xs font-bold">
                    PF
                  </div>
                  <div>
                    <CardTitle className="text-base">Sign in to ParkFlow TQM</CardTitle>
                    <p className="text-xs text-slate-500">Role-based operational portal</p>
                  </div>
                </div>
                <Link href="/" className="text-xs text-slate-500 hover:text-slate-800 inline-flex items-center gap-1">
                  <ArrowLeft className="h-3.5 w-3.5" /> Portal
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {error && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">Email Address</label>
                  <div className="relative">
                    <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="user@parkflow.local"
                      className="pl-9"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-700">Password</label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                    <Input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="pl-9"
                    />
                  </div>
                </div>

                <Button type="submit" className="w-full" disabled={loading || demoLoading}>
                  {loading ? "Signing in..." : "Sign In"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="w-full">
            <CardHeader>
              <CardTitle className="text-sm">Demo Role Accounts (Inspect &amp; Launch)</CardTitle>
              <p className="text-xs text-slate-500">
                Select a role to inspect its RBAC permissions, or launch a server-authenticated demo session.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2" data-testid="demo-account-grid">
                {DEMO_ACCOUNTS.map((acc) => {
                  const modCount = Object.keys(PERMISSION_MATRIX[acc.roleCode] ?? {}).length;
                  const isSelected = selectedRole.email === acc.email;
                  return (
                    <button
                      key={acc.email}
                      type="button"
                      onClick={() => {
                        setSelectedRole(acc);
                        setEmail(acc.email);
                        setPassword("");
                        setError("");
                      }}
                      className={`text-left rounded-md border px-3 py-2 transition-colors cursor-pointer ${
                        isSelected
                          ? "border-blue-600 bg-blue-50/70"
                          : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-semibold text-slate-900">{acc.role}</span>
                        <span className="text-[10px] text-slate-500 shrink-0">{modCount} mod</span>
                      </div>
                      <div className="text-[11px] text-slate-500 truncate">{acc.email}</div>
                    </button>
                  );
                })}
              </div>

              <Button
                type="button"
                variant="outline"
                data-testid="demo-signin-btn"
                disabled={demoLoading || loading}
                onClick={() => handleDemoLogin(selectedRole.roleCode)}
                className="w-full"
              >
                <LogIn className="h-4 w-4" />
                {demoLoading ? "Starting demo session..." : `Demo Sign In as ${selectedRole.role}`}
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Assigned Role Permissions Matrix Preview */}
        <Card className="w-full">
          <CardHeader className="flex flex-row items-center justify-between py-3.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-blue-600" />
              <CardTitle className="text-sm">
                Assigned Permissions: {selectedRole.role}
              </CardTitle>
            </div>
            <Badge variant="info">{permEntries.length} Modules Accessible</Badge>
          </CardHeader>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                  <tr>
                    <th className="px-4 py-2 font-medium">Module</th>
                    <th className="px-4 py-2 font-medium">Assigned Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {permEntries.map(([modCode, actions]) => (
                    <tr key={modCode}>
                      <td className="px-4 py-2 font-medium text-slate-800 whitespace-nowrap">
                        {MODULE_LABELS[modCode] ?? modCode}
                      </td>
                      <td className="px-4 py-2">
                        <div className="flex flex-wrap gap-1.5">
                          {actions.map((act) => (
                            <Badge
                              key={act}
                              variant={
                                act === "approve" || act === "manage_users" || act === "manage_finance"
                                  ? "warning"
                                  : act === "delete"
                                    ? "danger"
                                    : "neutral"
                              }
                            >
                              {act}
                            </Badge>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
