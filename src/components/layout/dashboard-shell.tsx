"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Bell,
  Clock,
  FileHeart,
  FlaskConical,
  LayoutDashboard,
  Lock,
  LogOut,
  Menu,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  QrCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
  Vault,
  X,
  FolderKey,
  SlidersHorizontal,
  FileSearch,
  BadgeCheck,
  CreditCard,
  ClipboardCheck,
  HandHeart,
  CalendarCheck,
} from "lucide-react";
import { DigitalEstateLogo } from "@/components/brand/logo";
import { useTheme } from "@/components/providers/theme-provider";
import { Badge, Button } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

export interface ShellUser {
  id: string;
  email: string;
  full_name: string;
  platform_role: "user" | "admin";
  is_demo_account: boolean;
}

const NAV_GROUPS = [
  { label: "My estate", links: [
    { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
    { href: "/dashboard/vault", label: "Digital Vault", icon: Vault },
    { href: "/dashboard/legacy-messages", label: "Legacy Messages", icon: FileHeart },
  ] },
  { label: "People & access", links: [
    { href: "/dashboard/beneficiaries", label: "Beneficiaries", icon: Users },
    { href: "/dashboard/verifiers", label: "Trusted Verifiers", icon: UserCheck },
    { href: "/dashboard/trust-graph", label: "Trust Graph", icon: Network },
  ] },
  { label: "Safety", links: [
    { href: "/dashboard/checkins", label: "Safety Check-ins", icon: Clock },
    { href: "/dashboard/requests", label: "Emergency Requests", icon: ShieldAlert },
    { href: "/dashboard/emergency-card", label: "Emergency Card", icon: QrCode },
    { href: "/dashboard/incapacity", label: "Incapacity Delegates", icon: HandHeart },
  ] },
  { label: "Planning & review", links: [
    { href: "/dashboard/asset-discovery", label: "Asset Discovery", icon: FileSearch },
    { href: "/dashboard/nominees", label: "Nominee Checker", icon: BadgeCheck },
    { href: "/dashboard/subscriptions", label: "Subscriptions", icon: CreditCard },
    { href: "/dashboard/claim-checklists", label: "Claim Checklists", icon: ClipboardCheck },
    { href: "/dashboard/annual-review", label: "Annual Plan Review", icon: CalendarCheck },
  ] },
  { label: "Account", links: [
    { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
    { href: "/dashboard/activity", label: "Activity Logs", icon: Activity },
    { href: "/dashboard/settings", label: "Security Settings", icon: Settings },
  ] },
  { label: "Other estates", links: [
    { href: "/beneficiary", label: "Beneficiary Portal", icon: FolderKey },
    { href: "/verifier", label: "Verifier Console", icon: ShieldCheck },
    { href: "/delegated/tasks", label: "Delegated Tasks", icon: HandHeart },
    { href: "/invitations/accept", label: "Invitations", icon: Lock },
  ] },
];

export function DashboardShell({
  user,
  unreadCount = 0,
  demoEnabled = false,
  children,
}: {
  user: ShellUser;
  unreadCount?: number;
  demoEnabled?: boolean;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = () => { if (desktop.matches) setMobileOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileOpen]);

  const handleLogout = async () => {
    setSigningOut(true);
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  };

  const navContent = (
    <div className="flex flex-col h-full">
      <div className="h-16 px-4 pr-12 lg:pr-14 flex items-center justify-between border-b border-[var(--border)] shrink-0">
        <Link href="/dashboard" onClick={() => setMobileOpen(false)}>
          <DigitalEstateLogo size={28} />
        </Link>
        {user.is_demo_account && (
          <Badge tone="amber" className="text-[10px] px-2">
            DEMO
          </Badge>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-5 space-y-5">
        {NAV_GROUPS.map((group) => (
          <nav key={group.label} aria-label={group.label} className="space-y-1">
            <p className="px-3 mb-2 text-xs font-semibold text-[var(--text-secondary)]">
              {group.label}
            </p>
            {group.links.map((item) => {
              const Icon = item.icon;
              const active =
                item.href === "/dashboard"
                  ? pathname === "/dashboard"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  aria-current={active ? "page" : undefined}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center justify-between min-h-11 rounded-lg px-3 py-2 text-sm transition-colors",
                    active
                      ? "bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold border border-emerald-500/20"
                      : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-zinc-500/10"
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.href === "/dashboard/notifications" && unreadCount > 0 && (
                    <span className="rounded-full bg-emerald-500 text-zinc-950 px-1.5 py-0.5 text-[10px] font-semibold">
                      {unreadCount}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        ))}
        <div>
            {user.platform_role === "admin" && (
              <Link
                href="/admin"
                aria-current={pathname.startsWith("/admin") ? "page" : undefined}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors",
                  pathname.startsWith("/admin")
                    ? "bg-[var(--accent-soft)] text-[var(--text-primary)] font-semibold border border-emerald-500/20"
                    : "text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-zinc-500/10"
                )}
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                System Admin
              </Link>
            )}
        </div>

        {demoEnabled && (
          <div className="pt-2 border-t border-[var(--border)]">
            <Link
              href="/demo"
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm border transition-colors",
                pathname.startsWith("/demo")
                  ? "border-amber-500/40 bg-amber-500/15 text-amber-300 font-medium"
                  : "border-amber-500/25 bg-amber-500/5 text-amber-400 hover:bg-amber-500/10"
              )}
            >
              <FlaskConical className="w-4 h-4 shrink-0" />
              Demo Control Panel
            </Link>
          </div>
        )}
      </div>

      <div className="border-t border-[var(--border)] p-3 space-y-2.5 shrink-0">
        <div className="px-1">
          <p className="text-xs font-medium text-[var(--text-primary)] truncate">
            {user.full_name}
          </p>
          <p className="text-[11px] text-[var(--text-secondary)] truncate">{user.email}</p>
        </div>
        <div className="flex items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={toggleTheme}
            className="flex-1"
            aria-label="Switch color mode"
          >
            {theme === "dark" ? (
              <>
                <Sun className="w-3.5 h-3.5" /> Light
              </>
            ) : (
              <>
                <Moon className="w-3.5 h-3.5" /> Dark
              </>
            )}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleLogout}
            disabled={signingOut}
            aria-label="Log out"
          >
            <LogOut className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-[var(--bg)] text-[var(--text-primary)]">
      <aside className={cn(
        "hidden lg:block sticky top-0 h-dvh shrink-0 overflow-hidden border-r border-[var(--border)] bg-[var(--surface)] motion-safe:transition-[width] motion-safe:duration-250",
        collapsed ? "w-14" : "w-66"
      )}>
        <button
          type="button"
          aria-controls="dashboard-sidebar"
          aria-expanded={!collapsed}
          aria-label={collapsed ? "Open sidebar" : "Close sidebar"}
          title={collapsed ? "Open sidebar" : "Close sidebar"}
          onClick={() => setCollapsed((value) => !value)}
          className="absolute top-2.5 right-1.5 z-10 grid size-11 place-items-center rounded-lg bg-[var(--surface)] hover:bg-[var(--surface-muted)]"
        >
          {collapsed ? <PanelLeftOpen size={19} /> : <PanelLeftClose size={19} />}
        </button>
        <div id="dashboard-sidebar" aria-hidden={collapsed} inert={collapsed} className={cn(
          "h-full w-66 motion-safe:transition-opacity",
          collapsed ? "opacity-0" : "opacity-100 motion-safe:delay-100"
        )}>
          {navContent}
        </div>
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden sticky top-0 z-30 h-14 px-4 border-b border-[var(--border)] bg-[var(--surface)] flex items-center justify-between">
          <Link href="/dashboard">
            <DigitalEstateLogo size={26} />
          </Link>
          <div className="flex items-center gap-2">
            {demoEnabled && (
              <Link href="/demo" aria-label="Demo control panel">
                <Button variant="outline" size="sm">
                  <FlaskConical className="w-3.5 h-3.5" />
                </Button>
              </Link>
            )}
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="h-11 w-11 rounded-lg border border-[var(--border)] flex items-center justify-center"
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </header>

        {mobileOpen && (
          <dialog
            ref={(dialog) => { if (dialog && !dialog.open) dialog.showModal(); }}
            aria-label="Navigation"
            onCancel={() => setMobileOpen(false)}
            className="fixed inset-0 z-50 m-0 h-dvh max-h-none w-full max-w-none bg-transparent text-inherit lg:hidden"
          >
            <div
              className="fixed inset-0 bg-black/60"
              onClick={() => setMobileOpen(false)}
            />
            <div className="relative w-80 max-w-[85vw] bg-[var(--surface)] border-r border-[var(--border)] h-full z-10">
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute top-2 right-1 h-11 w-11 rounded-lg flex items-center justify-center text-[var(--text-secondary)]"
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
              {navContent}
            </div>
          </dialog>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
