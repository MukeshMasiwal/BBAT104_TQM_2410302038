"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { RoleCode } from "@prisma/client";
import {
  LayoutDashboard,
  CarFront,
  ParkingSquare,
  QrCode,
  CalendarClock,
  ReceiptIndianRupee,
  Users,
  Wrench,
  BarChart3,
  MessageSquareWarning,
  ShieldCheck,
  Globe,
  MapPin,
  Award,
  HelpCircle,
  Info,
  LogOut,
  Menu,
  X,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { hasPermission, ModuleCode, ROLE_LABELS } from "@/lib/rbac";

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  module?: ModuleCode;
  rolesOnly?: RoleCode[];
}

const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/platform", label: "Global Control Centre", icon: Globe, rolesOnly: ["SUPER_ADMIN"] },
  { href: "/dashboard/area-admin", label: "Area Admin Console", icon: MapPin, rolesOnly: ["AREA_SUPER_ADMIN", "SUPER_ADMIN"] },
  { href: "/dashboard/entry-exit", label: "Entry & Exit (QR)", icon: QrCode, module: "M03_ENTRY_EXIT" },
  { href: "/dashboard/facility", label: "Facility & Slots", icon: ParkingSquare, module: "M02_FACILITY" },
  { href: "/dashboard/customers", label: "Customers & Vehicles", icon: CarFront, module: "M01_CUSTOMERS" },
  { href: "/dashboard/reservations", label: "Reservations & Permits", icon: CalendarClock, module: "M04_RESERVATIONS" },
  { href: "/dashboard/billing", label: "Billing & Cashier", icon: ReceiptIndianRupee, module: "M05_BILLING" },
  { href: "/dashboard/staff", label: "Staff & Shifts", icon: Users, module: "M06_STAFF" },
  { href: "/dashboard/maintenance", label: "Maintenance & Assets", icon: Wrench, module: "M07_MAINTENANCE" },
  { href: "/dashboard/reports", label: "Reports & Analytics", icon: BarChart3, module: "M08_REPORTS" },
  { href: "/dashboard/complaints", label: "Complaints & Support", icon: MessageSquareWarning, module: "M09_COMPLAINTS" },
  { href: "/dashboard/tqm", label: "TQM Quality & KPIs", icon: Award, module: "TQM_QUALITY" },
  { href: "/dashboard/admin", label: "Admin & Audit", icon: ShieldCheck, module: "M10_ADMIN" },
  { href: "/dashboard/help", label: "Help & FAQ", icon: HelpCircle },
  { href: "/dashboard/about", label: "About Project", icon: Info },
];

interface DashboardShellProps {
  user: {
    id: string;
    name: string;
    email: string;
    roles: RoleCode[];
  };
  title: string;
  children: React.ReactNode;
}

export function DashboardShell({ user, title, children }: DashboardShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => {
    if (item.rolesOnly && !item.rolesOnly.some((r) => user.roles.includes(r))) {
      return false;
    }
    return !item.module || hasPermission(user.roles, item.module, "view");
  });

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const primaryRoleLabel = user.roles[0] ? ROLE_LABELS[user.roles[0]] : "User";

  const SidebarContent = (
    <div className="flex h-full flex-col bg-slate-900 text-slate-100">
      <div className="flex h-14 items-center justify-between border-b border-slate-800 px-4">
        <Link href="/dashboard" className="flex items-center gap-2.5 font-semibold tracking-tight">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-blue-600 text-white text-sm font-bold">
            PF
          </div>
          <div>
            <div className="text-sm font-semibold leading-none text-white">ParkFlow TQM</div>
            <div className="text-[10px] text-slate-400 mt-0.5">Parking Operations</div>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden rounded p-1 text-slate-400 hover:text-white"
          aria-label="Close navigation"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active =
            item.href === "/dashboard"
              ? pathname === "/dashboard"
              : pathname.startsWith(item.href);

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                active
                  ? "bg-blue-600 text-white"
                  : "text-slate-300 hover:bg-slate-800 hover:text-white"
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="border-t border-slate-800 p-3">
        <div className="mb-2 rounded-md bg-slate-800/70 px-3 py-2">
          <div className="text-xs font-medium text-white truncate">{user.name}</div>
          <div className="text-[11px] text-slate-400 truncate">{primaryRoleLabel}</div>
        </div>
        <button
          onClick={handleLogout}
          disabled={loggingOut}
          data-testid="sidebar-logout-btn"
          className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-red-300 hover:bg-red-950/50 hover:text-red-200 transition-colors cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          <span>{loggingOut ? "Signing out..." : "Logout"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0 border-r border-slate-200">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileOpen(false)}
          />
          <div className="relative w-64 max-w-[80vw] h-full z-10">{SidebarContent}</div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-1.5 text-xs text-slate-500 truncate">
              <Link href="/dashboard" className="hover:text-slate-800">
                Dashboard
              </Link>
              {pathname !== "/dashboard" && (
                <>
                  <ChevronRight className="h-3.5 w-3.5 shrink-0" />
                  <span className="font-medium text-slate-800 truncate">{title}</span>
                </>
              )}
            </div>
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              {primaryRoleLabel}
            </span>
            <button
              onClick={handleLogout}
              disabled={loggingOut}
              data-testid="header-logout-btn"
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5 text-slate-500" />
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6">
          <div className="mb-5">
            <h1 className="text-xl font-semibold text-slate-900 tracking-tight">{title}</h1>
          </div>
          {children}
        </main>
      </div>
    </div>
  );
}
