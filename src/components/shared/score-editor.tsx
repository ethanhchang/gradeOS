"use client";
import { useEffect, useId, useRef, useState } from "react";
import { RotateCcw } from "lucide-react";
import { Slider, Tip } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useSettings } from "@/stores/settings-store";

export interface ScoreValue {
  earned: number | null;
  possible: number;
}

const trim = (n: number, d = 4) => String(Number(n.toFixed(d)));

/**
 * Earned / possible / percent inputs and a slider that always stay in sync.
 * Changing any one control immediately updates the others.
 */
export function ScoreEditor({
  value,
  onChange,
  onReset,
  canReset,
  label,
  disabled,
  dense,
}: {
  value: ScoreValue;
  onChange: (v: ScoreValue, group?: string) => void;
  onReset?: () => void;
  canReset?: boolean;
  label: string;
  disabled?: boolean;
  dense?: boolean;
}) {
  const { sliderMax, sliderStep } = useSettings((s) => s.settings);
  const id = useId();
  const pct = value.earned != null && value.possible > 0 ? (value.earned / value.possible) * 100 : null;
  const [earnedText, setEarnedText] = useState(value.earned == null ? "" : trim(value.earned));
  const [possibleText, setPossibleText] = useState(trim(value.possible));
  const [pctText, setPctText] = useState(pct == null ? "" : trim(pct, 2));
  const focused = useRef<"earned" | "possible" | "pct" | null>(null);

  useEffect(() => {
    if (focused.current !== "earned") setEarnedText(value.earned == null ? "" : trim(value.earned));
    if (focused.current !== "possible") setPossibleText(trim(value.possible));
    if (focused.current !== "pct") setPctText(pct == null ? "" : trim(pct, 2));
  }, [value.earned, value.possible, pct]);

  const num = (s: string) => (s.trim() === "" ? null : Number(s));
  const valid = (n: number | null) => n == null || (Number.isFinite(n) && n >= 0);

  const earnedN = num(earnedText);
  const possibleN = num(possibleText);
  const pctN = num(pctText);

  const commitEarned = (s: string) => {
    setEarnedText(s);
    const n = num(s);
    if (!valid(n)) return;
    onChange({ earned: n, possible: value.possible }, "earned");
  };
  const commitPossible = (s: string) => {
    setPossibleText(s);
    const n = num(s);
    if (n == null || !valid(n)) return;
    onChange({ earned: value.earned, possible: n }, "possible");
  };
  const commitPct = (s: string) => {
    setPctText(s);
    const n = num(s);
    if (!valid(n) || value.possible <= 0) return;
    onChange({ earned: n == null ? null : Number(((n / 100) * value.possible).toFixed(4)), possible: value.possible }, "pct");
  };
  const sliderValue = Math.min(sliderMax, Math.max(0, pct ?? 0));

  const inputCls = "h-7 rounded-md border border-input bg-transparent px-1.5 text-right text-sm tabular focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-0 disabled:opacity-50 aria-[invalid=true]:border-grade-f";

  return (
    <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1.5", dense && "gap-x-2")} role="group" aria-label={`Score for ${label}`}>
      <div className="flex items-center gap-1">
        <label htmlFor={`${id}-e`} className="sr-only">Earned points for {label}</label>
        <input
          id={`${id}-e`}
          inputMode="decimal"
          className={cn(inputCls, "w-14")}
          value={earnedText}
          placeholder="—"
          disabled={disabled}
          aria-invalid={!valid(earnedN)}
          onFocus={() => (focused.current = "earned")}
          onBlur={() => {
            focused.current = null;
            setEarnedText(value.earned == null ? "" : trim(value.earned));
          }}
          onChange={(e) => commitEarned(e.target.value)}
        />
        <span className="text-subtle">/</span>
        <label htmlFor={`${id}-p`} className="sr-only">Possible points for {label}</label>
        <input
          id={`${id}-p`}
          inputMode="decimal"
          className={cn(inputCls, "w-14")}
          value={possibleText}
          disabled={disabled}
          aria-invalid={possibleN == null || !valid(possibleN)}
          onFocus={() => (focused.current = "possible")}
          onBlur={() => {
            focused.current = null;
            setPossibleText(trim(value.possible));
          }}
          onChange={(e) => commitPossible(e.target.value)}
        />
      </div>
      <div className="flex items-center gap-0.5">
        <label htmlFor={`${id}-pct`} className="sr-only">Percentage for {label}</label>
        <input
          id={`${id}-pct`}
          inputMode="decimal"
          className={cn(inputCls, "w-16")}
          value={pctText}
          placeholder="—"
          disabled={disabled || value.possible <= 0}
          aria-invalid={!valid(pctN)}
          onFocus={() => (focused.current = "pct")}
          onBlur={() => {
            focused.current = null;
            setPctText(pct == null ? "" : trim(pct, 2));
          }}
          onChange={(e) => commitPct(e.target.value)}
        />
        <span className="text-xs text-subtle">%</span>
      </div>
      <Slider
        className={cn("min-w-[120px] flex-1", dense ? "max-w-[200px]" : "max-w-[260px]")}
        min={0}
        max={sliderMax}
        step={sliderStep}
        value={[sliderValue]}
        disabled={disabled || value.possible <= 0}
        aria-label={`${label} score percent`}
        markers={[{ value: 100, label: "100%" }]}
        onValueChange={([v]) => {
          if (v == null) return;
          focused.current = null;
          onChange({ earned: Number(((v / 100) * value.possible).toFixed(4)), possible: value.possible }, "slider");
        }}
      />
      {onReset && (
        <Tip content="Reset to actual score">
          <Button variant="ghost" size="icon-sm" onClick={onReset} disabled={!canReset} aria-label={`Reset ${label} to actual score`} className={cn(!canReset && "invisible")}>
            <RotateCcw />
          </Button>
        </Tip>
      )}
    </div>
  );
}
