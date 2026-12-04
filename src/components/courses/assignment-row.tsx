"use client";
import { memo } from "react";
import { Trash2, AlertCircle } from "lucide-react";
import type { Assignment, HypotheticalAssignment } from "@/types/domain";
import type { EffectiveAssignment } from "@/lib/calculations";
import { letterFor } from "@/lib/calculations/letter-grade";
import type { GradingScale } from "@/types/domain";
import { ScoreEditor } from "@/components/shared/score-editor";
import { GradeBadge } from "@/components/shared/grade";
import { Badge, Switch, Tip } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/stores/workspace-store";
import { cn, fmtDate } from "@/lib/utils";

const REASON: Record<string, string> = {
  excluded: "Not counted",
  exempt: "Exempt",
  "dropped-by-teacher": "Dropped",
  ungraded: "Not graded",
  "missing-not-counted": "Missing (not counted)",
  disabled: "Disabled",
  "category-excluded": "Category excluded",
  invalid: "Invalid score",
};

export const AssignmentRow = memo(function AssignmentRow({
  eff,
  actual,
  hyp,
  categoryName,
  scale,
  dropped,
  highlight,
}: {
  eff: EffectiveAssignment;
  actual?: Assignment;
  hyp?: HypotheticalAssignment;
  categoryName: string;
  scale: GradingScale;
  dropped: boolean;
  highlight?: boolean;
}) {
  const setOverride = useWorkspace((s) => s.setOverride);
  const clearOverride = useWorkspace((s) => s.clearOverride);
  const updateHyp = useWorkspace((s) => s.updateHypothetical);
  const removeHyp = useWorkspace((s) => s.removeHypothetical);
  const mult = actual?.multiplier || hyp?.multiplier || 1;
  const value = { earned: eff.earned == null ? null : eff.earned / mult, possible: eff.possible / mult };
  if (eff.missingAsZero) value.earned = null;
  const pct = eff.earned != null && eff.possible > 0 ? (eff.earned / eff.possible) * 100 : null;
  const letter = eff.counts && pct != null ? letterFor(pct, scale) : null;
  const isMissing = actual?.flags.missing && !eff.isOverridden;

  return (
    <div
      id={`asg-${eff.id}`}
      className={cn(
        "grid grid-cols-1 items-center gap-x-4 gap-y-2 border-b border-border/70 px-4 py-2.5 transition-colors last:border-b-0 md:grid-cols-[minmax(0,1.3fr)_auto] lg:grid-cols-[minmax(0,1.2fr)_minmax(0,2fr)_72px]",
        eff.isHypothetical && "bg-primary/[0.03]",
        highlight && "bg-primary/10",
        (!eff.counts || dropped) && "opacity-[0.72]",
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {hyp && (
          <Switch checked={hyp.enabled} onCheckedChange={(v) => updateHyp(hyp.id, { enabled: v })} aria-label={`${hyp.enabled ? "Disable" : "Enable"} ${hyp.name}`} />
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span className={cn("truncate text-sm", eff.counts && !dropped ? "font-medium" : "text-muted-foreground")} title={eff.name}>{eff.name}</span>
            {eff.isHypothetical ? <Badge tone="primary">What-if</Badge> : eff.isOverridden ? <Badge tone="primary">Override</Badge> : null}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-2xs text-muted-foreground">
            <span>{categoryName}</span>
            <span aria-hidden>·</span>
            <span>{fmtDate(eff.dueDate)}</span>
            {!eff.isHypothetical && !eff.isOverridden && <><span aria-hidden>·</span><span>Actual</span></>}
            {mult !== 1 && <Badge tone="outline">×{mult}</Badge>}
            {isMissing && <Badge tone="danger"><AlertCircle className="size-3" /> Missing{eff.missingAsZero ? " · counts as 0" : ""}</Badge>}
            {actual?.flags.late && <Badge tone="warning">Late</Badge>}
            {dropped && <Tip content="Dropped by the category's drop-lowest rule"><Badge>Dropped (lowest)</Badge></Tip>}
            {eff.reason && !isMissing && <Badge>{REASON[eff.reason] ?? eff.reason}</Badge>}
            {eff.possible === 0 && eff.earned != null && eff.earned > 0 && <Badge tone="success">Extra credit</Badge>}
          </div>
        </div>
      </div>
      <ScoreEditor
        label={eff.name}
        dense
        value={value}
        onChange={(v, group) => {
          if (hyp) {
            updateHyp(hyp.id, { earned: v.earned, possible: v.possible }, group);
            return;
          }
          if (!actual) return;
          if (v.earned === actual.earned && v.possible === actual.possible) clearOverride(actual.id);
          else setOverride(actual.id, { earned: v.earned, possible: v.possible === actual.possible ? undefined : v.possible }, group);
        }}
        onReset={actual ? () => clearOverride(actual.id) : undefined}
        canReset={eff.isOverridden}
      />
      <div className="flex items-center justify-end gap-1.5">
        <GradeBadge letter={letter} size="sm" />
        {hyp && (
          <Tip content="Delete hypothetical">
            <Button variant="ghost" size="icon-sm" onClick={() => removeHyp(hyp.id)} aria-label={`Delete ${hyp.name}`}>
              <Trash2 />
            </Button>
          </Tip>
        )}
      </div>
    </div>
  );
});
