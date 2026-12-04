"use client";
import { api } from "@/lib/api";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import { suppressSaves } from "@/components/shared/providers";
import { computeGradebook } from "@/hooks/use-gradebook";
import { makeBackup } from "@/lib/export/backup";
import { assignmentsCsv, coursesCsv } from "@/lib/export/csv";
import { academicReportPdf } from "@/lib/export/pdf";
import { download } from "@/lib/utils";
import { HOSTED } from "@/lib/hosted";

const stamp = () => new Date().toISOString().slice(0, 10);

function gradebook() {
  const ws = useWorkspace.getState().workspace;
  const settings = useSettings.getState().settings;
  return { ws, settings, ...computeGradebook(ws, settings) };
}

export function exportJson() {
  const { workspace } = useWorkspace.getState();
  download(`gradeos-backup-${stamp()}.json`, makeBackup(workspace, useSettings.getState().settings), "application/json");
}

export function exportAssignmentsCsv() {
  const gb = gradebook();
  const scn = gb.ws.scenarios.find((s) => s.id === gb.ws.activeScenarioId)?.name ?? null;
  download(`gradeos-assignments-${stamp()}.csv`, assignmentsCsv(gb.courses, scn), "text/csv");
}

export function exportCoursesCsv() {
  const gb = gradebook();
  download(`gradeos-classes-${stamp()}.csv`, coursesCsv(gb.courses, gb.settings.precision), "text/csv");
}

export async function exportPdf() {
  const blob = await academicReportPdf(gradebook());
  download(`gradeos-report-${stamp()}.pdf`, blob, "application/pdf");
}

/** Delete every course, assignment, snapshot and scenario, locally and in the local database. */
export async function clearAllData() {
  suppressSaves(true);
  try {
    if (!HOSTED) await api("/api/workspace", { method: "DELETE" });
    useWorkspace.getState().clearAll();
    useSettings.getState().reset();
    for (const k of Object.keys(localStorage)) if (k.startsWith("gradeos-")) localStorage.removeItem(k);
  } finally {
    // Re-enable after the store updates have flushed, without re-saving the cleared state.
    setTimeout(() => suppressSaves(false), 0);
  }
}

export async function disconnectSync() {
  await api("/api/sync/disconnect", { method: "POST" });
}
