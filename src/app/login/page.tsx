"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Lock, Mail, ArrowLeft } from "lucide-react";

const DEMO_ACCOUNTS = [
  { role: "Super Admin", email: "superadmin@parkflow.local", pass: "Admin@123" },
  { role: "Admin", email: "admin@parkflow.local", pass: "Admin@123" },
  { role: "Parking Manager", email: "manager@parkflow.local", pass: "Staff@123" },
  { role: "Parking Supervisor", email: "supervisor@parkflow.local", pass: "Staff@123" },
  { role: "Entry Operator", email: "entry@parkflow.local", pass: "Staff@123" },
  { role: "Exit Operator", email: "exit@parkflow.local", pass: "Staff@123" },
  { role: "Cashier", email: "cashier@parkflow.local", pass: "Staff@123" },
  { role: "Parking Attendant", email: "attendant@parkflow.local", pass: "Staff@123" },
  { role: "Reservation Officer", email: "reservation@parkflow.local", pass: "Staff@123" },
  { role: "Maintenance Staff", email: "maintenance@parkflow.local", pass: "Staff@123" },
  { role: "Finance Officer", email: "finance@parkflow.local", pass: "Staff@123" },
  { role: "Auditor / Quality", email: "auditor@parkflow.local", pass: "Staff@123" },
  { role: "Customer", email: "customer@parkflow.local", pass: "Customer@123" },
];

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError("Network error while signing in");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-4xl grid gap-6 md:grid-cols-2 items-start">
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
                    placeholder="operator@parkflow.local"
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

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Signing in..." : "Sign In"}
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="w-full">
          <CardHeader>
            <CardTitle className="text-sm">Demo Role Accounts (Click to Fill)</CardTitle>
            <p className="text-xs text-slate-500">
              Select any role below to populate credentials for RBAC evaluation.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword(acc.pass);
                    setError("");
                  }}
                  className="text-left rounded-md border border-slate-200 bg-slate-50 px-3 py-2 hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <div className="text-xs font-semibold text-slate-900">{acc.role}</div>
                  <div className="text-[11px] text-slate-500 truncate">{acc.email}</div>
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
