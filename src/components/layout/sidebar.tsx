"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { PanelLeftClose, PanelLeftOpen, Settings, X } from "lucide-react";
import { Logo } from "@/components/shared/logo";
import { SaveIndicator } from "@/components/shared/save-indicator";
import { Tip } from "@/components/ui/misc";
import { useSettings } from "@/stores/settings-store";
import { useWorkspace } from "@/stores/workspace-store";
import { useUi } from "@/stores/ui-store";
import { cn, relativeTime } from "@/lib/utils";
import { IMPORT_NAV, NAV } from "./nav";
import { ThemeToggle } from "./theme-toggle";

function NavItems({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  const items = [...NAV.slice(0, 7), IMPORT_NAV];
  return (
    <nav aria-label="Main" className="flex flex-col gap-0.5">
      {items.map((item) => {
        const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
        const link = (
          <Link
            key={item.href}
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium transition-colors",
              active ? "bg-muted text-foreground" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              collapsed && "justify-center px-0",
            )}
          >
            {active && <motion.span layoutId="nav-active" className="absolute inset-y-1.5 left-0 w-0.5 rounded-full bg-primary" transition={{ type: "spring", stiffness: 500, damping: 40 }} />}
            <item.icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-subtle group-hover:text-muted-foreground")} />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </Link>
        );
        return collapsed ? (
          <Tip key={item.href} content={item.label} side="right">
            {link}
          </Tip>
        ) : (
          link
        );
      })}
    </nav>
  );
}

function Footer({ collapsed }: { collapsed: boolean }) {
  const ws = useWorkspace((s) => s.workspace);
  const name = useSettings((s) => s.settings.studentName) || ws.student.displayName || (ws.isDemo ? "Demo Student" : "Student");
  const pathname = usePathname();
  const initials = name.split(/\s+/).map((p) => p[0]).join("").slice(0, 2).toUpperCase();
  const syncLabel = ws.sync.lastSyncedAt ? `${ws.isDemo ? "Demo data" : "Synced"} ${relativeTime(ws.sync.lastSyncedAt)}` : "No data imported";
  if (collapsed) {
    return (
      <div className="flex flex-col items-center gap-1.5">
        <SaveIndicator compact />
        <ThemeToggle collapsed />
        <Tip content="Settings" side="right">
          <Link href="/settings" className={cn("grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-muted", pathname === "/settings" && "bg-muted text-foreground")} aria-label="Settings">
            <Settings className="size-4" />
          </Link>
        </Tip>
        <Tip content={`${name} · ${syncLabel}`} side="right">
          <span className="grid size-7 place-items-center rounded-full bg-primary/15 text-2xs font-semibold text-primary">{initials}</span>
        </Tip>
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <ThemeToggle />
      <div className="flex items-center gap-2.5 rounded-md border border-border bg-card/50 p-2">
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/15 text-2xs font-semibold text-primary">{initials}</span>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium">{name}</div>
          <div className="flex items-center gap-1.5 truncate text-2xs text-muted-foreground">
            <span className={cn("size-1.5 rounded-full", ws.sync.status === "ok" ? (ws.isDemo ? "bg-grade-c" : "bg-grade-a") : ws.sync.status === "never" ? "bg-subtle" : "bg-grade-f")} aria-hidden />
            {syncLabel}
          </div>
        </div>
        <Tip content="Settings">
          <Link href="/settings" className={cn("grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground", pathname === "/settings" && "bg-muted text-foreground")} aria-label="Settings">
            <Settings className="size-4" />
          </Link>
        </Tip>
      </div>
      <div className="flex items-center justify-between px-0.5">
        <SaveIndicator />
        <span className="text-2xs text-subtle">Local-first</span>
      </div>
    </div>
  );
}

export function Sidebar() {
  const collapsed = useSettings((s) => s.sidebarCollapsed);
  const setCollapsed = useSettings((s) => s.setSidebarCollapsed);
  return (
    <motion.aside
      animate={{ width: collapsed ? 56 : 232 }}
      transition={{ type: "spring", stiffness: 400, damping: 40 }}
      className="sticky top-0 hidden h-screen shrink-0 flex-col border-r border-border bg-sidebar md:flex"
    >
      <div className={cn("flex h-14 items-center", collapsed ? "justify-center" : "justify-between px-3")}>
        {collapsed ? (
          <Tip content="Expand sidebar" side="right" shortcut="["> 
            <button onClick={() => setCollapsed(false)} aria-label="Expand sidebar" className="rounded-md p-1 hover:bg-muted">
              <Logo withText={false} />
            </button>
          </Tip>
        ) : (
          <>
            <Link href="/dashboard" aria-label="GradeOS overview">
              <Logo />
            </Link>
            <Tip content="Collapse sidebar" shortcut="[">
              <button onClick={() => setCollapsed(true)} aria-label="Collapse sidebar" className="rounded-md p-1 text-subtle hover:bg-muted hover:text-foreground">
                <PanelLeftClose className="size-4" />
              </button>
            </Tip>
          </>
        )}
      </div>
      <div className={cn("flex-1 overflow-y-auto scrollbar-thin", collapsed ? "px-2" : "px-2.5")}>
        {!collapsed && <div className="mb-1.5 mt-2 px-2 text-2xs font-medium uppercase tracking-wider text-subtle">Workspace</div>}
        <NavItems collapsed={collapsed} />
      </div>
      <div className={cn("border-t border-border", collapsed ? "py-3" : "p-3")}>
        <Footer collapsed={collapsed} />
        {collapsed && (
          <button onClick={() => setCollapsed(false)} className="mx-auto mt-2 grid size-8 place-items-center rounded-md text-subtle hover:bg-muted" aria-label="Expand sidebar">
            <PanelLeftOpen className="size-4" />
          </button>
        )}
      </div>
    </motion.aside>
  );
}

export function MobileNav() {
  const open = useUi((s) => s.mobileNavOpen);
  const setOpen = useUi((s) => s.setMobileNavOpen);
  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 md:hidden" role="dialog" aria-modal="true" aria-label="Navigation">
          <motion.div className="absolute inset-0 bg-black/50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
          <motion.div
            className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-border bg-sidebar"
            initial={{ x: -288 }}
            animate={{ x: 0 }}
            exit={{ x: -288 }}
            transition={{ type: "spring", stiffness: 420, damping: 40 }}
          >
            <div className="flex h-14 items-center justify-between px-3">
              <Logo />
              <button onClick={() => setOpen(false)} className="rounded-md p-1.5 hover:bg-muted" aria-label="Close navigation">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto px-2.5">
              <NavItems collapsed={false} onNavigate={() => setOpen(false)} />
            </div>
            <div className="border-t border-border p-3">
              <Footer collapsed={false} />
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
