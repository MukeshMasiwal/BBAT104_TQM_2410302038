"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function TqmClient({ canCreate }: { canCreate: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [kpis, setKpis] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [defects, setDefects] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [locations, setLocations] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [assets, setAssets] = useState<any[]>([]);
  const [locationId, setLocationId] = useState("");
  const [assetId, setAssetId] = useState("");
  const [title, setTitle] = useState("");
  const [moduleName, setModuleName] = useState("M03_ENTRY_EXIT");
  const [rootCauseCat, setRootCauseCat] = useState("Process");
  const [severity] = useState("MEDIUM");
  const [description, setDescription] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [err, setErr] = useState("");

  async function loadTqm() {
    const res = await fetch("/api/tqm");
    if (res.ok) {
      const d = await res.json();
      setKpis(d.kpis || []);
      setDefects(d.defects || []);
      setLocations(d.locations || []);
      setAssets(d.assets || []);
      if (!locationId && d.locations?.length) setLocationId(d.locations[0].id);
    }
  }

  useEffect(() => {
    fetch("/api/tqm")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setKpis(d.kpis || []);
        setDefects(d.defects || []);
        setLocations(d.locations || []);
        setAssets(d.assets || []);
        if (d.locations?.length) setLocationId(d.locations[0].id);
      });
  }, []);

  async function handleAddDefect(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    const res = await fetch("/api/tqm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        module: moduleName,
        locationId: locationId || undefined,
        assetId: assetId || undefined,
        rootCauseCat,
        severity,
        description,
        actionPlan: actionPlan || undefined,
        ownerName: ownerName || undefined,
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      setErr(d.error || "Failed to record defect");
      return;
    }
    setTitle("");
    setDescription("");
    setActionPlan("");
    setOwnerName("");
    setAssetId("");
    loadTqm();
  }

  const locationAssets = assets.filter((a) => !locationId || a.locationId === locationId);

  return (
    <div className="space-y-6">
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {kpis.map((k) => (
          <Card key={k.code}>
            <CardContent className="pt-5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono text-slate-500">{k.code}</span>
                <Badge variant="info">{k.source}</Badge>
              </div>
              <div className="text-sm font-medium text-slate-700 mt-1">{k.name}</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">{k.value}</div>
              <div className="text-xs text-slate-500 mt-1">Target: {k.target}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {canCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Log Process Defect & Corrective Action (CAPA)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAddDefect} className="grid gap-3 sm:grid-cols-4 items-end">
              <div>
                <label className="text-xs font-medium text-slate-700">Location</label>
                <select
                  value={locationId}
                  onChange={(e) => {
                    setLocationId(e.target.value);
                    setAssetId("");
                  }}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  {locations.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} ({l.code})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Asset / Equipment (Optional)</label>
                <select
                  value={assetId}
                  onChange={(e) => setAssetId(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">None / Process-level</option>
                  {locationAssets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.assetCode} - {a.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Defect Title *</label>
                <Input required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Slow QR scan at Gate 1" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Module</label>
                <select
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="M01_CUSTOMERS">M01 Customers</option>
                  <option value="M02_FACILITY">M02 Facility & Slots</option>
                  <option value="M03_ENTRY_EXIT">M03 Entry & Exit</option>
                  <option value="M05_BILLING">M05 Billing & Payment</option>
                  <option value="M07_MAINTENANCE">M07 Maintenance</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Root Cause Category</label>
                <select
                  value={rootCauseCat}
                  onChange={(e) => setRootCauseCat(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="Process">Process</option>
                  <option value="Hardware">Hardware</option>
                  <option value="Human Error">Human Error</option>
                  <option value="Software">Software</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Description *</label>
                <Input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Observed issue..." className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Corrective Action Plan</label>
                <Input value={actionPlan} onChange={(e) => setActionPlan(e.target.value)} placeholder="Recalibrate scanner" className="mt-1" />
              </div>
              <div className="flex gap-2">
                <Input value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Owner name" />
                <Button type="submit">Record</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Defect Register & Corrective Actions</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Asset</th>
                  <th className="px-4 py-2.5">Root Cause</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-4 py-2.5">Corrective Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {defects.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{d.defectCode}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{d.location?.code ?? "GLOBAL"}</td>
                    <td className="px-4 py-2.5 font-medium">{d.title}</td>
                    <td className="px-4 py-2.5 text-xs">{d.asset?.assetCode ?? "-"}</td>
                    <td className="px-4 py-2.5 text-xs">{d.rootCauseCat}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={d.severity === "CRITICAL" || d.severity === "HIGH" ? "danger" : "warning"}>
                        {d.severity}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {d.correctiveActions?.[0]?.actionPlan ?? "-"}
                    </td>
                  </tr>
                ))}
                {defects.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      No defects recorded in your assigned scope.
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
