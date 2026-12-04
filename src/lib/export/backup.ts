import { persistedSchema, integrityErrors } from "@/lib/validation/workspace";
import { useWorkspace } from "@/stores/workspace-store";
import { useSettings } from "@/stores/settings-store";
import type { AppSettings, Workspace } from "@/types/domain";

export const BACKUP_FORMAT = "gradeos-backup";

export function makeBackup(workspace: Workspace, settings: AppSettings): string {
  return JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: new Date().toISOString(), payload: { workspace, settings } }, null, 2);
}

export function isBackup(text: string): boolean {
  return /"format"\s*:\s*"gradeos-backup"/.test(text.slice(0, 500));
}

export function parseBackup(text: string): { ok: true; workspace: Workspace; settings: AppSettings } | { ok: false; error: string } {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: "Backup is not valid JSON." };
  }
  const payload = (data as { payload?: unknown })?.payload;
  const parsed = persistedSchema.safeParse(payload);
  if (!parsed.success) return { ok: false, error: `Backup failed validation: ${parsed.error.issues[0]?.path.join(".")} ${parsed.error.issues[0]?.message}` };
  const errs = integrityErrors(parsed.data.workspace);
  if (errs.length) return { ok: false, error: errs[0]! };
  return { ok: true, workspace: parsed.data.workspace as Workspace, settings: parsed.data.settings as AppSettings };
}

export function importBackup(text: string): { ok: true } | { ok: false; error: string } {
  const r = parseBackup(text);
  if (!r.ok) return r;
  useWorkspace.getState().setWorkspace({ ...r.workspace, updatedAt: new Date().toISOString() }, { resetHistory: true });
  useSettings.getState().replace(r.settings);
  return { ok: true };
}
