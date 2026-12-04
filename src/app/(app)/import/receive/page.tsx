"use client";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { ImportPreview } from "@/components/import/import-preview";
import { Card } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/stores/workspace-store";
import { IC_ORIGIN_RE, isIcBundle } from "@/lib/import/ic-payload";
import { READY_MESSAGE } from "@/lib/import/bookmarklet";
import { parseJsonValue } from "@/lib/import/json-parser";
import type { ImportReport } from "@/lib/import/types";

const MAX_CHARS = 15 * 1024 * 1024;
const WAIT_MS = 90_000;

type State = { kind: "waiting" } | { kind: "error"; message: string } | { kind: "ready"; report: ImportReport };

export default function ReceivePage() {
  const router = useRouter();
  const applyImport = useWorkspace((s) => s.applyImport);
  const hasExisting = useWorkspace((s) => s.workspace.courses.length > 0 && !s.workspace.isDemo);
  const [state, setState] = useState<State>({ kind: "waiting" });
  const done = useRef(false);

  useEffect(() => {
    const opener = window.opener as Window | null;
    if (!opener) {
      setState({ kind: "error", message: "This page receives grades from the GradeOS Import bookmark. Open Infinite Campus and click the bookmark there." });
      return;
    }
    const onMessage = (e: MessageEvent) => {
      if (done.current) return;
      // Only accept data from the Infinite Campus tab that opened this window.
      if (e.source !== opener || !IC_ORIGIN_RE.test(e.origin)) return;
      done.current = true;
      try {
        if (JSON.stringify(e.data).length > MAX_CHARS) throw new Error("The grade data is too large (over 15 MB).");
        if (!isIcBundle(e.data)) throw new Error("The data from Infinite Campus was not in the expected format.");
        const report = parseJsonValue(e.data);
        if (!report.stats.assignments) throw new Error("No assignments were found in the data from Infinite Campus.");
        setState({ kind: "ready", report });
      } catch (err) {
        setState({ kind: "error", message: (err as Error).message });
      }
    };
    window.addEventListener("message", onMessage);
    // Keep announcing readiness while the bookmark is still fetching. The message carries no data.
    const ping = () => { if (!done.current) opener.postMessage({ type: READY_MESSAGE }, "*"); };
    ping();
    const timer = setInterval(ping, 500);
    const giveUp = setTimeout(() => {
      if (!done.current) setState({ kind: "error", message: "No grades arrived from Infinite Campus. If a file named gradeos-infinite-campus.json was downloaded, import it on the JSON tab." });
    }, WAIT_MS);
    return () => { window.removeEventListener("message", onMessage); clearInterval(timer); clearTimeout(giveUp); };
  }, []);

  return (
    <div>
      <PageHeader title="Import from Infinite Campus" description="Grades sent from your signed-in Infinite Campus tab. Review them before saving." />
      {state.kind === "waiting" && (
        <Card className="flex items-center gap-3 p-5 text-sm text-muted-foreground" role="status">
          <Loader2 className="size-4 animate-spin text-primary" /> Reading your grades from Infinite Campus…
        </Card>
      )}
      {state.kind === "error" && (
        <Card className="space-y-3 p-5 text-sm" role="alert">
          <p className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0 text-grade-c" /> {state.message}</p>
          <Button size="sm" variant="outline" asChild><Link href="/import?method=connect">Back to Import</Link></Button>
        </Card>
      )}
      {state.kind === "ready" && (
        <ImportPreview
          report={state.report}
          hasExisting={hasExisting}
          onCancel={() => router.push("/import")}
          onConfirm={(mode) => {
            const s = applyImport(state.report, "sync", mode);
            toast.success(`Imported: ${s.coursesAdded} new and ${s.coursesUpdated} updated classes · ${s.assignmentsAdded} new, ${s.assignmentsUpdated} changed assignments.`);
            router.push("/dashboard");
          }}
        />
      )}
    </div>
  );
}
