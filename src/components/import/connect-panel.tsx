"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CircleDashed, ExternalLink, Loader2, LogIn, Power, X, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, Badge } from "@/components/ui/misc";
import { api } from "@/lib/api";
import type { ImportReport } from "@/lib/import/types";
import { cn } from "@/lib/utils";

interface Status {
  phase: string;
  message: string;
  step: string | null;
  hasReport: boolean;
  activeHost: string | null;
}

const STEPS = [
  { phase: ["STARTING"], label: "Open secure window" },
  { phase: ["WAITING_FOR_LOGIN"], label: "Sign in via ClassLink + Microsoft" },
  { phase: ["AUTHENTICATED"], label: "Open Infinite Campus grades" },
  { phase: ["IMPORTING"], label: "Read grades" },
  { phase: ["COMPLETE"], label: "Review & confirm" },
];
const ORDER = ["IDLE", "STARTING", "WAITING_FOR_LOGIN", "AUTHENTICATED", "IMPORTING", "COMPLETE"];
const FAIL = ["LOGIN_FAILED", "SESSION_EXPIRED", "IMPORT_FAILED", "USER_CANCELLED"];

export function ConnectPanel({ onReport }: { onReport: (r: ImportReport) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [busy, setBusy] = useState(false);
  const poll = useRef<ReturnType<typeof setInterval> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const r = await api<{ status: Status }>("/api/sync/status");
      setStatus(r.status);
      if (r.status.hasReport) {
        const t = await api<{ report: ImportReport | null }>("/api/sync/take", { method: "POST" });
        if (t.report) onReport(t.report);
      }
    } catch {
      setStatus((s) => (s ? { ...s, message: "Lost contact with the local GradeOS server." } : s));
    }
  }, [onReport]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const active = status && !["IDLE", "COMPLETE", ...FAIL].includes(status.phase);
  useEffect(() => {
    if (active) {
      poll.current = setInterval(() => void refresh(), 1200);
      return () => {
        if (poll.current) clearInterval(poll.current);
      };
    }
  }, [active, refresh]);

  const call = async (action: string) => {
    setBusy(true);
    try {
      const r = await api<{ status: Status }>(`/api/sync/${action}`, { method: "POST" });
      setStatus(r.status);
      if (r.status.hasReport) await refresh();
    } catch (e) {
      setStatus((s) => ({ phase: "LOGIN_FAILED", step: null, hasReport: false, activeHost: null, ...(s ?? {}), message: (e as Error).message }));
    } finally {
      setBusy(false);
    }
  };

  const idx = status ? ORDER.indexOf(status.phase) : 0;
  const failed = status && FAIL.includes(status.phase);

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <Card className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">Connect Infinite Campus</h2>
            <p className="mt-1 max-w-lg text-sm text-muted-foreground">
              GradeOS opens a separate browser window on <strong>this computer</strong> at SRVUSD&apos;s ClassLink portal. You sign in yourself; GradeOS only reads your grades after you reach Infinite Campus and click <em>Import grades</em>.
            </p>
          </div>
          {status && <Badge tone={failed ? "danger" : status.phase === "COMPLETE" ? "success" : active ? "primary" : "default"}>{status.phase.replaceAll("_", " ")}</Badge>}
        </div>

        <ol className="mt-6 space-y-3" aria-label="Sync progress">
          {STEPS.map((s, i) => {
            const stepIdx = ORDER.indexOf(s.phase[0]!);
            const done = idx > stepIdx || status?.phase === "COMPLETE";
            const current = idx === stepIdx && !failed;
            return (
              <li key={s.label} className="flex items-center gap-3 text-sm">
                <span className={cn("grid size-6 place-items-center rounded-full border text-2xs", done ? "border-grade-a/40 bg-grade-a/10 text-grade-a" : current ? "border-primary/50 bg-primary/10 text-primary" : "border-border text-subtle")}>
                  {done ? <Check className="size-3.5" /> : current && busy ? <Loader2 className="size-3.5 animate-spin" /> : current ? <CircleDashed className="size-3.5" /> : i + 1}
                </span>
                <span className={cn(done || current ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
              </li>
            );
          })}
        </ol>

        {status && (
          <div role="status" className={cn("mt-5 flex items-start gap-2 rounded-md border px-3 py-2 text-sm", failed ? "border-grade-f/30 bg-grade-f/5 text-grade-f" : "border-border bg-muted/40 text-muted-foreground")}>
            {failed && <AlertTriangle className="mt-0.5 size-4 shrink-0" />}
            <span>
              {status.message}
              {status.activeHost && active && <span className="block text-xs text-subtle">Current site: {status.activeHost}</span>}
            </span>
          </div>
        )}

        <div className="mt-5 flex flex-wrap gap-2">
          {(!status || status.phase === "IDLE" || status.phase === "COMPLETE" || failed) && (
            <Button onClick={() => call("start")} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <LogIn />} {failed ? "Try again" : "Open sign-in window"}
            </Button>
          )}
          {(status?.phase === "AUTHENTICATED" || status?.phase === "IMPORT_FAILED") && (
            <Button onClick={() => call("import")} disabled={busy}>
              {busy ? <Loader2 className="animate-spin" /> : <Check />} Import grades
            </Button>
          )}
          {active && (
            <Button variant="outline" onClick={() => call("cancel")} disabled={busy}>
              <X /> Cancel
            </Button>
          )}
          <Button variant="ghost" onClick={() => call("disconnect")} disabled={busy}>
            <Power /> Disconnect session
          </Button>
        </div>
      </Card>

      <Card className="p-5 text-sm">
        <h3 className="font-semibold">How it works</h3>
        <ul className="mt-3 space-y-2 text-muted-foreground">
          <li>1. Opens <span className="font-mono text-xs">classlink.srvusd.net</span> in a new Chromium window.</li>
          <li>2. Choose <em>Sign in with Microsoft</em> and sign in with your student account. Complete MFA if asked.</li>
          <li>3. Open <em>Infinite Campus</em> from ClassLink, then go to <em>Grades</em>.</li>
          <li>4. Click <em>Import grades</em> here. The window closes automatically.</li>
        </ul>
        <h3 className="mt-5 font-semibold">Security</h3>
        <ul className="mt-2 space-y-1.5 text-xs text-muted-foreground">
          <li>• Passwords and MFA codes are typed only into Microsoft&apos;s page.</li>
          <li>• Cookies stay inside the temporary window and are discarded on close.</li>
          <li>• No remote browser or debugging port is exposed.</li>
          <li>• Requires running GradeOS locally with a display. If it can&apos;t open a window, use <strong>HTML import</strong>.</li>
        </ul>
        <a href="https://classlink.srvusd.net" target="_blank" rel="noreferrer noopener" className="mt-4 inline-flex items-center gap-1 text-xs text-primary hover:underline">
          Open ClassLink in your own browser <ExternalLink className="size-3" />
        </a>
      </Card>
    </div>
  );
}
