"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface Slot {
  id: string;
  slotNumber: string;
  status: string;
  slotCategory: {
    name: string;
    isEv: boolean;
    isAccessible: boolean;
    vehicleCategory: { name: string };
  };
  activeSession?: { vehicle: { registrationNumber: string } } | null;
}

interface Zone {
  id: string;
  code: string;
  name: string;
  isEmergency: boolean;
  slots: Slot[];
}

interface Floor {
  id: string;
  name: string;
  zones: Zone[];
}

interface Location {
  id: string;
  name: string;
  code: string;
  floors: Floor[];
}

export function FacilityClient({
  canEdit,
  isCustomer = false,
}: {
  canEdit: boolean;
  isCustomer?: boolean;
}) {
  const [locations, setLocations] = useState<Location[]>([]);
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [newStatus, setNewStatus] = useState("BLOCKED");
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function loadFacility() {
    setLoading(true);
    try {
      const res = await fetch("/api/facility/overview");
      if (res.ok) {
        const d = await res.json();
        setLocations(d.locations || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetch("/api/facility/overview")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d) setLocations(d.locations || []);
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleSlotUpdate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedSlot) return;
    setError("");
    const res = await fetch("/api/facility/slots", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        slotId: selectedSlot.id,
        status: newStatus,
        reason,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setError(d.error || "Failed to update slot");
      return;
    }
    setSelectedSlot(null);
    setReason("");
    loadFacility();
  }

  const statusColor = (status: string) => {
    switch (status) {
      case "AVAILABLE":
        return "border-emerald-300 bg-emerald-50 text-emerald-900";
      case "OCCUPIED":
        return "border-blue-300 bg-blue-50 text-blue-900";
      case "RESERVED":
        return "border-amber-300 bg-amber-50 text-amber-900";
      default:
        return "border-red-300 bg-red-50 text-red-900";
    }
  };

  if (loading) {
    return <div className="text-sm text-slate-500">Loading facility layout...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2" data-testid="facility-status-filters">
          {(isCustomer
            ? [
                { key: "ALL", label: "All" },
                { key: "AVAILABLE", label: "Available" },
              ]
            : [
                { key: "ALL", label: "ALL" },
                { key: "AVAILABLE", label: "AVAILABLE" },
                { key: "OCCUPIED", label: "OCCUPIED" },
                { key: "RESERVED", label: "RESERVED" },
                { key: "BLOCKED", label: "BLOCKED" },
                { key: "MAINTENANCE", label: "MAINTENANCE" },
              ]
          ).map((st) => (
            <Button
              key={st.key}
              size="sm"
              variant={statusFilter === st.key ? "primary" : "outline"}
              onClick={() => setStatusFilter(st.key)}
            >
              {st.label}
            </Button>
          ))}
        </div>
        <Button size="sm" variant="outline" onClick={loadFacility}>
          Refresh Map
        </Button>
      </div>

      {selectedSlot && canEdit && (
        <Card className="border-blue-300">
          <CardHeader>
            <CardTitle>Update Slot {selectedSlot.slotNumber} Status</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSlotUpdate} className="grid gap-3 sm:grid-cols-3 items-end">
              {error && (
                <div className="sm:col-span-3 rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {error}
                </div>
              )}
              <div>
                <label className="text-xs font-medium text-slate-700">New Status</label>
                <select
                  value={newStatus}
                  onChange={(e) => setNewStatus(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="AVAILABLE">AVAILABLE</option>
                  <option value="BLOCKED">BLOCKED</option>
                  <option value="MAINTENANCE">MAINTENANCE</option>
                  <option value="EMERGENCY_LOCKED">EMERGENCY_LOCKED</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Reason *</label>
                <Input
                  required
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Sensor fault / inspection / reopened"
                  className="mt-1"
                />
              </div>
              <div className="flex gap-2">
                <Button type="submit" size="sm">
                  Save Status
                </Button>
                <Button type="button" size="sm" variant="outline" onClick={() => setSelectedSlot(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {locations.map((loc) => (
        <div key={loc.id} className="space-y-4">
          <h2 className="text-base font-semibold text-slate-900">
            {loc.name} <span className="text-xs font-mono text-slate-500">({loc.code})</span>
          </h2>
          {loc.floors.map((floor) => (
            <Card key={floor.id}>
              <CardHeader>
                <CardTitle>{floor.name}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-5">
                {floor.zones.map((zone) => {
                  const filtered = zone.slots.filter(
                    (s) => statusFilter === "ALL" || s.status === statusFilter
                  );
                  return (
                    <div key={zone.id} className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold uppercase tracking-wider text-slate-600">
                          {zone.name} ({zone.code})
                        </span>
                        {zone.isEmergency && <Badge variant="danger">Emergency Zone</Badge>}
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-2.5">
                        {filtered.map((slot) => (
                          <button
                            key={slot.id}
                            type="button"
                            onClick={() => {
                              if (canEdit) {
                                setSelectedSlot(slot);
                                setNewStatus(slot.status === "AVAILABLE" ? "BLOCKED" : "AVAILABLE");
                                setError("");
                              }
                            }}
                            className={`rounded-lg border p-2.5 text-left transition-shadow hover:shadow-sm cursor-pointer ${statusColor(slot.status)}`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-xs font-bold">{slot.slotNumber}</span>
                              <span className="text-[10px] font-medium">{slot.status.slice(0, 5)}</span>
                            </div>
                            <div className="mt-1 text-[11px] truncate opacity-80">
                              {slot.slotCategory.vehicleCategory.name}
                            </div>
                            {slot.activeSession && (
                              <div className="mt-1 font-mono text-[10px] font-semibold truncate">
                                {slot.activeSession.vehicle.registrationNumber}
                              </div>
                            )}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))}
        </div>
      ))}
    </div>
  );
}
