"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function MaintenanceClient({ canVerify }: { canVerify: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [assets, setAssets] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [workOrders, setWorkOrders] = useState<any[]>([]);
  const [assetId, setAssetId] = useState("");
  const [priority, setPriority] = useState("HIGH");
  const [description, setDescription] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadAll() {
    const res = await fetch("/api/maintenance");
    if (res.ok) {
      const d = await res.json();
      setAssets(d.assets || []);
      setWorkOrders(d.workOrders || []);
      if (!assetId && d.assets?.length) setAssetId(d.assets[0].id);
    }
  }

  useEffect(() => {
    fetch("/api/maintenance")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setAssets(d.assets || []);
        setWorkOrders(d.workOrders || []);
        if (d.assets?.length) setAssetId(d.assets[0].id);
      });
  }, []);

  async function handleReportFault(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/maintenance", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ assetId, priority, description }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to report fault");
      return;
    }
    setMsg(`Work Order ${d.workOrder.workOrderCode} created. Asset marked FAULTY.`);
    setDescription("");
    loadAll();
  }

  async function handleCompleteWorkOrder(workOrderId: string, verifyReopen: boolean) {
    setErr("");
    setMsg("");
    const res = await fetch("/api/maintenance", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workOrderId,
        status: "COMPLETED",
        repairNotes: "Repaired and inspected",
        verifyReopen,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Update failed");
      return;
    }
    setMsg(verifyReopen ? "Repair verified & asset/slot reopened." : "Work order completed.");
    loadAll();
  }

  return (
    <div className="space-y-6">
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
      {msg && <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      <Card>
        <CardHeader>
          <CardTitle>Report Equipment / Slot Fault</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleReportFault} className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <label className="text-xs font-medium text-slate-700">Asset *</label>
              <select
                value={assetId}
                onChange={(e) => setAssetId(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                {assets.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.assetCode} - {a.name} ({a.status})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Priority *</label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Fault Description *</label>
              <Input
                required
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Barrier arm stuck / EV charger offline"
                className="mt-1"
              />
            </div>
            <Button type="submit" variant="danger">
              Report Fault & Block
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Work Orders</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">WO Code</th>
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5">Issue</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {workOrders.map((w) => (
                  <tr key={w.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{w.workOrderCode}</td>
                    <td className="px-4 py-2.5 font-medium">{w.request?.asset?.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{w.request?.description}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={w.status === "COMPLETED" ? "success" : "warning"}>{w.status}</Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {w.status !== "COMPLETED" && (
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => handleCompleteWorkOrder(w.id, false)}>
                            Mark Repaired
                          </Button>
                          {canVerify && (
                            <Button size="sm" onClick={() => handleCompleteWorkOrder(w.id, true)}>
                              Verify & Reopen
                            </Button>
                          )}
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
