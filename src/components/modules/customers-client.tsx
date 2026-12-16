"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function CustomersClient({ canCreate }: { canCreate: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [vehicles, setVehicles] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [categories, setCategories] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [regNo, setRegNo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function loadVehicles() {
    const res = await fetch(`/api/vehicles?q=${encodeURIComponent(q)}&pageSize=30`);
    if (res.ok) {
      const d = await res.json();
      setVehicles(d.items || []);
      setCategories(d.categories || []);
      if (!categoryId && d.categories?.length) {
        setCategoryId(d.categories[0].id);
      }
    }
  }

  useEffect(() => {
    fetch(`/api/vehicles?q=&pageSize=30`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setVehicles(d.items || []);
        setCategories(d.categories || []);
        if (d.categories?.length) {
          setCategoryId(d.categories[0].id);
        }
      });
  }, []);

  async function handleRegisterVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");
    const res = await fetch("/api/vehicles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        registrationNumber: regNo,
        categoryId,
        make,
        model,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to register vehicle");
      return;
    }
    setSuccess(`Registered vehicle ${d.vehicle.registrationNumber}`);
    setRegNo("");
    setMake("");
    setModel("");
    loadVehicles();
  }

  return (
    <div className="space-y-6">
      {canCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Register New Vehicle</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRegisterVehicle} className="grid gap-3 sm:grid-cols-5 items-end">
              {error && (
                <div className="sm:col-span-5 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              {success && (
                <div className="sm:col-span-5 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  {success}
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-slate-700">Plate Number *</label>
                <Input
                  required
                  value={regNo}
                  onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                  placeholder="MH12DE1433"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Category *</label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Make</label>
                <Input
                  value={make}
                  onChange={(e) => setMake(e.target.value)}
                  placeholder="Honda / Tata"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Model</label>
                <Input
                  value={model}
                  onChange={(e) => setModel(e.target.value)}
                  placeholder="City / Nexon EV"
                  className="mt-1"
                />
              </div>
              <Button type="submit">Register Vehicle</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle>Registered Vehicles</CardTitle>
          <div className="flex gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search plate or customer..."
              className="w-56"
            />
            <Button size="sm" variant="outline" onClick={loadVehicles}>
              Search
            </Button>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Registration No</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Make / Model</th>
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      {v.registrationNumber}
                    </td>
                    <td className="px-4 py-2.5">{v.category.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {[v.make, v.model].filter(Boolean).join(" ") || "-"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {v.customer ? `${v.customer.fullName} (${v.customer.phone})` : "Walk-in / Unlinked"}
                    </td>
                    <td className="px-4 py-2.5">
                      {v.activeSession ? (
                        <Badge variant="info">Parked ({v.activeSession.slot.slotNumber})</Badge>
                      ) : (
                        <Badge variant="neutral">Idle</Badge>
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
