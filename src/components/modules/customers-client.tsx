"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { validateVehicleRegistration } from "@/lib/utils";
import { Trash2 } from "lucide-react";

interface CustomersClientProps {
  canCreate: boolean;
  isCustomer?: boolean;
  defaultCustomerName?: string;
}

export function CustomersClient({
  canCreate,
  isCustomer = false,
  defaultCustomerName = "",
}: CustomersClientProps) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [vehicles, setVehicles] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [categories, setCategories] = useState<any[]>([]);
  const [q, setQ] = useState("");
  const [customerName, setCustomerName] = useState(defaultCustomerName);
  const [regNo, setRegNo] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [make, setMake] = useState("");
  const [model, setModel] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function loadVehicles(queryText = q) {
    const res = await fetch(`/api/vehicles?q=${encodeURIComponent(queryText)}&pageSize=30`);
    if (res.ok) {
      const d = await res.json();
      setVehicles(d.items || []);
      setCategories(d.categories || []);
    }
  }

  useEffect(() => {
    fetch(`/api/vehicles?q=&pageSize=30`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setVehicles(d.items || []);
        setCategories(d.categories || []);
      });
  }, []);

  async function handleRegisterVehicle(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!customerName.trim() || customerName.trim().length < 2) {
      setError("Customer name is required (at least 2 characters).");
      return;
    }

    const plateCheck = validateVehicleRegistration(regNo);
    if (!plateCheck.valid) {
      setError(plateCheck.error || "Invalid vehicle registration number.");
      return;
    }

    if (!categoryId) {
      setError("Please select the vehicle category.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/vehicles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName: customerName.trim(),
          registrationNumber: plateCheck.normalized,
          categoryId,
          make: make.trim() || undefined,
          model: model.trim() || undefined,
        }),
      });
      const d = await res.json();
      if (!res.ok) {
        setError(d.error || "Failed to register vehicle");
        return;
      }
      setSuccess(
        `Registered vehicle ${d.vehicle.registrationNumber} (${d.vehicle.category.name}) for ${d.vehicle.customer?.fullName ?? customerName.trim()}.`
      );
      setRegNo("");
      setCategoryId("");
      setMake("");
      setModel("");
      if (!isCustomer) {
        setCustomerName("");
      }
      loadVehicles();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteVehicle(vehicleId: string, plate: string) {
    setError("");
    setSuccess("");
    const res = await fetch(`/api/vehicles?id=${encodeURIComponent(vehicleId)}`, {
      method: "DELETE",
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || `Failed to remove vehicle ${plate}`);
      return;
    }
    setSuccess(`Removed vehicle ${plate}.`);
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
            <form onSubmit={handleRegisterVehicle} className="space-y-4">
              {error && (
                <div
                  role="alert"
                  className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
                >
                  {error}
                </div>
              )}
              {success && (
                <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                  {success}
                </div>
              )}

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Customer Name *</label>
                  <Input
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">
                    Vehicle Registration Number *
                  </label>
                  <Input
                    required
                    value={regNo}
                    onChange={(e) => setRegNo(e.target.value.toUpperCase())}
                    placeholder="DL01AB1234 / DEB1234 / 22BH1234AA"
                    className="mt-1 font-mono"
                  />
                  <p className="mt-1 text-[11px] text-slate-500">
                    Indian Standard, Legacy, or Bharat Series (spaces/hyphens normalized automatically).
                  </p>
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Vehicle Category *</label>
                  <select
                    required
                    aria-label="Vehicle Category"
                    value={categoryId}
                    onChange={(e) => setCategoryId(e.target.value)}
                    className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                  >
                    <option value="">Select vehicle category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-3 items-end">
                <div>
                  <label className="text-xs font-medium text-slate-700">Make (Optional)</label>
                  <Input
                    value={make}
                    onChange={(e) => setMake(e.target.value)}
                    placeholder="Honda / Tata / Hyundai"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-slate-700">Model (Optional)</label>
                  <Input
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="City / Nexon EV / Activa"
                    className="mt-1"
                  />
                </div>
                <Button type="submit" disabled={submitting}>
                  {submitting ? "Registering..." : "Register Vehicle"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <CardTitle>{isCustomer ? "My Registered Vehicles" : "Registered Vehicles"}</CardTitle>
          <div className="flex gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={isCustomer ? "Search my vehicles..." : "Search plate or customer..."}
              className="w-56"
            />
            <Button size="sm" variant="outline" onClick={() => loadVehicles(q)}>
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
                  {isCustomer && <th className="px-4 py-2.5">Action</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {vehicles.map((v) => (
                  <tr key={v.id}>
                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-900">
                      <div className="flex items-center gap-2">
                        <span>{v.registrationNumber}</span>
                        {v.isSampleData && !isCustomer && (
                          <Badge variant="neutral">Synthetic Test</Badge>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-2.5">{v.category.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {[v.make, v.model].filter(Boolean).join(" ") || "-"}
                    </td>
                    <td className="px-4 py-2.5 text-slate-600">
                      {v.customer
                        ? v.customer.phone
                          ? `${v.customer.fullName} (${v.customer.phone})`
                          : v.customer.fullName
                        : "Walk-in / Unlinked"}
                    </td>
                    <td className="px-4 py-2.5">
                      {v.activeSession ? (
                        <Badge variant="info">Parked ({v.activeSession.slot.slotNumber})</Badge>
                      ) : (
                        <Badge variant="neutral">Idle</Badge>
                      )}
                    </td>
                    {isCustomer && (
                      <td className="px-4 py-2.5">
                        {!v.activeSession && (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDeleteVehicle(v.id, v.registrationNumber)}
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Remove
                          </Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
                {vehicles.length === 0 && (
                  <tr>
                    <td colSpan={isCustomer ? 6 : 5} className="px-4 py-6 text-center text-slate-500">
                      {isCustomer
                        ? "You have not registered any vehicles yet."
                        : "No registered vehicles found."}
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
