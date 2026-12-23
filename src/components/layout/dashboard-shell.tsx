"use client";

import { AccessibilityMenu } from "@/components/ui/accessibility-controls";
import { useAccessibility } from "@/components/providers/accessibility-provider";
import type { MessageKey } from "@/i18n/messages";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity, HandHeart, Bell, CheckCircle2, ChevronDown, Clock, Ellipsis, FileHeart, FlaskConical, LayoutDashboard,
  Lock, LogOut, Network, PanelLeftClose, PanelLeftOpen, Search, Settings,
  ShieldAlert, ShieldCheck, SlidersHorizontal, UserCheck, Users, Vault,
} from "lucide-react";
import { DigitalEstateLogo, DigitalEstateName } from "@/components/brand/logo";
import { OfflineNotice } from "@/components/layout/offline-notice";
import { EstateSelection, type EstateContext, type EstateScope } from "@/components/layout/estate-context";
import { PortalNotices, type PortalNotice } from "@/components/layout/portal-notices";
import { SignOutLoader } from "./session-vault";
import { ThemeControl } from "@/components/layout/theme-control";
import { useTheme } from "@/components/providers/theme-provider";
import { useToast } from "@/components/providers/toast-provider";
import { Badge } from "@/components/ui/badge";
import { Breadcrumbs } from "@/components/ui/breadcrumbs";
import { Button, buttonVariants } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { IconButton } from "@/components/ui/icon-button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { THEMES } from "@/lib/theme";
import { cn } from "@/lib/utils";

const CommandPalette = dynamic(() => import("./command-palette"), { ssr: false });

export interface ShellUser {
  full_name: string;
  platform_role: "user" | "admin";
  is_demo_account: boolean;
}

const navigationLabels: Record<string, MessageKey> = {
  "/dashboard": "overview",
  "/dashboard/vault": "digitalVault",
  "/dashboard/legacy-messages": "legacyMessages",
  "/dashboard/beneficiaries": "beneficiaries",
  "/dashboard/verifiers": "trustedVerifiers",
  "/dashboard/trust-graph": "trustGraph",
  "/delegated/tasks": "delegatedTasks",
  "/dashboard/checkins": "safetyCheckins",
  "/dashboard/requests": "emergencyRequests",
  "/dashboard/notifications": "notifications",
  "/dashboard/activity": "activityLogs",
  "/dashboard/settings": "securitySettings",
  "/beneficiary": "beneficiaryPortal",
  "/verifier": "verifierConsole",
};

const ownerGroups = [
  { label: "Overview", links: [{ href: "/dashboard", label: "Overview", icon: LayoutDashboard }] },
  { label: "Vault", links: [
    { href: "/dashboard/vault", label: "Digital Vault", icon: Vault },
    { href: "/dashboard/legacy-messages", label: "Legacy Messages", icon: FileHeart },
  ] },
  { label: "People", links: [
    { href: "/dashboard/beneficiaries", label: "Beneficiaries", icon: Users },
    { href: "/dashboard/verifiers", label: "Trusted Verifiers", icon: UserCheck },
    { href: "/dashboard/trust-graph", label: "Trust Graph", icon: Network },
  ] },
  { label: "Planning", links: [
    { href: "/delegated/tasks", label: "Delegated tasks", icon: HandHeart },
  ] },
  { label: "Safety", links: [
    { href: "/dashboard/checkins", label: "Safety Check-ins", icon: Clock },
    { href: "/dashboard/requests", label: "Access Requests", icon: ShieldAlert },
  ] },
  { label: "Account", links: [
    { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
    { href: "/dashboard/activity", label: "Activity", icon: Activity },
    { href: "/dashboard/settings", label: "Security Settings", icon: Settings },
  ] },
];

const roleLinks = {
  beneficiary: { href: "/beneficiary", label: "Beneficiary Portal", icon: Vault },
  verifier: { href: "/verifier", label: "Verifier Console", icon: ShieldCheck },
};

const invitations = { href: "/invitations/accept", label: "Invitations", icon: Lock };
const adminLink = { href: "/admin", label: "System Admin", icon: SlidersHorizontal };
const demoLink = { href: "/demo", label: "Demo Control Panel", icon: FlaskConical };

const mobileLinks = [
  { href: "/dashboard", label: "Home", icon: LayoutDashboard },
  { href: "/dashboard/vault", label: "Vault", icon: Vault },
  { href: "/dashboard/beneficiaries", label: "People", icon: Users },
  { href: "/dashboard/checkins", label: "Safety", icon: Clock },
];
const mobileRouteGroups = {
  Vault: ["/dashboard/vault", "/dashboard/legacy-messages"],
  People: ["/dashboard/beneficiaries", "/dashboard/verifiers", "/dashboard/trust-graph"],
  Safety: ["/dashboard/checkins", "/dashboard/requests"],
};

function isCurrent(pathname: string, href: string) {
  return pathname === href || (href !== "/dashboard" && pathname.startsWith(href + "/"));
}

export function DashboardShell({
  user, estateContexts, notices, unreadCount, demoEnabled, children,
}: {
  user: ShellUser;
  estateContexts: readonly EstateContext[];
  notices: readonly PortalNotice[];
  unreadCount: number;
  demoEnabled: boolean;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const { language, t } = useAccessibility();
  const pathname = usePathname();
  const router = useRouter();
  const { toast } = useToast();
  const { setTheme } = useTheme();
  const [collapsed, setCollapsed] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [selectedContext, setSelectedContext] = useState<EstateContext | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const paletteTrigger = useRef<HTMLButtonElement>(null);
  const paletteFocus = useRef<HTMLElement>(null);

  const scope: EstateScope = pathname === "/beneficiary" ? "beneficiary" : pathname === "/verifier" ? "verifier" : "owner";
  const roleContexts = estateContexts.filter((item) => item.scope === scope);
  const selection = selectedContext?.scope === scope && roleContexts.some((item) => item.estateId === selectedContext.estateId) ? selectedContext : null;
  const activeContext = selection ?? (roleContexts.length === 1 ? roleContexts[0] : null);
  const roleLabel = scope === "owner" ? "My estate" : scope === "beneficiary" ? "Beneficiary" : "Verifier";
  const contextLabel = scope === "owner" ? roleLabel
    : activeContext ? scope === "beneficiary" ? `Beneficiary of ${activeContext.ownerName}` : `Verifier for ${activeContext.ownerName}`
    : `${roleLabel} workspace`;

  const groups = scope === "owner" ? [...ownerGroups] : [
    { label: roleLabel, links: [roleLinks[scope], invitations] },
    { label: "Account", links: ownerGroups[5].links },
  ];
  if (scope === "owner") groups.push({ label: "Invitations", links: [invitations] });
  if (user.platform_role === "admin") groups.push({ label: "Admin", links: [adminLink] });
  if (demoEnabled) groups.push({ label: "Simulation", links: [demoLink] });
  const links = groups.flatMap((group) => group.links);
  const currentLink = links.find((link) => isCurrent(pathname, link.href));
  const leaf = pathname === "/dashboard/vault/new" ? "Add asset" : pathname.startsWith("/dashboard/vault/") ? "Asset details" : null;
  const crumbs = scope !== "owner" || pathname === "/dashboard"
    ? [{ label: contextLabel }]
    : [{ label: "My estate", href: "/dashboard" }, { label: currentLink?.label ?? "Workspace", href: leaf ? currentLink?.href : undefined },
      ...(leaf ? [{ label: leaf }] : [])];

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (event.defaultPrevented || event.repeat || !(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      paletteFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : paletteTrigger.current;
      setPaletteOpen(true);
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, []);

  useEffect(() => {
    if (!mobileOpen) return;
    const desktop = window.matchMedia("(min-width: 64rem)");
    const closeOnDesktop = (event: MediaQueryListEvent) => { if (event.matches) setMobileOpen(false); };
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  }, [mobileOpen]);

  async function signOut() {
    if (signingOut) return;
    setSigningOut(true);
    try {
      const response = await fetch("/api/auth/logout", { method: "POST" });
      if (!response.ok) throw new Error();
      router.replace("/");
      router.refresh();
    } catch {
      toast({ kind: "error", title: "Could not sign out", description: "Try again." });
      setSigningOut(false);
    }
  }

  function selectContext(next: EstateScope, context?: EstateContext) {
    setSelectedContext(context ?? null);
    setMobileOpen(false);
    router.push(next === "owner" ? "/dashboard" : roleLinks[next].href);
  }

  const commands = [
    ...links.map((link) => ({ label: link.label, run: () => router.push(link.href) })),
    ...(scope === "owner" ? [
      { label: "Add asset", keywords: "create file", run: () => router.push("/dashboard/vault/new") },
      { label: "Invite beneficiary", run: () => router.push("/dashboard/beneficiaries#invite-beneficiary") },
      { label: "Check in now", run: () => router.push("/dashboard#check-in") },
    ] : []),
    ...THEMES.map((theme) => ({ label: `Use ${theme} theme`, run: () => setTheme(theme) })),
    { label: "Sign out", run: signOut },
  ];

  function contextMenu(compact = false) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" variant="secondary" className={cn("de-estate-switch w-full justify-between", compact && "mx-auto flex size-11 justify-center p-0")} aria-label={`Switch estate context. ${contextLabel}`}>
            <FolderIcon scope={scope} />
            {!compact && <span className="min-w-0 flex-1 truncate text-left">{contextLabel}</span>}
            {!compact && <ChevronDown aria-hidden className="size-3.5 shrink-0" />}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-56">
          <DropdownMenuLabel>Estate context</DropdownMenuLabel>
          <DropdownMenuItem onSelect={() => selectContext("owner")}>My estate</DropdownMenuItem>
          <DropdownMenuSeparator />
          {(["beneficiary", "verifier"] as const).map((role) => {
            const available = estateContexts.filter((item) => item.scope === role);
            return available.length ? available.map((item) => (
              <DropdownMenuItem key={`${role}-${item.estateId}`} onSelect={() => selectContext(role, item)}>
                {role === "beneficiary" ? "Beneficiary of" : "Verifier for"} {item.ownerName}
              </DropdownMenuItem>
            )) : <DropdownMenuItem key={role} onSelect={() => selectContext(role)}>{roleLinks[role].label}</DropdownMenuItem>;
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  function groupLinks(compact = false, mobile = false) {
    return groups.map((group, index) => (
      <nav key={group.label} aria-label={scope === "owner" && index === 0 ? compact ? "Estate shortcuts" : "My estate" : group.label} className="space-y-0.5">
        <p aria-hidden className="de-group-title px-3 pb-1 text-[.6875rem] font-semibold uppercase tracking-[.12em] text-ink-muted">{group.label}</p>
        {group.links.map(({ href, label: original, icon: Icon }) => {
          const key = navigationLabels[href];
          const label = key && language !== "en" ? t(key) : original;
          const current = isCurrent(pathname, href);
          const link = (
            <Link
              key={href} href={href} prefetch={href === "/dashboard" || href === "/dashboard/vault" ? undefined : false}
              aria-current={current ? "page" : undefined} aria-label={compact ? label : undefined}
              onClick={mobile ? () => setMobileOpen(false) : undefined}
              className={cn(
                "de-nav-item relative flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium text-ink-muted hover:bg-surface-muted hover:text-ink",
                compact && "mx-auto w-full justify-start pl-[14px] pr-0 data-[state$=open]:bg-accent-soft data-[state$=open]:text-accent", current && "bg-accent-soft font-semibold text-accent"
              )}
            >
              {current && <motion.span
                aria-hidden
                layoutId={reduceMotion ? undefined : mobile ? "drawer-marker" : "sidebar-marker"}
                className="pointer-events-none absolute start-0 h-5 w-[3px] rounded-full bg-accent"
                transition={{ type: "spring", stiffness: 460, damping: 38 }}
              />}
              <Icon aria-hidden className="size-[18px] shrink-0" />{!compact && <span className="de-link-label">{label}</span>}
            </Link>
          );
          if (!compact) return link;
          return (
            <Tooltip key={href}>
              <TooltipTrigger asChild>{link}</TooltipTrigger>
              <TooltipContent side="right" sideOffset={16} hideWhenDetached
                className="de-glass de-sidebar-label rounded-xl border px-3.5 py-2 text-sm font-semibold text-ink">
                {label}
              </TooltipContent>
            </Tooltip>
          );
        })}
      </nav>
    ));
  }

  const compactMobileLinks = scope === "owner" ? mobileLinks : [
    { href: roleLinks[scope].href, label: "Home", icon: roleLinks[scope].icon },
    { href: invitations.href, label: "Invites", icon: Lock },
    { href: "/dashboard/notifications", label: "Updates", icon: Bell },
    { href: "/dashboard/settings", label: "Security", icon: Settings },
  ];

  return (
    <EstateSelection.Provider value={selection}>
      {signingOut && <SignOutLoader />}
      <a href="#main" className="sr-only z-[90] focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:rounded-lg focus:bg-surface focus:p-3">
        Skip to content
      </a>
      <div className="flex min-h-dvh bg-bg text-ink">
        <aside aria-label="Workspace sidebar" data-collapsed={collapsed} className={cn("de-rail sticky top-0 hidden h-dvh shrink-0 flex-col self-start border-r border-line bg-surface lg:flex", collapsed ? "w-[4.5rem]" : "w-60")}>
          <div className="flex min-h-16 items-center justify-end border-b border-line px-3">
            <Link className="de-rail-brand" href="/dashboard" inert={collapsed}><DigitalEstateLogo size={27} /></Link>
            <IconButton className="de-rail-toggle shrink-0" type="button" aria-expanded={!collapsed} aria-controls="dashboard-sidebar" aria-label={collapsed ? "Open sidebar" : "Close sidebar"} onClick={() => setCollapsed((value) => !value)}>
              {collapsed ? <PanelLeftOpen aria-hidden size={19} /> : <PanelLeftClose aria-hidden size={19} />}
            </IconButton>
          </div>
          <div className={cn("border-b border-line p-3", collapsed && "px-2")}>{contextMenu(collapsed)}</div>
          <div id="dashboard-sidebar" className="de-sidebar-nav flex-1 space-y-3 overflow-x-hidden overflow-y-auto p-3">
            <TooltipProvider delayDuration={70} skipDelayDuration={350}>
              {groupLinks(collapsed)}
            </TooltipProvider>
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="de-glass de-island de-workspace-bar sticky z-30">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 px-2 py-1.5 sm:px-4">
              <Link href="/dashboard" aria-label="DigitalEstate home" className={cn("de-island-name inline-flex", !collapsed && "lg:hidden")}>
                <DigitalEstateLogo size={24} showWordmark={false} />
                <DigitalEstateName />
              </Link>
              <div className="hidden min-w-0 flex-1 items-center gap-3 lg:flex">
                <Breadcrumbs items={crumbs} className="text-xs uppercase tracking-[.12em]" />
                {user.is_demo_account && <Badge tone="amber">Demo</Badge>}
              </div>
              <div className="ml-auto flex items-center gap-0 sm:gap-1">
                {scope === "owner" && pathname !== "/dashboard" && <Link href="/dashboard#check-in" className={cn(buttonVariants({ variant: "outline", size: "sm" }), "de-fast-check whitespace-nowrap")} aria-label="Check in now"><CheckCircle2 aria-hidden size={18} className="sm:hidden" /><span className="hidden sm:inline">Check in now</span></Link>}
                <Button type="button" ref={paletteTrigger} variant="ghost" aria-label="Ctrl + K Open command palette" aria-keyshortcuts="Control+K Meta+K" className="h-11 px-2 sm:min-h-11"
                  onClick={() => { paletteFocus.current = paletteTrigger.current; setPaletteOpen(true); }}>
                  <Search aria-hidden className="size-4" />
                  <kbd aria-hidden="true" className="hidden font-sans text-xs tracking-wide text-ink-muted lg:inline">Ctrl + K</kbd>
                </Button>
                <PortalNotices notices={notices} unread={unreadCount} />
                <AccessibilityMenu className="hidden md:grid" />
                <div className="hidden md:block"><ThemeControl /></div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild><IconButton type="button" aria-label="Account menu"><Users aria-hidden className="size-4" /></IconButton></DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuLabel>{user.full_name}</DropdownMenuLabel>
                    <DropdownMenuItem asChild><Link href="/dashboard/settings">Profile and security</Link></DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled={signingOut} onSelect={() => { void signOut(); }}><LogOut aria-hidden className="size-4" />Sign out</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>
          </header>

          <main id="main" tabIndex={-1} className="w-full flex-1 px-(--gutter) pb-24 pt-5 lg:pb-8" key={selection?.estateId ?? "workspace"}>
            <OfflineNotice />
            {children}
          </main>

          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <nav aria-label="Mobile shortcuts" className="de-glass fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 gap-0.5 border-t px-1 pb-[env(safe-area-inset-bottom)] lg:hidden">
              {compactMobileLinks.map(({ href, label, icon: Icon }) => {
                const sections = scope === "owner" ? mobileRouteGroups[label as keyof typeof mobileRouteGroups] : undefined;
                const current = sections ? sections.some((section) => isCurrent(pathname, section)) : isCurrent(pathname, href);
                return (
                  <Link key={href} href={href} aria-current={current ? "page" : undefined} className={cn("relative flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-[12px] text-ink-muted", current && "bg-accent-soft font-semibold text-accent")}>
                    {current && <motion.span
                      aria-hidden
                      layoutId={reduceMotion ? undefined : "shortcut-marker"}
                      className="pointer-events-none absolute top-0 h-[3px] w-6 rounded-full bg-accent"
                      transition={{ type: "spring", stiffness: 460, damping: 38 }}
                    />}
                    <Icon aria-hidden className="size-4" />{label}
                  </Link>
                );
              })}
              <SheetTrigger asChild>
                <button type="button" className="flex min-h-14 flex-col items-center justify-center gap-1 rounded-md text-[12px] text-ink-muted" aria-label="Toggle navigation menu">
                  <Ellipsis aria-hidden className="size-4" />Menu
                </button>
              </SheetTrigger>
            </nav>
            <SheetContent side="bottom" heading="Navigation" className="de-mobile-drawer max-h-[85dvh] pb-[max(1.25rem,env(safe-area-inset-bottom))] lg:hidden">
              {user.is_demo_account && <Badge tone="amber">Demo</Badge>}
              {contextMenu()}
              <div className="flex gap-2 md:hidden">
                <AccessibilityMenu />
                <ThemeControl />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">{groupLinks(false, true)}</div>
            </SheetContent>
          </Sheet>
        </div>
      </div>

      {paletteOpen && <CommandPalette commands={commands} onClose={() => setPaletteOpen(false)} focusTarget={paletteFocus} />}
    </EstateSelection.Provider>
  );
}

function FolderIcon({ scope }: { scope: EstateScope }) {
  const Icon = scope === "owner" ? Vault : scope === "beneficiary" ? Users : ShieldCheck;
  return <Icon aria-hidden className="size-4 shrink-0" />;
}
