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
  const details: unknown[] = [];
  for (const id of [...ids].slice(0, 30)) {
    const d = await pageFetchJson(page, IC_GRADE_ENDPOINTS.detail(id));
    if (d.ok && d.body) details.push(d.body);
  }
  const combined = details.length ? { courses: list.body, details } : list.body;
  const report = parseJsonValue(details.length ? mergeCourseNames(list.body, details) : combined);
  return report.stats.assignments > 0 ? report : null;
}

/** Detail payloads may omit the course name; attach it from the list payload. */
function mergeCourseNames(list: unknown, details: unknown[]): unknown {
  const names = new Map<string, Record<string, unknown>>();
  const walk = (n: unknown, d = 0) => {
    if (d > 12 || !n || typeof n !== "object") return;
    if (Array.isArray(n)) return n.forEach((x) => walk(x, d + 1));
    const o = n as Record<string, unknown>;
    if (o.sectionID != null && o.courseName != null) names.set(String(o.sectionID), o);
    Object.values(o).forEach((v) => walk(v, d + 1));
  };
  walk(list);
  return details.map((d) => {
    if (!d || typeof d !== "object" || Array.isArray(d)) return d;
    const o = d as Record<string, unknown>;
    const sid = o.sectionID ?? (Array.isArray(o.details) ? (o.details[0] as Record<string, unknown> | undefined)?.sectionID : undefined);
    const meta = sid != null ? names.get(String(sid)) : undefined;
    return meta && o.courseName == null ? { courseName: meta.courseName, sectionID: meta.sectionID, teacherDisplay: meta.teacherDisplay, ...o } : o;
  });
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
