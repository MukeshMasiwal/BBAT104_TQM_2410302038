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
  const [title, setTitle] = useState("");
  const [moduleName, setModuleName] = useState("M03_ENTRY_EXIT");
  const [rootCauseCat, setRootCauseCat] = useState("Process");
  const [severity] = useState("MEDIUM");
  const [description, setDescription] = useState("");
  const [actionPlan, setActionPlan] = useState("");
  const [ownerName, setOwnerName] = useState("");

  async function loadTqm() {
    const res = await fetch("/api/tqm");
    if (res.ok) {
      const d = await res.json();
      setKpis(d.kpis || []);
      setDefects(d.defects || []);
    }
  }

  useEffect(() => {
    fetch("/api/tqm")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setKpis(d.kpis || []);
        setDefects(d.defects || []);
      });
  }, []);

  async function handleAddDefect(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch("/api/tqm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        module: moduleName,
        rootCauseCat,
        severity,
        description,
        actionPlan: actionPlan || undefined,
        ownerName: ownerName || undefined,
      }),
    });
    if (res.ok) {
      setTitle("");
      setDescription("");
      setActionPlan("");
      setOwnerName("");
      loadTqm();
    }
  }

  return (
    <div className="space-y-6">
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
            <form onSubmit={handleAddDefect} className="grid gap-3 sm:grid-cols-3 items-end">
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
                  <th className="px-4 py-2.5">Title</th>
                  <th className="px-4 py-2.5">Module</th>
                  <th className="px-4 py-2.5">Root Cause</th>
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-4 py-2.5">Corrective Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {defects.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{d.defectCode}</td>
                    <td className="px-4 py-2.5 font-medium">{d.title}</td>
                    <td className="px-4 py-2.5 text-xs">{d.module}</td>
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
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
