import { describe, expect, it } from "vitest";
import { parseHtml } from "@/lib/import/html-parser";
import { parseCsvText, CSV_TEMPLATE } from "@/lib/import/csv-parser";
import { parseJsonText } from "@/lib/import/json-parser";
import { parseScore, parseWeight, parseReportedGrade } from "@/lib/import/score";
import { mergeImport } from "@/lib/import/merge";
import { emptyWorkspace } from "@/lib/defaults";
import { buildDemoWorkspace } from "@/lib/demo";
import { calculateCourse } from "@/lib/calculations/engine";
import { DEFAULT_SCALE } from "@/lib/calculations/letter-grade";
import { cleanText, parseDate } from "@/lib/utilities/sanitize";
import { workspaceSchema, integrityErrors } from "@/lib/validation/workspace";

describe("score parsing", () => {
  it.each([
    ["18/20", 18, 20], ["18 / 20", 18, 20], ["18 out of 20", 18, 20], ["18.5/20 (92.5%)", 18.5, 20], ["0/10", 0, 10], ["22/20", 22, 20],
    ["-/20", null, 20], ["M/10", null, 10], ["--", null, null], ["", null, null],
  ])("%s", (t, e, p) => {
    const s = parseScore(t);
    expect(s.earned).toBe(e);
    expect(s.possible).toBe(p);
  });
  it("flags", () => {
    expect(parseScore("M").flags.missing).toBe(true);
    expect(parseScore("Missing").flags.missing).toBe(true);
    expect(parseScore("Exempt").flags.exempt).toBe(true);
    expect(parseScore("Late 8/10").flags.late).toBe(true);
    expect(parseScore("Mastery").flags.missing).toBe(false);
  });
  it("weights", () => {
    expect(parseWeight("Homework (20%)")).toEqual({ name: "Homework", weight: 20 });
    expect(parseWeight("Tests - 50.00%")).toEqual({ name: "Tests", weight: 50 });
    expect(parseWeight("Labs Weight: 30")).toEqual({ name: "Labs", weight: 30 });
    expect(parseWeight("Category: Quizzes 15% of grade")).toEqual({ name: "Quizzes", weight: 15 });
    expect(parseWeight("Homework")).toEqual({ name: "Homework", weight: null });
  });
  it("reported grades", () => {
    expect(parseReportedGrade("Term Grade: A- (91.25%)")).toEqual({ letter: "A-", percent: 91.25 });
    expect(parseReportedGrade("88.3% B+")).toEqual({ percent: 88.3, letter: "B+" });
  });
  it("dates", () => {
    expect(parseDate("09/12/2026")).toBe("2026-09-12");
    expect(parseDate("9/2", 2026)).toBe("2026-09-02");
    expect(parseDate("2026-10-01T00:00:00")).toBe("2026-10-01");
    expect(parseDate("13/45/2026")).toBeUndefined();
  });
  it("sanitizes text", () => {
    expect(cleanText("<b>Hi</b>‮there  &amp; you")).toBe("Hi there & you");
  });
});

const TABLE_HTML = `<!doctype html><html><body>
<script>alert('x'); window.evil = true;</script>
<h2 class="course-name">AP Biology - Period 2</h2>
<p>Teacher: Ms. Rivera</p>
<table><caption>Category Weights</caption>
<tr><th>Category</th><th>Weight</th></tr>
<tr><td>Tests</td><td>60%</td></tr><tr><td>Labs</td><td>40%</td></tr></table>
<h3>Tests</h3>
<table><thead><tr><th>Assignment</th><th>Due</th><th>Score</th><th>%</th></tr></thead>
<tbody><tr><td>Unit 1 Test</td><td>09/12/2026</td><td>45/50</td><td>90%</td></tr>
<tr><td>Unit 2 Test</td><td>10/10/2026</td><td>40 / 50</td><td>80%</td></tr>
<tr><td>Unit 2 Test</td><td>10/10/2026</td><td>40 / 50</td><td>80%</td></tr>
<tr><td>Unit 3 Test</td><td>11/10/2026</td><td>-/50</td><td></td></tr></tbody></table>
<h3>Labs</h3>
<table><tr><th>Name</th><th>Due Date</th><th>Points Earned</th><th>Points Possible</th><th>Flags</th></tr>
<tr><td>Enzyme Lab <img src=x onerror="alert(1)"></td><td>9/20/2026</td><td>18</td><td>20</td><td></td></tr>
<tr><td>Osmosis Lab</td><td>10/2/2026</td><td></td><td>20</td><td>Missing</td></tr></table>
<h2 class="course-name">Spanish 3 | Period 5</h2>
<table><tr><th>Assignment</th><th>Category</th><th>Score</th></tr>
<tr><td>Quiz 1</td><td>Quizzes</td><td>27/30</td></tr>
<tr><td>Examen 1</td><td>Exams</td><td>80/100</td></tr></table>
</body></html>`;

describe("HTML import — tables", () => {
  const r = parseHtml(TABLE_HTML);
  it("detects courses, categories and weights", () => {
    expect(r.strategy).toBe("tables");
    expect(r.courses.map((c) => c.name)).toEqual(["AP Biology", "Spanish 3"]);
    const bio = r.courses[0]!;
    expect(bio.categories.map((c) => [c.name, c.weight])).toEqual([["Tests", 60], ["Labs", 40]]);
    expect(bio.model).toBe("weighted");
    expect(r.courses[1]!.categories.map((c) => c.name)).toEqual(["Quizzes", "Exams"]);
    expect(r.courses[1]!.model).toBe("points");
  });
  it("parses scores, dates, missing, and earned/possible columns", () => {
    const tests = r.courses[0]!.categories[0]!.assignments;
    expect(tests[0]).toMatchObject({ name: "Unit 1 Test", dueDate: "2026-09-12", earned: 45, possible: 50 });
    expect(tests[3]).toMatchObject({ name: "Unit 3 Test", earned: null, possible: 50 });
    const labs = r.courses[0]!.categories[1]!.assignments;
    expect(labs[0]).toMatchObject({ name: "Enzyme Lab", earned: 18, possible: 20 });
    expect(labs[1]!.flags.missing).toBe(true);
    expect(labs[1]!.earned).toBeNull();
  });
  it("reports stats and duplicates", () => {
    expect(r.stats.courses).toBe(2);
    expect(r.stats.categories).toBe(4);
    expect(r.stats.assignments).toBe(8);
    expect(r.stats.missing).toBe(1);
    expect(r.stats.duplicates).toBe(1);
  });
  it("merges into a workspace and computes the expected grade", () => {
    const { workspace, summary } = mergeImport(emptyWorkspace(), r, "import-html", { mode: "merge", now: "2026-12-01T00:00:00Z" });
    expect(summary.duplicatesMerged).toBe(1);
    expect(workspace.assignments).toHaveLength(7);
    const bio = workspace.courses[0]!;
    const res = calculateCourse({ course: bio, categories: workspace.categories, assignments: workspace.assignments, scale: DEFAULT_SCALE });
    // Tests 85/100 = 85%, Labs 18/20 = 90%  → 0.6*85 + 0.4*90 = 87
    expect(res.percent).toBeCloseTo(87, 10);
    expect(workspace.snapshots).toHaveLength(2);
    expect(integrityErrors(workspaceSchema.parse(workspace))).toEqual([]);
  });
  it("re-importing updates instead of duplicating", () => {
    const first = mergeImport(emptyWorkspace(), r, "import-html", { mode: "merge" }).workspace;
    const changed = parseHtml(TABLE_HTML.replace("45/50", "48/50"));
    const { workspace, summary } = mergeImport(first, changed, "import-html", { mode: "merge" });
    expect(workspace.assignments).toHaveLength(7);
    expect(summary.assignmentsUpdated).toBe(1);
    expect(workspace.assignments.find((a) => a.name === "Unit 1 Test")!.earned).toBe(48);
  });
});

describe("HTML import — text patterns (portal list layout)", () => {
  const html = `<html><body><div class="app">
    <div>AP Calculus BC Period 1 Mr. Okafor</div>
    <div>In-Progress Grade: B+ (88.40%)</div>
    <div>Tests (60%)</div>
    <div><span>Unit 1 Test</span><span>Due: Fri 09/12/2026</span></div><div>92/100</div>
    <div><span>Unit 2 Test</span></div><div>Due: 10/10/2026</div><div>81/100 (81%)</div>
    <div>Homework (40%)</div>
    <div>HW 1 Due 09/03/2026 10/10</div>
    <div>HW 2 Due 09/05/2026 M/10 Missing</div>
  </div></body></html>`;
  const r = parseHtml(html);
  it("extracts course, reported grade, categories and assignments", () => {
    expect(r.strategy).toBe("text-patterns");
    const c = r.courses[0]!;
    expect(c.name).toBe("AP Calculus BC");
    expect(c.period).toBe("1");
    expect(c.teacher).toBe("Mr. Okafor");
    expect(c.reportedLetter).toBe("B+");
    expect(c.reportedPercent).toBe(88.4);
    expect(c.categories.map((k) => [k.name, k.weight])).toEqual([["Tests", 60], ["Homework", 40]]);
    expect(c.categories[0]!.assignments.map((a) => [a.name, a.dueDate, a.earned, a.possible])).toEqual([
      ["Unit 1 Test", "2026-09-12", 92, 100],
      ["Unit 2 Test", "2026-10-10", 81, 100],
    ]);
    const hw2 = c.categories[1]!.assignments[1]!;
    expect(hw2.name).toBe("HW 2");
    expect(hw2.flags.missing).toBe(true);
    expect(hw2.earned).toBeNull();
    expect(hw2.possible).toBe(10);
  });
});

describe("HTML import — embedded JSON & template", () => {
  it("reads Infinite Campus–style JSON in scripts without executing it", () => {
    const payload = [{ courseName: "Chemistry H", sectionID: 555, teacherDisplay: "Dr. Huang", details: [{ categories: [
      { name: "Labs", weight: 30, isWeighted: true, assignments: [{ assignmentName: "Lab 1", dueDate: "2026-09-10T00:00:00", scorePoints: "18", totalPoints: 20, objectSectionID: 1 }] },
      { name: "Tests", weight: 70, isWeighted: true, assignments: [{ assignmentName: "Test 1", scorePoints: null, totalPoints: 100, missing: true, objectSectionID: 2 }] },
    ] }] }];
    const html = `<html><body><script>window.__grades = ${JSON.stringify(payload)};</script></body></html>`;
    const r = parseHtml(html);
    expect(r.strategy).toBe("embedded-json");
    expect(r.courses[0]!.name).toBe("Chemistry H");
    expect(r.courses[0]!.sourceId).toBe("555");
    expect(r.courses[0]!.categories[0]!.assignments[0]).toMatchObject({ name: "Lab 1", earned: 18, possible: 20, sourceId: "1", dueDate: "2026-09-10" });
    expect(r.stats.missing).toBe(1);
  });
  it("reads the GradeOS HTML template", () => {
    const html = `<div data-gradeos-course="Art" data-model="points"><div data-gradeos-category="Projects">
      <span data-gradeos-assignment="Collage" data-earned="45" data-possible="50" data-due="2026-09-01"></span></div></div>`;
    const r = parseHtml(html);
    expect(r.strategy).toBe("gradeos-template");
    expect(r.courses[0]!.categories[0]!.assignments[0]).toMatchObject({ earned: 45, possible: 50 });
  });
  it("rejects non-HTML and reports when nothing is found", () => {
    expect(parseHtml("just text").stats.errors).toBe(1);
    const r = parseHtml("<html><body><p>Hello</p></body></html>");
    expect(r.stats.assignments).toBe(0);
    expect(r.issues.some((i) => i.level === "error")).toBe(true);
  });
});

describe("CSV & JSON import", () => {
  it("parses the CSV template", () => {
    const r = parseCsvText(CSV_TEMPLATE);
    expect(r.stats).toMatchObject({ courses: 1, categories: 3, assignments: 3, missing: 1 });
    expect(r.courses[0]!.categories[1]!.dropLowest).toBe(1);
    expect(r.courses[0]!.model).toBe("weighted");
  });
  it("CSV requires key columns", () => {
    expect(parseCsvText("foo,bar\n1,2").stats.errors).toBeGreaterThan(0);
  });
  it("CSV score column with fractions", () => {
    const r = parseCsvText("course,category,assignment,score\nArt,Projects,Collage,45/50\nArt,Projects,Sketch,Exempt");
    const a = r.courses[0]!.categories[0]!.assignments;
    expect(a[0]).toMatchObject({ earned: 45, possible: 50 });
    expect(a[1]!.flags.exempt).toBe(true);
  });
  it("parses the JSON template", () => {
    const r = parseJsonText(JSON.stringify({ courses: [{ name: "Math", categories: [{ name: "Tests", weight: 100, assignments: [{ name: "T1", earned: 9, possible: 10 }] }] }] }));
    expect(r.strategy).toBe("gradeos-template");
    expect(r.stats.assignments).toBe(1);
  });
  it("reports invalid JSON", () => {
    expect(parseJsonText("{nope").stats.errors).toBe(1);
  });
});

describe("demo workspace", () => {
  it("is valid, labelled as demo and deterministic", () => {
    const a = buildDemoWorkspace();
    const b = buildDemoWorkspace();
    expect(a.isDemo).toBe(true);
    expect(a.courses).toHaveLength(6);
    expect(a.assignments.map((x) => x.earned)).toEqual(b.assignments.map((x) => x.earned));
    const parsed = workspaceSchema.parse(a);
    expect(integrityErrors(parsed)).toEqual([]);
    for (const c of a.courses) {
      const r = calculateCourse({ course: c, categories: a.categories, assignments: a.assignments, scale: DEFAULT_SCALE });
      expect(r.percent).not.toBeNull();
    }
  });
  it("real imports replace demo data", () => {
    const r = parseCsvText(CSV_TEMPLATE);
    const { workspace } = mergeImport(buildDemoWorkspace(), r, "import-csv", { mode: "merge" });
    expect(workspace.isDemo).toBe(false);
    expect(workspace.courses).toHaveLength(1);
    expect(workspace.scenarios).toHaveLength(0);
  });
});
