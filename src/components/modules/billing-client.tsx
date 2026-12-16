"use client";

import React, { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { formatCurrency } from "@/lib/utils";

export function BillingClient({ canApprove, canCreate }: { canApprove: boolean; canCreate: boolean }) {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [payments, setPayments] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [refunds, setRefunds] = useState<any[]>([]);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const [rates, setRates] = useState<any[]>([]);
  const [refundPaymentId, setRefundPaymentId] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundReason, setRefundReason] = useState("");
  const [msg, setMsg] = useState("");
  const [err, setErr] = useState("");

  async function loadAll() {
    const [pRes, rRes, rateRes] = await Promise.all([
      fetch("/api/billing/pay?pageSize=25"),
      fetch("/api/billing/refunds"),
      fetch("/api/billing/rates"),
    ]);
    if (pRes.ok) {
      const d = await pRes.json();
      setPayments(d.items || []);
    }
    if (rRes.ok) {
      const d = await rRes.json();
      setRefunds(d.items || []);
    }
    if (rateRes.ok) {
      const d = await rateRes.json();
      setRates(d.items || []);
    }
  }

  useEffect(() => {
    Promise.all([
      fetch("/api/billing/pay?pageSize=25").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/billing/refunds").then((r) => (r.ok ? r.json() : null)),
      fetch("/api/billing/rates").then((r) => (r.ok ? r.json() : null)),
    ]).then(([p, ref, rt]) => {
      if (p) setPayments(p.items || []);
      if (ref) setRefunds(ref.items || []);
      if (rt) setRates(rt.items || []);
    });
  }, []);

  async function handleRequestRefund(e: React.FormEvent) {
    e.preventDefault();
    setErr("");
    setMsg("");
    const res = await fetch("/api/billing/refunds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        paymentId: refundPaymentId,
        amount: Number(refundAmount),
        reason: refundReason,
      }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Refund request failed");
      return;
    }
    setMsg(`Refund ${d.refund.refundRef} requested for supervisor/finance approval.`);
    setRefundPaymentId("");
    setRefundAmount("");
    setRefundReason("");
    loadAll();
  }

  async function handleReviewRefund(refundId: string, decision: "APPROVED" | "REJECTED") {
    setErr("");
    setMsg("");
    const res = await fetch("/api/billing/refunds", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refundId, decision }),
    });
    const d = await res.json();
    if (!res.ok) {
      setErr(d.error || "Failed to review refund");
      return;
    }
    setMsg(`Refund ${decision.toLowerCase()}.`);
    loadAll();
  }

  return (
    <div className="space-y-6">
      {err && (
        <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{err}</div>
      )}
      {msg && (
        <div className="rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">{msg}</div>
      )}

      {canCreate && (
        <Card>
          <CardHeader>
            <CardTitle>Request Refund (Maker-Checker Controlled)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleRequestRefund} className="grid gap-3 sm:grid-cols-4 items-end">
              <div>
                <label className="text-xs font-medium text-slate-700">Payment *</label>
                <select
                  required
                  value={refundPaymentId}
                  onChange={(e) => setRefundPaymentId(e.target.value)}
                  className="mt-1 flex h-9 w-full rounded-md border border-slate-300 bg-white px-3 text-sm"
                >
                  <option value="">Select payment...</option>
                  {payments
                    .filter((p) => p.status === "SUCCESS")
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.paymentRef} - {formatCurrency(p.amount)} ({p.bill?.session?.vehicle?.registrationNumber})
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Amount *</label>
                <Input
                  type="number"
                  step="0.01"
                  required
                  value={refundAmount}
                  onChange={(e) => setRefundAmount(e.target.value)}
                  placeholder="50.00"
                  className="mt-1"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Reason *</label>
                <Input
                  required
                  value={refundReason}
                  onChange={(e) => setRefundReason(e.target.value)}
                  placeholder="Duplicate charge / billing error"
                  className="mt-1"
                />
              </div>
              <Button type="submit">Submit Refund Request</Button>
            </form>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Recent Payments & Receipts</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Payment Ref</th>
                  <th className="px-4 py-2.5">Vehicle</th>
                  <th className="px-4 py-2.5">Method</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Receipt</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.paymentRef}</td>
                    <td className="px-4 py-2.5 font-medium">
                      {p.bill?.session?.vehicle?.registrationNumber ?? "-"}
                    </td>
                    <td className="px-4 py-2.5">
                      {p.paymentMethod?.name}
                      {p.isTestMode && (
                        <span className="ml-1.5 text-[10px] text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded">
                          TEST MODE
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-semibold">{formatCurrency(p.amount)}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{p.receipt?.receiptNumber ?? "-"}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={p.status === "SUCCESS" ? "success" : "warning"}>{p.status}</Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Refund Requests & Approvals</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Refund Ref</th>
                  <th className="px-4 py-2.5">Payment Ref</th>
                  <th className="px-4 py-2.5">Amount</th>
                  <th className="px-4 py-2.5">Reason</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {refunds.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.refundRef}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.payment?.paymentRef}</td>
                    <td className="px-4 py-2.5 font-semibold">{formatCurrency(r.amount)}</td>
                    <td className="px-4 py-2.5 text-slate-600">{r.reason}</td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          r.status === "PROCESSED"
                            ? "success"
                            : r.status === "REJECTED"
                              ? "danger"
                              : "warning"
                        }
                      >
                        {r.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5">
                      {r.status === "REQUESTED" && canApprove && (
                        <div className="flex gap-2">
                          <Button size="sm" onClick={() => handleReviewRefund(r.id, "APPROVED")}>
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => handleReviewRefund(r.id, "REJECTED")}
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {refunds.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                      No refund requests found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Active Tariff Rate Plans</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5">Plan Name</th>
                  <th className="px-4 py-2.5">Vehicle Category</th>
                  <th className="px-4 py-2.5">Grace</th>
                  <th className="px-4 py-2.5">Hourly Rate</th>
                  <th className="px-4 py-2.5">Daily Max</th>
                  <th className="px-4 py-2.5">Lost Ticket Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rates.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-2.5 font-medium">{r.name}</td>
                    <td className="px-4 py-2.5">{r.vehicleCategory?.name}</td>
                    <td className="px-4 py-2.5">{r.graceMinutes}m</td>
                    <td className="px-4 py-2.5">{formatCurrency(r.hourlyRate)}</td>
                    <td className="px-4 py-2.5">{formatCurrency(r.dailyMaxRate)}</td>
                    <td className="px-4 py-2.5">{formatCurrency(r.lostTicketFee)}</td>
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
