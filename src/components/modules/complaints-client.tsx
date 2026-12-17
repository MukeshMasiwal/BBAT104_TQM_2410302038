"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

export function ComplaintsClient({
  canEdit,
  isCustomer = false,
}: {
  canEdit: boolean;
  isCustomer?: boolean;
}) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [complaints, setComplaints] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [locations, setLocations] = useState<any[]>([]);
  const [locationId, setLocationId] = useState("");
  const [category, setCategory] = useState("BILLING_DISPUTE");
  const [priority] = useState("MEDIUM");
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadAll() {
    const res = await fetch("/api/complaints");
    if (res.ok) {
      const d = await res.json();
      setComplaints(d.complaints || []);
      setLocations(d.locations || []);
      if (!locationId && d.locations?.length) {
        setLocationId(d.locations[0].id);
      }
    }
  }

  useEffect(() => {
    fetch("/api/complaints")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (!d) return;
        setComplaints(d.complaints || []);
        setLocations(d.locations || []);
        if (d.locations?.length) {
          setLocationId(d.locations[0].id);
        }
      });
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/complaints", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        category,
        priority,
        subject,
        description,
        locationId: locationId || undefined,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to log complaint");
      return;
    }
    setMsg(`Case ${d.complaint.caseNumber} logged.`);
    setSubject("");
    setDescription("");
    loadAll();
  }

  async function handleResolve(id: string) {
    setErr("");
    const res = await fetch("/api/complaints", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        id,
        status: "RESOLVED",
        resolution: "Verified and resolved by operations team",
        note: "Case marked resolved",
      }),
    });
    if (!res.ok) {
      const d = await res.json();
      setErr(d.error || "Failed to resolve complaint");
      return;
    }
    loadAll();
  }

  return (
    <div className="space-y-6">
      {err && <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>}
      {msg && <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>}

      <Card>
        <CardHeader>
          <CardTitle>Log Customer Complaint / Incident</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleCreate} className="grid gap-3 sm:grid-cols-5 items-end">
            <div>
              <label className="text-xs font-medium text-slate-700">Location</label>
              <select
                value={locationId}
                onChange={(e) => setLocationId(e.target.value)}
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
              <label className="text-xs font-medium text-slate-700">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
              >
                <option value="BILLING_DISPUTE">Billing Dispute</option>
                <option value="LOST_TICKET">Lost Ticket</option>
                <option value="VEHICLE_DAMAGE">Vehicle Damage</option>
                <option value="SECURITY_INCIDENT">Security Incident</option>
                <option value="EQUIPMENT_FAULT">Equipment Fault</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Subject *</label>
              <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Brief summary" className="mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Description *</label>
              <Input required value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Details..." className="mt-1" />
            </div>
            <Button type="submit">Submit Case</Button>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{isCustomer ? "My Submitted Cases" : "Registered Cases"}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Case No</th>
                  <th className="px-4 py-2.5">Location</th>
                  <th className="px-4 py-2.5">Category</th>
                  <th className="px-4 py-2.5">Subject</th>
                  <th className="px-4 py-2.5">Priority</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {complaints.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{c.caseNumber}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{c.location?.code ?? "GLOBAL"}</td>
                    <td className="px-4 py-2.5 text-xs">{c.category}</td>
                    <td className="px-4 py-2.5 font-medium">{c.subject}</td>
                    <td className="px-4 py-2.5">{c.priority}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={c.status === "RESOLVED" || c.status === "CLOSED" ? "success" : "warning"}>
                        {c.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {canEdit && c.status !== "RESOLVED" && c.status !== "CLOSED" && (
                        <Button size="sm" variant="outline" onClick={() => handleResolve(c.id)}>
                          Resolve
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
                {complaints.length === 0 && (
                  <tr>
                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                      {isCustomer
                        ? "You have not submitted any complaints or support requests yet."
                        : "No complaints found in your assigned scope."}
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
