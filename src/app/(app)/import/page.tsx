"use client";
import { useCallback, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Download, Laptop } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger, Card } from "@/components/ui/misc";
import { Dropzone } from "@/components/import/dropzone";
import { ImportPreview } from "@/components/import/import-preview";
import { ConnectPanel } from "@/components/import/connect-panel";
import { ManualCourseForm } from "@/components/import/manual-course-form";
import { api } from "@/lib/api";
import type { ImportReport } from "@/lib/import/types";
import type { DataOrigin } from "@/types/domain";
import { useWorkspace } from "@/stores/workspace-store";
import { importBackup, isBackup } from "@/lib/export/backup";
import { HOSTED } from "@/lib/hosted";
import { download } from "@/lib/utils";

/** Parse a file in the browser (hosted mode) — the file never leaves this device. */
async function parseLocally(kind: "html" | "csv" | "json", content: string): Promise<ImportReport> {
  if (kind === "html") return (await import("@/lib/import/html-parser")).parseHtml(content);
  if (kind === "csv") return (await import("@/lib/import/csv-parser")).parseCsvText(content);
  return (await import("@/lib/import/json-parser")).parseJsonText(content);
}

const MAX = 15 * 1024 * 1024;

export default function ImportPage() {
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState(params.get("method") ?? "html");
  const [report, setReport] = useState<{ r: ImportReport; origin: DataOrigin } | null>(null);
  const [busy, setBusy] = useState(false);
  const applyImport = useWorkspace((s) => s.applyImport);
  const hasExisting = useWorkspace((s) => s.workspace.courses.length > 0 && !s.workspace.isDemo);
  const studentId = useWorkspace((s) => s.workspace.student.id);

  const handleFile = async (file: File, kind: "html" | "csv" | "json") => {
    if (file.size > MAX) return toast.error("File is larger than 15 MB.");
    const ok = kind === "html" ? /\.html?$/i.test(file.name) : kind === "csv" ? /\.(csv|txt)$/i.test(file.name) : /\.json$/i.test(file.name);
    if (!ok) return toast.error(`Please choose a ${kind === "html" ? ".html or .htm" : `.${kind}`} file.`);
    setBusy(true);
    try {
      const content = await file.text();
      if (kind === "json" && isBackup(content)) {
        if (!confirm("This is a GradeOS backup. Restoring replaces all data on this device. Continue?")) return;
        const res = importBackup(content);
        if (!res.ok) return toast.error(res.error);
        toast.success("Backup restored");
        router.push("/dashboard");
        return;
      }
      const parsed = HOSTED
        ? await parseLocally(kind, content)
        : (await api<{ report: ImportReport }>("/api/import/parse", { method: "POST", body: JSON.stringify({ kind, content, filename: file.name, storeRaw: true, studentId }) })).report;
      setReport({ r: parsed, origin: kind === "html" ? "import-html" : kind === "csv" ? "import-csv" : "import-json" });
    } catch (e) {
      toast.error((e as Error).message || "Could not read the file.");
    } finally {
      setBusy(false);
    }
  };

  const onSyncReport = useCallback((r: ImportReport) => setReport({ r, origin: "sync" }), []);

  const confirm_ = (mode: "merge" | "replace") => {
    if (!report) return;
    const s = applyImport(report.r, report.origin, mode);
    toast.success(`Imported: ${s.coursesAdded} new and ${s.coursesUpdated} updated courses · ${s.assignmentsAdded} new, ${s.assignmentsUpdated} changed assignments${s.duplicatesMerged ? ` · ${s.duplicatesMerged} duplicates merged` : ""}.`);
    setReport(null);
    router.push("/dashboard");
  };

  return (
    <div>
      <PageHeader title="Import & Sync" description="Bring in your grades from Infinite Campus. Every import is previewed before anything is saved." />
      {report ? (
        <ImportPreview report={report.r} hasExisting={hasExisting} onCancel={() => setReport(null)} onConfirm={confirm_} />
      ) : (
        <Tabs value={tab} onValueChange={setTab}>
          <TabsList className="mb-4 flex-wrap">
            <TabsTrigger value="connect">Connect</TabsTrigger>
            <TabsTrigger value="html">HTML</TabsTrigger>
            <TabsTrigger value="csv">CSV</TabsTrigger>
            <TabsTrigger value="json">JSON</TabsTrigger>
            <TabsTrigger value="manual">Manual entry</TabsTrigger>
          </TabsList>
          <TabsContent value="connect">
            {HOSTED ? <HostedConnectNotice /> : <ConnectPanel onReport={onSyncReport} />}
          </TabsContent>
          <TabsContent value="html" className="space-y-4">
            <Dropzone accept=".html,.htm,text/html" busy={busy} onFile={(f) => handleFile(f, "html")} label="Drop a saved Infinite Campus page (.html / .htm)" hint="In Infinite Campus, open Grades → a course → expand all categories, then use your browser's File → Save Page As. Scripts in the file are never run." />
            <Steps />
          </TabsContent>
          <TabsContent value="csv" className="space-y-4">
            <Dropzone accept=".csv,text/csv" busy={busy} onFile={(f) => handleFile(f, "csv")} label="Drop a CSV file" hint="One row per assignment. Columns: course, category, category_weight, assignment, due_date, earned, possible, missing…" />
            <TemplateLinks />
          </TabsContent>
          <TabsContent value="json" className="space-y-4">
            <Dropzone accept=".json,application/json" busy={busy} onFile={(f) => handleFile(f, "json")} label="Drop a JSON file" hint="Accepts the GradeOS JSON template, a GradeOS backup, or Infinite Campus grade data saved as JSON (best effort)." />
            <TemplateLinks />
          </TabsContent>
          <TabsContent value="manual">
            <ManualCourseForm />
          </TabsContent>
        </Tabs>
      )}
    </div>
  );
}

function HostedConnectNotice() {
  return (
    <Card className="space-y-3 p-5 text-sm">
      <h3 className="flex items-center gap-2 font-medium"><Laptop className="size-4 text-primary" /> Connect works in the computer version</h3>
      <p className="text-muted-foreground">
        Connect opens a separate browser window where you sign in to SRVUSD yourself. That window has to run on your own computer, so this website can&apos;t offer it — your school login never goes through a website you don&apos;t control.
      </p>
      <p className="font-medium">To get your grades onto this device:</p>
      <ol className="list-decimal space-y-1 pl-5 text-muted-foreground">
        <li><strong className="font-medium text-foreground">From the computer version:</strong> import with Connect, then go to Settings → Export &amp; backup → Full backup (JSON). Open this site on your other device and restore that file on the JSON tab.</li>
        <li><strong className="font-medium text-foreground">From a saved page:</strong> on a computer, save your Infinite Campus Grades page and import it on the HTML tab.</li>
        <li><strong className="font-medium text-foreground">By hand:</strong> use Manual entry.</li>
      </ol>
    </Card>
  );
}

const TEMPLATE_FILES = { csv: ["text/csv", "gradeos-template.csv"], json: ["application/json", "gradeos-template.json"], html: ["text/plain", "gradeos-template.html"] } as const;

function TemplateLinks() {
  const get = async (k: keyof typeof TEMPLATE_FILES) => {
    const t = await import("@/lib/import/templates");
    const body = k === "csv" ? (await import("@/lib/import/csv-parser")).CSV_TEMPLATE + "\n" : k === "json" ? t.JSON_TEMPLATE : t.HTML_TEMPLATE;
    download(TEMPLATE_FILES[k][1], body, TEMPLATE_FILES[k][0]);
  };
  return (
    <Card className="flex flex-wrap items-center gap-3 p-4 text-sm">
      <span className="text-muted-foreground">Download a template:</span>
      {(Object.keys(TEMPLATE_FILES) as (keyof typeof TEMPLATE_FILES)[]).map((k) => (
        <button key={k} type="button" onClick={() => void get(k)} className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs hover:bg-muted">
          <Download className="size-3.5" /> {k.toUpperCase()}
        </button>
      ))}
    </Card>
  );
}

function Steps() {
  return (
    <Card className="p-4 text-sm">
      <h3 className="font-medium">Saving your grades page</h3>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted-foreground">
        <li>Sign in at classlink.srvusd.net and open Infinite Campus.</li>
        <li>Go to <em>Grades</em>, choose a course, and expand assignment details for each category.</li>
        <li>Press <kbd className="font-mono">Ctrl/⌘ S</kbd> and save as “Webpage, HTML only” or “Complete”.</li>
        <li>Drop the file above. Repeat for other courses — imports merge by course name.</li>
        {HOSTED && <li>The file is read in this browser and never uploaded.</li>}
      </ol>
      <TemplateLinks />
    </Card>
  );
}
