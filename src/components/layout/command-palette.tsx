"use client";
import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { BookOpen, FileText, FlaskConical, Folder, Moon, Plus, RotateCcw, Settings2, Sun, Download, Layers } from "lucide-react";
import { useTheme } from "next-themes";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { useUi } from "@/stores/ui-store";
import { useWorkspace } from "@/stores/workspace-store";
import { NAV } from "./nav";
import { GradeBadge } from "@/components/shared/grade";
import { useGradebook } from "@/hooks/use-gradebook";
import { fmtPct } from "@/lib/utils";

const SETTINGS_ITEMS = [
  { label: "Grade scale", anchor: "scale" },
  { label: "GPA calculation", anchor: "gpa" },
  { label: "Appearance & accent color", anchor: "appearance" },
  { label: "Decimal precision & sliders", anchor: "precision" },
  { label: "Dashboard layout", anchor: "dashboard" },
  { label: "Privacy & data", anchor: "privacy" },
  { label: "Export data", anchor: "export" },
];

export function CommandPalette() {
  const open = useUi((s) => s.paletteOpen);
  const setOpen = useUi((s) => s.setPaletteOpen);
  const openAdd = useUi((s) => s.openAdd);
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const gb = useGradebook();
  const setActive = useWorkspace((s) => s.setActiveScenario);
  const reset = useWorkspace((s) => s.resetWhatIf);

  const assignments = useMemo(() => {
    const names = new Map(gb.ws.courses.map((c) => [c.id, c.name]));
    const cats = new Map(gb.ws.categories.map((c) => [c.id, c.name]));
    const actual = gb.ws.assignments.map((a) => ({ id: a.id, courseId: a.courseId, name: a.name, course: names.get(a.courseId) ?? "", cat: cats.get(a.categoryId) ?? "", hyp: false }));
    const hyp = (gb.scenario?.hypotheticals ?? []).map((h) => ({ id: h.id, courseId: h.courseId, name: h.name, course: names.get(h.courseId) ?? "", cat: cats.get(h.categoryId) ?? "", hyp: true }));
    return [...hyp, ...actual].slice(0, 600);
  }, [gb.ws, gb.scenario]);

  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px]" />
        <DialogPrimitive.Content className="fixed left-1/2 top-[12vh] z-50 w-[calc(100vw-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-xl border border-border bg-popover shadow-2xl outline-none">
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">Search courses, assignments, categories, scenarios and settings</DialogPrimitive.Description>
          <Command label="Command palette" className="[&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:pt-3 [&_[cmdk-group-heading]]:text-2xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-subtle">
            <Command.Input autoFocus placeholder="Type a command or search…" className="h-12 w-full border-b border-border bg-transparent px-4 text-sm outline-none placeholder:text-subtle" />
            <Command.List className="max-h-[60vh] overflow-y-auto p-1.5 scrollbar-thin">
              <Command.Empty className="py-10 text-center text-sm text-muted-foreground">No results.</Command.Empty>
              <Command.Group heading="Navigation">
                {NAV.map((n) => (
                  <Item key={n.href} onSelect={() => go(n.href)} value={`nav ${n.label}`}>
                    <n.icon /> {n.label}
                  </Item>
                ))}
                <Item onSelect={() => go("/import")} value="nav import sync connect infinite campus html csv json">
                  <Download /> Import & Sync
                </Item>
              </Command.Group>
              <Command.Group heading="Actions">
                <Item onSelect={() => { setOpen(false); openAdd(gb.courses[0]?.course.id ?? null); }} value="action add hypothetical assignment">
                  <Plus /> Add hypothetical assignment
                </Item>
                <Item onSelect={() => { reset(); setOpen(false); }} value="action reset what-if changes">
                  <RotateCcw /> Reset what-if changes
                </Item>
                <Item onSelect={() => { setActive(null); setOpen(false); }} value="action return to actual grades">
                  <Layers /> Return to actual grades
                </Item>
                <Item onSelect={() => { setTheme(resolvedTheme === "dark" ? "light" : "dark"); setOpen(false); }} value="action toggle theme dark light">
                  {resolvedTheme === "dark" ? <Sun /> : <Moon />} Toggle theme
                </Item>
              </Command.Group>
              {gb.courses.length > 0 && (
                <Command.Group heading="Courses">
                  {gb.courses.map((c) => (
                    <Item key={c.course.id} onSelect={() => go(`/courses/${c.course.id}`)} value={`course ${c.course.name} ${c.course.teacher ?? ""}`}>
                      <BookOpen /> <span className="flex-1 truncate">{c.course.name}</span>
                      <span className="text-xs text-muted-foreground tabular">{fmtPct(c.result.percent, gb.settings.precision)}</span>
                      <GradeBadge letter={c.result.letter} size="sm" />
                    </Item>
                  ))}
                </Command.Group>
              )}
              {gb.ws.categories.length > 0 && (
                <Command.Group heading="Categories">
                  {gb.ws.categories.slice(0, 80).map((k) => (
                    <Item key={k.id} onSelect={() => go(`/courses/${k.courseId}#cat-${k.id}`)} value={`category ${k.name} ${gb.byId.get(k.courseId)?.course.name ?? ""}`}>
                      <Folder /> <span className="flex-1 truncate">{k.name}</span>
                      <span className="text-xs text-muted-foreground">{gb.byId.get(k.courseId)?.course.name}</span>
                    </Item>
                  ))}
                </Command.Group>
              )}
              {assignments.length > 0 && (
                <Command.Group heading="Assignments">
                  {assignments.map((a) => (
                    <Item key={a.id} onSelect={() => go(`/courses/${a.courseId}?a=${a.id}`)} value={`assignment ${a.name} ${a.course} ${a.cat} ${a.id}`}>
                      {a.hyp ? <FlaskConical /> : <FileText />} <span className="flex-1 truncate">{a.name}</span>
                      <span className="truncate text-xs text-muted-foreground">{a.course}</span>
                    </Item>
                  ))}
                </Command.Group>
              )}
              {gb.ws.scenarios.length > 0 && (
                <Command.Group heading="Scenarios">
                  {gb.ws.scenarios.map((s) => (
                    <Item key={s.id} onSelect={() => { setActive(s.id); setOpen(false); }} value={`scenario ${s.name}`}>
                      <FlaskConical /> Switch to “{s.name}”
                    </Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Settings">
                {SETTINGS_ITEMS.map((s) => (
                  <Item key={s.anchor} onSelect={() => go(`/settings#${s.anchor}`)} value={`settings ${s.label}`}>
                    <Settings2 /> {s.label}
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
          </Command>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Item({ children, onSelect, value }: { children: React.ReactNode; onSelect: () => void; value: string }) {
  return (
    <Command.Item
      onSelect={onSelect}
      value={value}
      className="flex cursor-default items-center gap-2.5 rounded-md px-2.5 py-2 text-sm aria-selected:bg-muted [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted-foreground"
    >
      {children}
    </Command.Item>
  );
}
