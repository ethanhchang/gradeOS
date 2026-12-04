/**
 * Infinite Campus portal payloads → GradeOS JSON input.
 *
 * Used by Connect (server-side Playwright), the in-browser bookmark import,
 * and files saved by the bookmark's download fallback. Pure functions only.
 */

export const IC_BUNDLE_TYPE = "gradeos-ic-v1";
export const IC_ORIGIN_RE = /^https:\/\/([a-z0-9-]+\.)+infinitecampus\.org$/i;
export const MAX_SECTIONS = 40;

export interface IcBundle {
  type: typeof IC_BUNDLE_TYPE;
  list: unknown;
  details: Record<string, unknown>;
  exportedAt?: string;
}

export function isIcBundle(x: unknown): x is IcBundle {
  if (!x || typeof x !== "object" || Array.isArray(x)) return false;
  const o = x as Record<string, unknown>;
  return o.type === IC_BUNDLE_TYPE && o.list != null && !!o.details && typeof o.details === "object" && !Array.isArray(o.details);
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
export function combineIcPayloads(list: unknown, details: Map<string, unknown> | Record<string, unknown>): unknown {
  const meta = sectionMetadata(list);
  const entries = details instanceof Map ? [...details] : Object.entries(details);
  return entries.slice(0, MAX_SECTIONS).map(([id, body]) => ({ ...(meta.get(id) ?? { sectionID: id, courseName: `Section ${id}` }), sectionDetail: body }));
}
