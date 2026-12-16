"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { formatCurrency } from "@/lib/utils";
import { Download } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

export function ReportsClient({ canExport }: { canExport: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [data, setData] = useState<any>(null);

  useEffect(() => {
    fetch("/api/reports")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setData(d));
  }, []);

  if (!data) {
    return <div className="text-sm text-slate-500">Loading analytics from Neon PostgreSQL...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <p className="text-xs text-slate-500">
          All figures are computed directly from live PostgreSQL session, slot, and payment records.
        </p>
        {canExport && (
          <a href="/api/reports?format=csv">
            <Button size="sm" variant="outline">
              <Download className="h-4 w-4" /> Export Revenue CSV
            </Button>
          </a>
        )}
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Today&apos;s Revenue</div>
            <div className="text-2xl font-bold mt-1">{formatCurrency(data.finance.todayRevenue)}</div>
            <div className="text-xs text-slate-500 mt-1">
              Cash: {formatCurrency(data.finance.cashToday)} · Digital: {formatCurrency(data.finance.digitalToday)}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Monthly Revenue</div>
            <div className="text-2xl font-bold mt-1">{formatCurrency(data.finance.monthRevenue)}</div>
            <div className="text-xs text-slate-500 mt-1">
              Pending Bills: {data.finance.pendingBills}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Slot Occupancy</div>
            <div className="text-2xl font-bold mt-1">
              {data.capacity.occupied} / {data.capacity.total}
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Available: {data.capacity.available} · Blocked: {data.capacity.blocked}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-5">
            <div className="text-xs text-slate-500">Daily Gate Volume</div>
            <div className="text-2xl font-bold mt-1">
              {data.operations.todayEntries} In / {data.operations.todayExits} Out
            </div>
            <div className="text-xs text-slate-500 mt-1">
              Active Sessions: {data.operations.activeSessions}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Vehicle Category Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.categoryDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" fill="#0f172a" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
