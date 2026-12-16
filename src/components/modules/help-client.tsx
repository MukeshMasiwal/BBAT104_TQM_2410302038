"use client";

import React, { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { AccordionItem } from "@/components/ui/accordion";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { BookOpen, HelpCircle, Search, ShieldAlert } from "lucide-react";

interface FaqEntry {
  id: string;
  category: "Entry & Exit" | "Billing & Refunds" | "Slots & Maintenance" | "Security & RBAC";
  question: string;
  answer: string;
}

const FAQS: FaqEntry[] = [
  {
    id: "faq-1",
    category: "Entry & Exit",
    question: "How does automatic slot allocation prevent double booking?",
    answer:
      "During vehicle entry, ParkFlow uses an atomic database compare-and-swap update inside a PostgreSQL transaction alongside a unique activeSlotId constraint on ParkingSession. If two operators attempt to claim the same slot simultaneously, only one succeeds and the other is automatically assigned the next compatible slot or receives a conflict alert.",
  },
  {
    id: "faq-2",
    category: "Entry & Exit",
    question: "Why is a vehicle rejected with 'already has an active parking session'?",
    answer:
      "Poka-Yoke duplicate-entry protection prevents issuing two active tickets for the same vehicle registration number. Locate the existing session in the Exit Verification tab or Active Sessions list to settle and close it first.",
  },
  {
    id: "faq-3",
    category: "Entry & Exit",
    question: "How do I handle a lost parking ticket at exit?",
    answer:
      "Search the vehicle by registration number in Exit Verification, check 'Lost Ticket Case (adds penalty fee)', and click 'Generate Bill'. The system applies the configured lost-ticket fee from the active Rate Plan. Exceptional waivers require Supervisor or Manager approval.",
  },
  {
    id: "faq-4",
    category: "Billing & Refunds",
    question: "How are parking fees, grace periods, and daily caps calculated?",
    answer:
      "Stays within the configured grace period (default 15 minutes) are charged ₹0. Beyond the grace period, duration is rounded up to the nearest hour and multiplied by the vehicle category's hourly rate, capped at the daily maximum rate per 24-hour block. Active monthly/annual permits waive base charges.",
  },
  {
    id: "faq-5",
    category: "Billing & Refunds",
    question: "Why can't I approve a refund that I requested?",
    answer:
      "ParkFlow enforces Maker-Checker financial controls: the staff member who initiates a refund request cannot approve or reject it. A Finance Officer, Parking Manager, or Admin must review and approve the refund.",
  },
  {
    id: "faq-6",
    category: "Billing & Refunds",
    question: "Are digital UPI/Card payments connected to a live bank?",
    answer:
      "No. Until live gateway merchant credentials are configured, digital payments run through the clearly labelled TEST_DIGITAL_GATEWAY (isTestMode: true) with idempotency protection to prevent duplicate charges.",
  },
  {
    id: "faq-7",
    category: "Slots & Maintenance",
    question: "What happens when an asset or slot is marked faulty?",
    answer:
      "Reporting a fault on an asset in Maintenance & Assets marks the asset FAULTY and automatically moves any linked available slot to MAINTENANCE so it cannot be allocated. Reopening a blocked/maintenance slot requires Supervisor or Manager verification.",
  },
  {
    id: "faq-8",
    category: "Security & RBAC",
    question: "How are role permissions enforced?",
    answer:
      "Permissions are enforced server-side on every API route and Server Component using requirePermission(module, action). Even if a user navigates directly to a restricted URL like /dashboard/admin, the server blocks access and redirects or returns HTTP 403.",
  },
];

export function HelpClient() {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState<string>("ALL");

  const filteredFaqs = FAQS.filter((f) => {
    const matchesCat = category === "ALL" || f.category === category;
    const matchesQuery =
      !query.trim() ||
      f.question.toLowerCase().includes(query.toLowerCase()) ||
      f.answer.toLowerCase().includes(query.toLowerCase());
    return matchesCat && matchesQuery;
  });

  return (
    <div className="space-y-6">
      <Alert variant="info">
        <BookOpen className="h-4 w-4" />
        <AlertTitle>Q10 Quality Goal: Documentation & Operational Help</AlertTitle>
        <AlertDescription>
          Interactive guide for operators, cashiers, supervisors, maintenance staff, and auditors. Full offline reference is also available in <code>docs/USER_MANUAL.md</code>.
        </AlertDescription>
      </Alert>

      {/* Quick Process Flow Card */}
      <Card>
        <CardHeader>
          <CardTitle>Standard End-to-End Parking Lifecycle</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {[
              "1. Vehicle Identification",
              "2. Atomic Slot Allocation",
              "3. QR Ticket Issued",
              "4. Active Session",
              "5. QR / Plate Lookup",
              "6. Fee & Bill Generation",
              "7. Idempotent Payment",
              "8. Exit Authorized & Slot Released",
            ].map((step, i) => (
              <React.Fragment key={step}>
                <Badge variant="neutral" className="py-1 px-2.5">
                  {step}
                </Badge>
                {i < 7 && <span className="text-slate-400">→</span>}
              </React.Fragment>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Search & Filterable FAQ */}
      <Card>
        <CardHeader className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <CardTitle className="flex items-center gap-2">
              <HelpCircle className="h-4 w-4 text-blue-600" />
              <span>Frequently Asked Questions</span>
            </CardTitle>
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search help topics..."
                className="pl-9"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {["ALL", "Entry & Exit", "Billing & Refunds", "Slots & Maintenance", "Security & RBAC"].map(
              (cat) => (
                <Button
                  key={cat}
                  size="sm"
                  variant={category === cat ? "primary" : "outline"}
                  onClick={() => setCategory(cat)}
                >
                  {cat}
                </Button>
              )
            )}
          </div>
        </CardHeader>
        <CardContent>
          {filteredFaqs.length > 0 ? (
            <div>
              {filteredFaqs.map((faq, idx) => (
                <AccordionItem
                  key={faq.id}
                  title={`${faq.question} [${faq.category}]`}
                  defaultOpen={idx === 0}
                >
                  {faq.answer}
                </AccordionItem>
              ))}
            </div>
          ) : (
            <p className="text-sm text-slate-500 py-4 text-center">
              No matching help articles found for &quot;{query}&quot;.
            </p>
          )}
        </CardContent>
      </Card>

      {/* Backup & Recovery Quick Reference */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <span>Database Backup & Recovery Summary</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="text-xs text-slate-600 space-y-2">
          <p>
            • <strong>Neon Point-in-Time Recovery (PITR):</strong> Neon PostgreSQL maintains continuous WAL history, allowing instant branch creation from any timestamp before an incident.
          </p>
          <p>
            • <strong>Logical Backup Command:</strong> <code>pg_dump &quot;&lt;NEON_DIRECT_CONNECTION_STRING&gt;&quot; -Fc -f parkflow_backup.dump</code>
          </p>
          <p>
            • <strong>Restore Command:</strong> <code>pg_restore -d &quot;&lt;NEON_DIRECT_CONNECTION_STRING&gt;&quot; --clean --if-exists parkflow_backup.dump</code>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
