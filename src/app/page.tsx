import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatCurrency } from "@/lib/utils";
import { CarFront, Clock, MapPin, ShieldCheck, ArrowRight } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [locations, rates, slotStats] = await Promise.all([
    prisma.parkingLocation.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
    }),
    prisma.ratePlan.findMany({
      where: { isActive: true },
      include: { vehicleCategory: true, location: true },
    }),
    prisma.parkingSlot.groupBy({
      by: ["status"],
      _count: { id: true },
    }),
  ]);

  const counts = Object.fromEntries(slotStats.map((s) => [s.status, s._count.id]));
  const totalSlots = Object.values(counts).reduce((a, b) => a + b, 0);
  const availableSlots = counts.AVAILABLE ?? 0;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-slate-900 text-white font-bold text-sm">
              PF
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900">ParkFlow TQM</div>
              <div className="text-xs text-slate-500">Parking Management System</div>
            </div>
          </div>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
          >
            <span>Sign In</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 space-y-8">
        <section className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-6">
            <div className="space-y-2 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 border border-blue-200">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>BBAT104 TQM Academic & Enterprise System</span>
              </div>
              <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                Live Parking Availability & Tariff Portal
              </h1>
              <p className="text-sm text-slate-600">
                Real-time slot occupancy, QR-verified entry and exit, automated billing, and Total Quality Management KPI tracking backed by Neon PostgreSQL.
              </p>
            </div>
            <div className="flex gap-4 shrink-0">
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-5 py-3 text-center">
                <div className="text-2xl font-bold text-emerald-700">{availableSlots}</div>
                <div className="text-xs font-medium text-emerald-800">Available Slots</div>
              </div>
              <div className="rounded-lg border border-slate-200 bg-slate-50 px-5 py-3 text-center">
                <div className="text-2xl font-bold text-slate-900">{totalSlots}</div>
                <div className="text-xs font-medium text-slate-600">Total Capacity</div>
              </div>
            </div>
          </div>
        </section>

        <section className="grid gap-6 md:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <MapPin className="h-4 w-4 text-slate-500" />
              <span>Parking Locations</span>
            </div>
            <div className="space-y-3">
              {locations.map((loc) => (
                <div key={loc.id} className="rounded-lg border border-slate-100 bg-slate-50 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-sm text-slate-900">{loc.name}</span>
                    <span className="text-xs font-mono text-slate-500">{loc.code}</span>
                  </div>
                  <p className="text-xs text-slate-600 mt-1">{loc.address}</p>
                  <div className="mt-2 flex items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <Clock className="h-3.5 w-3.5" /> {loc.operatingHours}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CarFront className="h-3.5 w-3.5" /> Capacity: {loc.totalCapacity}
                    </span>
                  </div>
                </div>
              ))}
              {locations.length === 0 && (
                <p className="text-sm text-slate-500">No active parking locations configured yet.</p>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-xs space-y-4">
            <div className="text-sm font-semibold text-slate-900">Current Parking Tariffs</div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs text-slate-500">
                    <th className="pb-2 font-medium">Location</th>
                    <th className="pb-2 font-medium">Vehicle Type</th>
                    <th className="pb-2 font-medium">Grace</th>
                    <th className="pb-2 font-medium">Hourly</th>
                    <th className="pb-2 font-medium">Daily Max</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rates.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 text-xs font-mono text-slate-500">{r.location.code}</td>
                      <td className="py-2.5 font-medium text-slate-800">{r.vehicleCategory.name}</td>
                      <td className="py-2.5 text-slate-600">{r.graceMinutes}m</td>
                      <td className="py-2.5 text-slate-800">{formatCurrency(Number(r.hourlyRate))}</td>
                      <td className="py-2.5 text-slate-800">{formatCurrency(Number(r.dailyMaxRate))}</td>
                    </tr>
                  ))}
                  {rates.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-4 text-center text-slate-500">
                        Tariff plans not configured yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 bg-white py-4 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            ParkFlow TQM · BBAT104 Project (2026–27) · Quality Goal Q10: Improve Documentation · Student: Mukesh Chandra (2410302038)
          </span>
          <div className="flex items-center gap-4">
            <Link href="/login" className="text-blue-600 hover:underline font-medium">
              Role Sign In &amp; Permission Matrix
            </Link>
            <span className="text-slate-300">|</span>
            <span>Help &amp; About available after Sign In</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
