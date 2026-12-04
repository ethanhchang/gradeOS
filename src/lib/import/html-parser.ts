/**
 * Adaptive HTML import for saved Infinite Campus pages.
 *
 * The HTML is parsed into an inert DOM tree (node-html-parser) — nothing is
 * executed and script contents are only ever read as text for JSON.parse.
 * Several strategies run and the one recovering the most assignments wins:
 *   1. GradeOS HTML template (data-gradeos-* attributes)
 *   2. Embedded JSON (e.g. a saved page that includes grade API payloads)
 *   3. Tables with recognisable header columns
 *   4. Line-oriented text patterns ("Unit Test  09/12  45/50")
 */
import { parse, type HTMLElement, type Node } from "node-html-parser";
import { cleanText, parseDate, parseNumber } from "@/lib/utilities/sanitize";
import { parseJsonValue } from "./json-parser";
import { finalizeReport, parseReportedGrade, parseScore, parseWeight, PERIOD_RE } from "./score";
import { EMPTY_FLAGS, type ImportIssue, type ImportReport, type ParsedAssignment, type ParsedCategory, type ParsedCourse } from "./types";

export const MAX_HTML_BYTES = 15 * 1024 * 1024;

interface StrategyResult {
  strategy: string;
  courses: ParsedCourse[];
  issues: ImportIssue[];
}

const count = (cs: ParsedCourse[]) => cs.reduce((s, c) => s + c.categories.reduce((t, k) => t + k.assignments.length, 0), 0);

export function parseHtml(html: string, opts: { year?: number } = {}): ImportReport {
  if (html.length > MAX_HTML_BYTES) {
    return finalizeReport("html", "rejected", [], [{ level: "error", message: "File is larger than 15 MB." }]);
  }
  if (!/<[a-z!][\s\S]*>/i.test(html)) {
    return finalizeReport("html", "rejected", [], [{ level: "error", message: "This file does not look like HTML." }]);
  }
  const root = parse(html, { blockTextElements: { script: true, style: false, noscript: false, pre: true }, comment: false });
  const year = opts.year ?? guessYear(root.textContent) ?? new Date().getFullYear();

  const results: StrategyResult[] = [];
  const tpl = templateStrategy(root, year);
  if (tpl) results.push(tpl);
  const json = embeddedJsonStrategy(root);
  if (json) results.push(json);
  results.push(tableStrategy(root, year));
  results.push(textStrategy(root, year));

  const best = results.reduce((a, b) => (count(b.courses) > count(a.courses) ? b : a));
  const issues = [...best.issues];
  if (!count(best.courses)) {
    issues.push({
      level: "error",
      message: "No assignments were recognised. Open the course's grade details in Infinite Campus (expand all categories), then save the page with File → Save Page As → “Webpage, Complete” or “HTML only”. You can also use the CSV template.",
    });
  } else {
    issues.unshift({ level: "info", message: `Parsed using the “${best.strategy}” strategy.` });
  }
  return finalizeReport("html", best.strategy, best.courses, issues);
}

function guessYear(text: string): number | undefined {
  const m = text.match(/\b(20\d{2})\s*[-–]\s*(?:20)?(\d{2})\b/);
  if (m) return Number(m[1]);
  const y = text.match(/\b(20[2-4]\d)\b/);
  return y ? Number(y[1]) : undefined;
}

// ── 1. Template ──────────────────────────────────────────────────────────────
function templateStrategy(root: HTMLElement, year: number): StrategyResult | null {
  const courseEls = root.querySelectorAll("[data-gradeos-course]");
  if (!courseEls.length) return null;
  const courses: ParsedCourse[] = courseEls.map((el) => ({
    name: cleanText(el.getAttribute("data-gradeos-course"), 200) || "Untitled course",
    teacher: cleanText(el.getAttribute("data-teacher"), 120) || undefined,
    period: cleanText(el.getAttribute("data-period"), 30) || undefined,
    gradingPeriod: cleanText(el.getAttribute("data-grading-period"), 60) || undefined,
    model: (["weighted", "points"] as const).find((m) => m === el.getAttribute("data-model")),
    categories: el.querySelectorAll("[data-gradeos-category]").map((k) => ({
      name: cleanText(k.getAttribute("data-gradeos-category"), 120) || "Uncategorized",
      weight: parseNumber(k.getAttribute("data-weight") ?? null),
      dropLowest: parseNumber(k.getAttribute("data-drop-lowest") ?? null) ?? undefined,
      assignments: k.querySelectorAll("[data-gradeos-assignment]").map((a) => {
        const s = parseScore(a.getAttribute("data-score") ?? "");
        return {
          name: cleanText(a.getAttribute("data-gradeos-assignment"), 300) || "Untitled",
          dueDate: parseDate(a.getAttribute("data-due"), year),
          earned: a.getAttribute("data-earned") != null ? parseNumber(a.getAttribute("data-earned")!) : s.earned,
          possible: a.getAttribute("data-possible") != null ? parseNumber(a.getAttribute("data-possible")!) : s.possible,
          flags: { ...s.flags, missing: a.getAttribute("data-missing") === "true" || s.flags.missing, exempt: a.getAttribute("data-exempt") === "true" || s.flags.exempt },
          scoreText: a.getAttribute("data-score") ?? undefined,
        } satisfies ParsedAssignment;
      }),
    })),
  }));
  return { strategy: "gradeos-template", courses, issues: [] };
}

// ── 2. Embedded JSON ─────────────────────────────────────────────────────────
function embeddedJsonStrategy(root: HTMLElement): StrategyResult | null {
  const blobs: unknown[] = [];
  for (const s of root.querySelectorAll("script, pre, code")) {
    const txt = s.rawText.trim();
    if (!txt || !/assignment|scorePoints|totalPoints|courseName/i.test(txt)) continue;
    for (const candidate of extractJsonCandidates(txt)) {
      try {
        blobs.push(JSON.parse(candidate));
      } catch {
        /* not JSON — ignore, never evaluate */
      }
    }
  }
  if (!blobs.length) return null;
  const rep = parseJsonValue(blobs.length === 1 ? blobs[0] : blobs);
  return { strategy: "embedded-json", courses: rep.courses, issues: rep.issues.filter((i) => i.level !== "error") };
}

function extractJsonCandidates(txt: string): string[] {
  const out: string[] = [];
  if (/^[[{]/.test(txt)) out.push(txt);
  // Assignments like `window.__DATA__ = {...};`
  const re = /=\s*([[{])/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(txt)) && out.length < 20) {
    const start = m.index + m[0].length - 1;
    const end = matchBracket(txt, start);
    if (end > start) out.push(txt.slice(start, end + 1));
  }
  return out;
}

function matchBracket(s: string, start: number): number {
  const open = s[start];
  const close = open === "{" ? "}" : "]";
  let depth = 0;
  let inStr = false;
  for (let i = start; i < s.length && i - start < 5_000_000; i++) {
    const ch = s[i];
    if (inStr) {
      if (ch === "\\") i++;
      else if (ch === '"') inStr = false;
      continue;
    }
    if (ch === '"') inStr = true;
    else if (ch === open) depth++;
    else if (ch === close && --depth === 0) return i;
  }
  return -1;
}

// ── 3. Tables ────────────────────────────────────────────────────────────────
type ColKey = "name" | "category" | "due" | "score" | "earned" | "possible" | "percent" | "flags" | "weight" | "comments";
const COLS: [ColKey, RegExp][] = [
  ["weight", /weight/i],
  ["earned", /earned|pts\.?\s*earned|points\s*earned|score\s*points/i],
  ["possible", /possible|total\s*(?:points|pts)|out\s*of|max(?:imum)?|pts\.?\s*poss|^total$/i],
  ["percent", /^%$|percent|^pct/i],
  ["due", /due|date/i],
  ["category", /categor|^type$|group/i],
  ["flags", /flag|status|missing|late/i],
  ["comments", /comment|note/i],
  ["score", /score|grade|mark|result|points|pts/i],
  ["name", /assignment|name|title|task|activity|item/i],
];

const BLOCK = new Set(["p", "div", "li", "tr", "h1", "h2", "h3", "h4", "h5", "h6", "section", "article", "header", "footer", "table", "ul", "ol", "br", "caption", "dt", "dd", "td", "th", "legend", "summary", "details", "main", "nav", "aside", "label"]);

interface Marker {
  idx: number;
  kind: "course" | "category";
  text: string;
  weight: number | null;
}

function cellsOf(tr: HTMLElement): HTMLElement[] {
  return tr.childNodes.filter((n): n is HTMLElement => n.nodeType === 1 && /^(td|th)$/i.test((n as HTMLElement).tagName ?? ""));
}

function txt(n: Node): string {
  return cleanText((n as HTMLElement).structuredText ?? n.textContent, 500);
}

function classify(el: HTMLElement): Marker["kind"] | null {
  const tag = el.tagName?.toLowerCase();
  const cls = `${el.getAttribute("class") ?? ""} ${el.getAttribute("id") ?? ""}`;
  if (/categor/i.test(cls)) return "category";
  if (/course|section-?name|class-?name/i.test(cls) && !/categor/i.test(cls)) return "course";
  if (!tag) return null;
  if (tag === "h1" || tag === "h2") return "course";
  if (/^h[3-6]$|^caption$|^legend$/.test(tag)) return "category";
  return null;
}

function tableStrategy(root: HTMLElement, year: number): StrategyResult {
  const issues: ImportIssue[] = [];
  const markers: Marker[] = [];
  const tables: { idx: number; el: HTMLElement }[] = [];
  let idx = 0;
  const visit = (n: Node) => {
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName?.toLowerCase();
    if (tag === "script" || tag === "style" || tag === "noscript" || tag === "template") return;
    idx++;
    if (tag === "table") {
      tables.push({ idx, el });
      // Do not descend: nested headings in tables are handled as group rows.
      return;
    }
    const kind = classify(el);
    if (kind) {
      const t = txt(el);
      if (t && t.length < 160) {
        const w = parseWeight(t);
        markers.push({ idx, kind: w.weight != null ? "category" : kind, text: t, weight: w.weight });
        if (/^h[1-6]$/.test(tag ?? "") || kind === "course") return;
      }
    }
    for (const c of el.childNodes) visit(c);
  };
  visit(root);

  const courses = new Map<string, ParsedCourse>();
  const courseFor = (name: string) => {
    let c = courses.get(name);
    if (!c) {
      c = describeCourse(name);
      courses.set(name, c);
    }
    return c;
  };
  const weightsByCourse = new Map<string, Map<string, number>>();

  for (const { idx: tIdx, el } of tables) {
    const rows = el.querySelectorAll("tr").filter((r) => r.closest("table") === el);
    if (rows.length < 2) continue;
    const before = markers.filter((m) => m.idx < tIdx);
    const courseMarker = [...before].reverse().find((m) => m.kind === "course");
    const catMarker = [...before].reverse().find((m) => m.kind === "category" && (!courseMarker || m.idx > courseMarker.idx));
    const caption = el.querySelector("caption");
    const courseName = courseMarker ? courseNameOf(courseMarker.text) : "Imported course";

    // Find header row
    let headerIdx = -1;
    let map: Partial<Record<ColKey, number>> = {};
    for (let i = 0; i < Math.min(rows.length, 5); i++) {
      const m = mapHeader(cellsOf(rows[i]!).map((c) => txt(c)));
      if (m.name != null && (m.score != null || m.earned != null || m.possible != null || m.percent != null)) {
        headerIdx = i;
        map = m;
        break;
      }
      if (m.category != null && m.weight != null) {
        headerIdx = i;
        map = m;
        break;
      }
    }
    if (headerIdx === -1) continue;

    // Category weight summary table
    if (map.weight != null && map.category != null && map.score == null && map.earned == null) {
      const wm = weightsByCourse.get(courseName) ?? new Map<string, number>();
      for (const r of rows.slice(headerIdx + 1)) {
        const cells = cellsOf(r).map((c) => txt(c));
        const n = cells[map.category];
        const w = parseNumber(cells[map.weight] ?? null);
        if (n && w != null) wm.set(n.toLowerCase(), w);
      }
      weightsByCourse.set(courseName, wm);
      continue;
    }

    const course = courseFor(courseName);
    const initialCat = caption ? parseWeight(txt(caption)) : catMarker ? parseWeight(catMarker.text) : { name: "Uncategorized", weight: null };
    let currentCat = ensureCat(course, initialCat.name || "Uncategorized", initialCat.weight);
    const headerCellCount = cellsOf(rows[headerIdx]!).length;

    for (const r of rows.slice(headerIdx + 1)) {
      const cellEls = cellsOf(r);
      const cells = cellEls.map((c) => txt(c));
      const nonEmpty = cells.filter(Boolean);
      if (!nonEmpty.length) continue;
      // Group header row (e.g. "Homework (20%)" spanning the table)
      const spans = Number(cellEls[0]?.getAttribute("colspan") ?? 1);
      if ((nonEmpty.length === 1 && (spans > 1 || cells.length < headerCellCount)) || (nonEmpty.length <= 2 && /categor/i.test(r.getAttribute("class") ?? ""))) {
        const w = parseWeight(nonEmpty.join(" "));
        if (!/total|average|summary/i.test(w.name)) currentCat = ensureCat(course, w.name, w.weight);
        continue;
      }
      const name = cells[map.name ?? -1] ?? "";
      if (!name || /^(total|category total|summary|average)s?\b/i.test(name)) continue;
      const a = rowToAssignment(cells, map, name, year);
      if (!a) {
        issues.push({ level: "warning", message: `Could not read a score for “${name}”.`, context: course.name });
        continue;
      }
      const cat = map.category != null && cells[map.category] ? ensureCat(course, parseWeight(cells[map.category]!).name, null) : currentCat;
      cat.assignments.push(a);
    }
  }

  for (const [courseName, wm] of weightsByCourse) {
    const c = courses.get(courseName);
    if (!c) continue;
    for (const k of c.categories) {
      const w = wm.get(k.name.toLowerCase());
      if (w != null && k.weight == null) k.weight = w;
    }
  }
  return { strategy: "tables", courses: [...courses.values()], issues };
}

function mapHeader(cells: string[]): Partial<Record<ColKey, number>> {
  const map: Partial<Record<ColKey, number>> = {};
  cells.forEach((c, i) => {
    if (!c || c.length > 40) return;
    for (const [key, re] of COLS) {
      if (re.test(c) && map[key] == null) {
        map[key] = i;
        break;
      }
    }
  });
  return map;
}

function rowToAssignment(cells: string[], map: Partial<Record<ColKey, number>>, name: string, year: number): ParsedAssignment | null {
  const scoreTxt = map.score != null ? cells[map.score] ?? "" : "";
  const s = parseScore(scoreTxt);
  let earned = s.earned;
  let possible = s.possible;
  if (map.earned != null) {
    const es = parseScore(cells[map.earned] ?? "");
    earned = es.earned ?? (es.possible == null ? null : earned);
    if (es.possible != null && possible == null) possible = es.possible;
    s.flags = mergeFlags(s.flags, es.flags);
  }
  if (map.possible != null) {
    const p = parseNumber(cells[map.possible] ?? null);
    if (p != null) possible = p;
  }
  if (earned == null && possible != null && map.percent != null && s.flags.missing === false) {
    const pct = parseNumber(cells[map.percent] ?? null);
    if (pct != null && /\d/.test(cells[map.percent] ?? "") && map.score == null && map.earned == null) earned = (pct / 100) * possible;
  }
  const flagText = map.flags != null ? cells[map.flags] ?? "" : "";
  const flags = mergeFlags(s.flags, parseScore(flagText).flags);
  if (!s.recognized && earned == null && possible == null && !Object.values(flags).some(Boolean)) return null;
  return {
    name: cleanText(name, 300),
    dueDate: map.due != null ? parseDate(cells[map.due], year) : undefined,
    earned,
    possible,
    flags,
    scoreText: scoreTxt ? cleanText(scoreTxt, 40) : undefined,
    comments: map.comments != null ? cleanText(cells[map.comments], 2000) || undefined : undefined,
  };
}

function mergeFlags(a: ParsedAssignment["flags"], b: ParsedAssignment["flags"]): ParsedAssignment["flags"] {
  return {
    missing: a.missing || b.missing, late: a.late || b.late, incomplete: a.incomplete || b.incomplete,
    exempt: a.exempt || b.exempt, dropped: a.dropped || b.dropped, turnedIn: a.turnedIn || b.turnedIn,
  };
}

function ensureCat(course: ParsedCourse, name: string, weight: number | null): ParsedCategory {
  const n = name.trim() || "Uncategorized";
  let k = course.categories.find((c) => c.name.toLowerCase() === n.toLowerCase());
  if (!k) {
    k = { name: n, weight, assignments: [] };
    course.categories.push(k);
  } else if (k.weight == null && weight != null) k.weight = weight;
  return k;
}

function courseNameOf(text: string): string {
  return cleanText(text.replace(/\s*[-–|]\s*(?:period|per\.?)\s*\w+.*$/i, "").replace(/^course\s*[:\-]\s*/i, ""), 200) || "Imported course";
}

function describeCourse(name: string): ParsedCourse {
  return { name, categories: [] };
}

// ── 4. Text lines ────────────────────────────────────────────────────────────
function linesOf(root: HTMLElement): string[] {
  const out: string[] = [];
  let cur = "";
  const flush = () => {
    const t = cleanText(cur, 500);
    if (t) out.push(t);
    cur = "";
  };
  const walk = (n: Node) => {
    if (n.nodeType === 3) {
      cur += ` ${n.rawText}`;
      return;
    }
    if (n.nodeType !== 1) return;
    const el = n as HTMLElement;
    const tag = el.tagName?.toLowerCase() ?? "";
    if (tag === "script" || tag === "style" || tag === "noscript" || tag === "template") return;
    const block = BLOCK.has(tag);
    if (block) flush();
    for (const c of el.childNodes) walk(c);
    if (block) flush();
  };
  walk(root);
  flush();
  return out;
}

const SCORE_ANY = /(?:^|\s)((?:\d+(?:\.\d+)?|[-–—*]+|M|X)\s*(?:\/|out of)\s*\d+(?:\.\d+)?)(?:\s*\(\s*\d+(?:\.\d+)?\s*%\s*\))?/i;
const DATE_ANY = /\b(?:due[:\s]*)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s*)?(\d{1,2}\/\d{1,2}(?:\/\d{2,4})?|\d{4}-\d{2}-\d{2})\b/i;
/** Dates that must never be mistaken for "x/y" scores. */
const DATE_STRIP = /\b(?:(?:due|assigned)[:\s]*)?(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s*)?\d{1,2}\/\d{1,2}\/\d{2,4}\b|\b(?:due|assigned)[:\s]*(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s*)?\d{1,2}\/\d{1,2}\b|\b(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*\.?,?\s+\d{1,2}\/\d{1,2}\b|\b\d{4}-\d{2}-\d{2}\b/gi;
const COURSE_LINE = /^(?:course\s*[:\-]\s*)?(.{2,80}?)\s*(?:[-–|•]\s*)?(?:period|per\.?)\s*([\w-]{1,4})\b(.*)$/i;

function textStrategy(root: HTMLElement, year: number): StrategyResult {
  const issues: ImportIssue[] = [];
  const lines = linesOf(root);
  const courses: ParsedCourse[] = [];
  let course: ParsedCourse | null = null;
  let cat: ParsedCategory | null = null;
  let pending: string[] = [];

  const ensureCourse = () => {
    if (!course) {
      course = { name: "Imported course", categories: [] };
      courses.push(course);
    }
    return course;
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const dateInLine = line.match(DATE_ANY)?.[1];
    const lineNoDate = line.replace(DATE_STRIP, " ").replace(/\s+/g, " ").trim();
    const score = lineNoDate.match(SCORE_ANY);
    const cm = !score ? line.match(COURSE_LINE) : null;
    if (cm && !/^(due|assigned)/i.test(line)) {
      course = { name: cleanText(cm[1], 200), period: cm[2], categories: [] };
      const tm = cm[3]?.match(/(?:teacher|instructor)?\s*[:\-–]?\s*((?:Mr|Ms|Mrs|Mx|Dr)\.?\s+[A-Z][\w'-]+(?:\s+[A-Z][\w'-]+)?)/);
      if (tm) course.teacher = tm[1];
      courses.push(course);
      cat = null;
      pending = [];
      continue;
    }
    if (!score) {
      const rg = parseReportedGrade(line);
      if (rg && course && line.length < 80 && /grade|progress|term|quarter|semester|current|overall|in[- ]progress/i.test(line)) {
        course.reportedPercent ??= rg.percent;
        course.reportedLetter ??= rg.letter;
        const gp = line.match(PERIOD_RE);
        if (gp) course.gradingPeriod ??= gp[0];
        continue;
      }
      const w = parseWeight(line);
      if ((w.weight != null || /^category\s*[:\-]/i.test(line)) && line.length < 80 && w.name) {
        const c = ensureCourse();
        cat = ensureCat(c, w.name, w.weight);
        pending = [];
        continue;
      }
      if (/^(teacher|instructor)\s*[:\-]/i.test(line) && course) {
        course.teacher = cleanText(line.replace(/^(teacher|instructor)\s*[:\-]\s*/i, ""), 120);
        continue;
      }
      pending.push(line);
      if (pending.length > 4) pending.shift();
      continue;
    }
    // Assignment line
    const s = parseScore(score[1]!);
    let name = cleanText(lineNoDate.slice(0, score.index).replace(/\b(due|assigned)\b[:\s]*/gi, " "), 300);
    let date = dateInLine;
    if (!name || name.length < 2 || /^[\d\s./%:-]+$/.test(name)) {
      const prev = [...pending].reverse().find((p) => !DATE_ANY.test(p) || p.replace(DATE_ANY, "").replace(/due|assigned|[:\s]/gi, "").length > 3);
      name = prev ? cleanText(prev.replace(DATE_STRIP, " ").replace(/\b(due|assigned)\b[:\s]*/gi, " "), 300) : "";
    }
    if (!date) for (const p of pending) date = p.match(DATE_ANY)?.[1] ?? date;
    const rest = lineNoDate.slice((score.index ?? 0) + score[0].length);
    const flags = mergeFlags(s.flags, parseScore(rest).flags);
    pending = [];
    if (!name) {
      issues.push({ level: "warning", message: `Found a score (${score[1]}) without an assignment name; skipped.` });
      continue;
    }
    const c = ensureCourse();
    cat ??= ensureCat(c, "Uncategorized", null);
    if (!c.categories.includes(cat)) cat = ensureCat(c, cat.name, cat.weight);
    cat.assignments.push({ name, dueDate: parseDate(date, year), earned: s.earned, possible: s.possible, flags: { ...EMPTY_FLAGS, ...flags }, scoreText: score[1] });
  }
  return { strategy: "text-patterns", courses, issues };
}
