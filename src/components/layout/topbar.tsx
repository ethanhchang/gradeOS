"use client";
import Link from "next/link";
import { Check, ChevronDown, FlaskConical, Menu, Plus, Redo2, Search, Undo2, Layers, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge, Kbd, Tip } from "@/components/ui/misc";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown";
import { useWorkspace } from "@/stores/workspace-store";
import { useUi } from "@/stores/ui-store";
import { cn, modKey } from "@/lib/utils";
import { Logo } from "@/components/shared/logo";

export function ScenarioSwitcher({ className }: { className?: string }) {
  const scenarios = useWorkspace((s) => s.workspace.scenarios);
  const activeId = useWorkspace((s) => s.workspace.activeScenarioId);
  const setActive = useWorkspace((s) => s.setActiveScenario);
  const create = useWorkspace((s) => s.createScenario);
  const active = scenarios.find((s) => s.id === activeId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={cn("max-w-[220px] gap-2", active && "border-primary/40 bg-primary/5", className)} aria-label="Switch scenario">
          {active ? <FlaskConical className="text-primary" /> : <Layers />}
          <span className="truncate">{active ? active.name : "Actual grades"}</span>
          <ChevronDown className="opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-64">
        <DropdownMenuItem onSelect={() => setActive(null)}>
          <Layers /> <span className="flex-1">Actual grades</span> {!active && <Check className="!text-primary" />}
        </DropdownMenuItem>
        {scenarios.length > 0 && <DropdownMenuSeparator />}
        {scenarios.length > 0 && <DropdownMenuLabel>Scenarios</DropdownMenuLabel>}
        {scenarios.map((s) => (
          <DropdownMenuItem key={s.id} onSelect={() => setActive(s.id)}>
            <FlaskConical /> <span className="flex-1 truncate">{s.name}</span> {s.id === activeId && <Check className="!text-primary" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onSelect={() => {
            const id = create(`Scenario ${scenarios.length + 1}`, active ? "current" : "empty");
            const s = useWorkspace.getState().workspace.scenarios.find((x) => x.id === id);
            toast.success(`Created “${s?.name}”`);
          }}
        >
          <Plus /> New scenario{active ? " from current" : ""}
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/simulator">
            <FlaskConical /> Manage & compare…
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function Topbar() {
  const setPalette = useUi((s) => s.setPaletteOpen);
  const setMobile = useUi((s) => s.setMobileNavOpen);
  const undo = useWorkspace((s) => s.undo);
  const redo = useWorkspace((s) => s.redo);
  const canUndo = useWorkspace((s) => s.past.length > 0);
  const canRedo = useWorkspace((s) => s.future.length > 0);
  const isDemo = useWorkspace((s) => s.workspace.isDemo);
  const activeId = useWorkspace((s) => s.workspace.activeScenarioId);
  const setActive = useWorkspace((s) => s.setActiveScenario);
  const mod = modKey();
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border bg-background/80 px-3 backdrop-blur-md sm:px-5">
      <button className="rounded-md p-1.5 hover:bg-muted md:hidden" onClick={() => setMobile(true)} aria-label="Open navigation">
        <Menu className="size-5" />
      </button>
      <span className="md:hidden">
        <Logo withText={false} />
      </span>
      <button
        onClick={() => setPalette(true)}
        className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-border bg-card/60 px-2.5 text-sm text-subtle transition-colors hover:border-input hover:text-muted-foreground sm:max-w-xs"
        aria-label="Search (command palette)"
      >
        <Search className="size-4 shrink-0" />
        <span className="truncate">Search courses, assignments…</span>
        <Kbd className="ml-auto hidden sm:inline">{mod} K</Kbd>
      </button>
      <div className="ml-auto flex items-center gap-1.5">
        {isDemo && (
          <Tip content="You are viewing sample data. Import your grades to replace it.">
            <Link href="/import">
              <Badge tone="warning" className="h-6 px-2">
                Demo data
              </Badge>
            </Link>
          </Tip>
        )}
        <div className="hidden items-center sm:flex">
          <Tip content="Undo" shortcut={`${mod} Z`}>
            <Button variant="ghost" size="icon" onClick={undo} disabled={!canUndo} aria-label="Undo">
              <Undo2 />
            </Button>
          </Tip>
          <Tip content="Redo" shortcut={`${mod} ⇧ Z`}>
            <Button variant="ghost" size="icon" onClick={redo} disabled={!canRedo} aria-label="Redo">
              <Redo2 />
            </Button>
          </Tip>
        </div>
        {activeId && (
          <Tip content="Return to actual grades (your scenario is kept)">
            <Button variant="ghost" size="sm" onClick={() => setActive(null)} className="hidden lg:inline-flex">
              <X /> Actual grades
            </Button>
          </Tip>
        )}
        <ScenarioSwitcher />
      </div>
    </header>
  );
}
