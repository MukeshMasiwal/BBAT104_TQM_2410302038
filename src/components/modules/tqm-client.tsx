"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { TqmToolsPanel } from "@/components/modules/tqm-tools-panel";

export function TqmClient({
  canCreate,
  canEdit = false,
}: {
  canCreate: boolean;
  canEdit?: boolean;
}) {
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
  const [rootCauseCat, setRootCauseCat] = useState("Process (Workflow)");
  const [severity, setSeverity] = useState("MEDIUM");
  const [description, setDescription] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  const [ownerName, setOwnerName] = useState("");
  const [err, setErr] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);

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
    const d = await res.json();
    if (d.defect) {
      setDefects((prev) => [d.defect, ...prev]);
    }
    setTitle("");
    setDescription("");
    setActionPlan("");
    setOwnerName("");
    setAssetId("");
    setSeverity("MEDIUM");
  }

  async function handleUpdateDefectStatus(
    defectId: string,
    status: "IN_PROGRESS" | "VERIFIED" | "CLOSED"
  ) {
    setErr("");
    setBusyId(defectId);
    try {
      const res = await fetch("/api/tqm", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ defectId, status }),
      });
      if (!res.ok) {
        const d = await res.json();
        setErr(d.error || "Failed to update CAPA status");
        return;
      }
      const d = await res.json();
      if (d.defect) {
        setDefects((prev) => prev.map((row) => (row.id === defectId ? d.defect : row)));
      } else {
        await loadTqm();
      }
    } finally {
      setBusyId(null);
    }
  }

  const locationAssets = assets.filter((a) => !locationId || a.locationId === locationId);

  return (
    <div className="space-y-6">
      {err && (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {err}
        </div>
      )}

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
            <CardTitle>Log Process Defect &amp; Corrective Action (CAPA)</CardTitle>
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
                <Input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Slow QR scan at Gate 1"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Module</label>
                <select
                  value={moduleName}
                  onChange={(e) => setModuleName(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="M01_CUSTOMERS">M01 Customers</option>
                  <option value="M02_FACILITY">M02 Facility &amp; Slots</option>
                  <option value="M03_ENTRY_EXIT">M03 Entry &amp; Exit</option>
                  <option value="M04_RESERVATIONS">M04 Reservations</option>
                  <option value="M05_BILLING">M05 Billing &amp; Payment</option>
                  <option value="M07_MAINTENANCE">M07 Maintenance</option>
                  <option value="Q10_DOCUMENTATION">Q10 Documentation</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">5M Root Cause</label>
                <select
                  value={rootCauseCat}
                  onChange={(e) => setRootCauseCat(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="People (Staff)">People (Staff)</option>
                  <option value="Process (Workflow)">Process (Workflow)</option>
                  <option value="Controls & Rules">Controls &amp; Rules</option>
                  <option value="Records & Data">Records &amp; Data</option>
                  <option value="Equipment & Infra">Equipment &amp; Infra</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Severity</label>
                <select
                  aria-label="Defect Severity"
                  value={severity}
                  onChange={(e) => setSeverity(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="LOW">LOW</option>
                  <option value="MEDIUM">MEDIUM</option>
                  <option value="HIGH">HIGH</option>
                  <option value="CRITICAL">CRITICAL</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Description *</label>
                <Input
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Observed issue..."
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Corrective Action Plan</label>
                <Input
                  value={actionPlan}
                  onChange={(e) => setActionPlan(e.target.value)}
                  placeholder="Recalibrate scanner / update SOP"
                  className="mt-1"
                />
              </div>
              <div className="sm:col-span-4 flex flex-wrap gap-2 justify-end">
                <Input
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  placeholder="Action Owner Name (optional, defaults to current user)"
                  className="sm:w-72"
                />
                <Button type="submit">Record Defect &amp; CAPA</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Defect Register &amp; Corrective Actions (CAPA)</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Code</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Title &amp; Data Origin</th>
                  <th className="px-4 py-2.5">5M Cause</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Corrective Action</th>
                  {canEdit && <th className="px-4 py-2.5">Workflow</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {defects.map((d) => {
                  const capa = d.correctiveActions?.[0];
                  return (
                    <tr key={d.id}>
                      <td className="px-4 py-2.5 font-mono text-xs">{d.defectCode}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">{d.location?.code ?? "GLOBAL"}</td>
                      <td className="px-4 py-2.5">
                        <div className="font-medium text-slate-900">{d.title}</div>
                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-500">
                          {d.asset?.assetCode && <span>Asset: {d.asset.assetCode}</span>}
                          <Badge variant={d.isSampleData ? "warning" : "neutral"}>
                            {d.isSampleData ? "Sample Data" : "Live Record"}
                          </Badge>
                        </div>
                      </td>
                      <td className="px-4 py-2.5 text-xs">{d.rootCauseCat}</td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            d.severity === "CRITICAL" || d.severity === "HIGH" ? "danger" : "warning"
                          }
                        >
                          {d.severity}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            d.status === "VERIFIED" || d.status === "CLOSED"
                              ? "success"
                              : d.status === "IN_PROGRESS"
                                ? "info"
                                : "neutral"
                          }
                        >
                          {d.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-xs text-slate-600">
                        <div>{capa?.actionPlan ?? "-"}</div>
                        {capa?.ownerName && (
                          <div className="text-[11px] text-slate-400">
                            Owner: {capa.ownerName} · CAPA: {capa.status}
                          </div>
                        )}
                      </td>
                      {canEdit && (
                        <td className="px-4 py-2.5">
                          <div className="flex flex-wrap gap-1.5">
                            {d.status === "OPEN" && (
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === d.id}
                                onClick={() => handleUpdateDefectStatus(d.id, "IN_PROGRESS")}
                              >
                                Start
                              </Button>
                            )}
                            {d.status !== "VERIFIED" && d.status !== "CLOSED" && (
                              <Button
                                size="sm"
                                variant="primary"
                                disabled={busyId === d.id}
                                onClick={() => handleUpdateDefectStatus(d.id, "VERIFIED")}
                              >
                                Verify &amp; Close
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
                {defects.length === 0 && (
                  <tr>
                    <td colSpan={canEdit ? 8 : 7} className="px-4 py-6 text-center text-slate-500">
                      No defects recorded in your assigned scope.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <TqmToolsPanel />
    </div>
  );
}
