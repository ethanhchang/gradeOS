"use client";
import { Check, CloudOff, Loader2, AlertTriangle, HardDrive } from "lucide-react";
import { useWorkspace } from "@/stores/workspace-store";
import { Tip } from "@/components/ui/misc";
import { cn, relativeTime } from "@/lib/utils";
import { HOSTED } from "@/lib/hosted";

export function SaveIndicator({ compact = false }: { compact?: boolean }) {
  const status = useWorkspace((s) => s.saveStatus);
  const err = useWorkspace((s) => s.saveError);
  const at = useWorkspace((s) => s.lastSavedAt);
  const map = {
    idle: { icon: HardDrive, label: HOSTED ? "Saved on this device" : "Local", tip: HOSTED ? "Your grades are saved only in this browser on this device. Use Settings → Export to move them to another device." : "Changes are stored on this device.", cls: "text-subtle" },
    saving: { icon: Loader2, label: "Saving…", tip: "Writing changes to the local database.", cls: "text-muted-foreground [&_svg]:animate-spin" },
    saved: { icon: Check, label: "Saved", tip: at ? `Saved to the local database ${relativeTime(at)}.` : "All changes saved.", cls: "text-muted-foreground" },
    offline: { icon: CloudOff, label: "Offline", tip: "The local server is unreachable. Changes are kept in this browser and will be saved when it is back.", cls: "text-grade-c" },
    error: { icon: AlertTriangle, label: "Sync required", tip: err ?? "Saving failed.", cls: "text-grade-f" },
  } as const;
  const m = map[status];
  const Icon = m.icon;
  return (
    <Tip content={m.tip}>
      <span role="status" aria-live="polite" className={cn("inline-flex items-center gap-1.5 text-xs", m.cls)}>
        <Icon className="size-3.5" />
        {!compact && m.label}
      </span>
    </Tip>
  );
}
