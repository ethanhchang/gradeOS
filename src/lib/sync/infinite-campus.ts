/**
 * Reading grades from an authenticated Infinite Campus page.
 *
 * Strategy A (preferred): call the same JSON endpoints the Campus Student
 * portal uses, from inside the user's own authenticated tab (same-origin,
 * so cookies stay inside the browser and are never read by GradeOS).
 * Endpoint paths are best-effort and unverified against SRVUSD; any failure
 * falls through to Strategy B.
 *
 * Strategy B: read the rendered HTML of the page the user has open (e.g. the
 * Grades page with categories expanded) and run the adaptive HTML parser.
 */
import type { Page } from "playwright";
import { parseHtml } from "@/lib/import/html-parser";
import { parseJsonValue } from "@/lib/import/json-parser";
import type { ImportReport } from "@/lib/import/types";

export const IC_GRADE_ENDPOINTS = {
  list: "/campus/resources/portal/grades",
  detail: (sectionID: string | number) => `/campus/resources/portal/grades/detail/${encodeURIComponent(String(sectionID))}`,
};

interface FetchResult {
  ok: boolean;
  status: number;
  body: unknown;
}

async function pageFetchJson(page: Page, path: string): Promise<FetchResult> {
  return page.evaluate(async (p) => {
    try {
      const r = await fetch(p, { credentials: "same-origin", headers: { Accept: "application/json" } });
      const ct = r.headers.get("content-type") ?? "";
      const body = ct.includes("json") ? await r.json() : null;
      return { ok: r.ok, status: r.status, body };
    } catch {
      return { ok: false, status: 0, body: null };
    }
  }, path);
}

function collectSectionIds(node: unknown, out: Set<string>, depth = 0) {
  if (depth > 12 || node == null || typeof node !== "object") return;
  if (Array.isArray(node)) {
    for (const n of node) collectSectionIds(n, out, depth + 1);
    return;
  }
  const o = node as Record<string, unknown>;
  if ((o.sectionID != null && (o.courseName != null || o.courseID != null))) out.add(String(o.sectionID));
  for (const v of Object.values(o)) collectSectionIds(v, out, depth + 1);
}

export async function importViaApi(page: Page): Promise<ImportReport | null> {
  const list = await pageFetchJson(page, IC_GRADE_ENDPOINTS.list);
  if (!list.ok || !list.body) return null;
  const ids = new Set<string>();
  collectSectionIds(list.body, ids);
  const details = new Map<string, unknown>();
  for (const id of [...ids].slice(0, 30)) {
    const d = await pageFetchJson(page, IC_GRADE_ENDPOINTS.detail(id));
    if (d.ok && d.body) details.set(id, d.body);
  }
  const report = parseJsonValue(details.size ? combineIcPayloads(list.body, details) : list.body);
  return report.stats.assignments > 0 ? report : null;
}

const SECTION_FIELDS = ["courseName", "sectionName", "courseID", "teacherDisplay", "teacherName", "periodName", "roomName", "termName"];

/** Course metadata (name, teacher, period…) for every section in the list payload, keyed by sectionID. */
export function sectionMetadata(list: unknown): Map<string, Record<string, unknown>> {
  const meta = new Map<string, Record<string, unknown>>();
  const walk = (n: unknown, d = 0) => {
    if (d > 12 || !n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, d + 1));
    const o = n as Record<string, unknown>;
    if (o.sectionID != null && (o.courseName != null || o.sectionName != null)) {
      const id = String(o.sectionID);
      const entry = meta.get(id) ?? { sectionID: o.sectionID };
      for (const k of SECTION_FIELDS) if (entry[k] == null && o[k] != null && typeof o[k] !== "object") entry[k] = o[k];
      meta.set(id, entry);
    }
    Object.values(o).forEach((v) => walk(v, d + 1));
  };
  walk(list);
  return meta;
}

/**
 * Pair each per-section detail payload with the section it was requested for.
 * Detail payloads usually omit the course name, so without this every
 * category would land in one unnamed course.
 */
export function combineIcPayloads(list: unknown, details: Map<string, unknown>): unknown {
  const meta = sectionMetadata(list);
  return [...details].map(([id, body]) => ({ ...(meta.get(id) ?? { sectionID: id, courseName: `Section ${id}` }), sectionDetail: body }));
}

export async function importViaPageHtml(page: Page): Promise<ImportReport> {
  // Collect the main document plus same-origin iframes (IC renders inside frames).
  const parts: string[] = [await page.content()];
  for (const f of page.frames()) {
    if (f === page.mainFrame()) continue;
    try {
      parts.push(await f.content());
    } catch {
      /* cross-origin frame — skipped */
    }
  }
  return parseHtml(parts.join("\n"));
}
