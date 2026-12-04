/**
 * CSV import. One row per assignment. Recognised headers (case-insensitive):
 * course, teacher, period, grading_period, model, category, category_weight,
 * drop_lowest, assignment, due_date, earned, possible, score, missing, late,
 * exempt, excluded, comments, id
 */
import Papa from "papaparse";
import { cleanText, parseDate, parseNumber } from "@/lib/utilities/sanitize";
import { finalizeReport, parseScore } from "./score";
import type { ImportIssue, ImportReport, ParsedCourse } from "./types";

export const CSV_TEMPLATE = [
  "course,teacher,period,grading_period,model,category,category_weight,drop_lowest,assignment,due_date,earned,possible,missing,exempt,comments",
  "AP Biology,Ms. Rivera,2,S1,weighted,Tests,50,0,Unit 1 Test,2026-09-18,45,50,false,false,",
  "AP Biology,Ms. Rivera,2,S1,weighted,Labs,30,1,Enzyme Lab,2026-09-25,18,20,false,false,",
  "AP Biology,Ms. Rivera,2,S1,weighted,Homework,20,0,Reading Quiz 3,2026-10-01,,10,true,false,Not turned in",
].join("\n");

const ALIASES: Record<string, string[]> = {
  course: ["course", "course name", "class", "section"],
  teacher: ["teacher", "instructor"],
  period: ["period"],
  grading_period: ["grading_period", "grading period", "term", "quarter", "semester"],
  model: ["model", "grading model"],
  category: ["category", "category name", "type"],
  category_weight: ["category_weight", "category weight", "weight", "weight %"],
  drop_lowest: ["drop_lowest", "drop lowest"],
  assignment: ["assignment", "assignment name", "name", "title"],
  due_date: ["due_date", "due date", "due", "date"],
  earned: ["earned", "points earned", "score points", "earned points"],
  possible: ["possible", "points possible", "total points", "out of", "max"],
  score: ["score", "grade"],
  missing: ["missing"], late: ["late"], exempt: ["exempt", "excused"], excluded: ["excluded", "not for grade"],
  comments: ["comments", "notes"], id: ["id", "assignment id"],
};

const truthy = (v: string | undefined) => !!v && /^(true|yes|y|1|x)$/i.test(v.trim());

export function parseCsvText(text: string): ImportReport {
  const issues: ImportIssue[] = [];
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ""), { header: true, skipEmptyLines: "greedy" });
  for (const e of res.errors.slice(0, 10)) issues.push({ level: "error", message: `CSV row ${(e.row ?? 0) + 2}: ${e.message}` });
  const headers = (res.meta.fields ?? []).map((h) => h.trim().toLowerCase());
  const col = (key: string) => {
    const aliases = ALIASES[key] ?? [key];
    const idx = headers.findIndex((h) => aliases.includes(h));
    return idx === -1 ? undefined : res.meta.fields![idx]!;
  };
  const C = Object.fromEntries(Object.keys(ALIASES).map((k) => [k, col(k)])) as Record<string, string | undefined>;
  if (!C.assignment || (!C.possible && !C.score)) {
    issues.push({ level: "error", message: "CSV must include an 'assignment' column and either 'possible' or 'score'. Download the template for the expected format." });
    return finalizeReport("csv", "csv", [], issues);
  }
  const courses = new Map<string, ParsedCourse>();
  res.data.forEach((row, i) => {
    const get = (k: string) => (C[k] ? row[C[k]!] : undefined);
    const name = cleanText(get("assignment"), 300);
    if (!name) {
      issues.push({ level: "warning", message: `Row ${i + 2}: missing assignment name, skipped.` });
      return;
    }
    const courseName = cleanText(get("course"), 200) || "Imported course";
    let course = courses.get(courseName);
    if (!course) {
      const model = (get("model") ?? "").trim().toLowerCase();
      course = {
        name: courseName,
        teacher: cleanText(get("teacher"), 120) || undefined,
        period: cleanText(get("period"), 30) || undefined,
        gradingPeriod: cleanText(get("grading_period"), 60) || undefined,
        model: model === "weighted" || model === "points" ? model : undefined,
        categories: [],
      };
      courses.set(courseName, course);
    }
    const catName = cleanText(get("category"), 120) || "Uncategorized";
    let cat = course.categories.find((k) => k.name === catName);
    if (!cat) {
      cat = { name: catName, weight: parseNumber(get("category_weight") ?? null), dropLowest: parseNumber(get("drop_lowest") ?? null) ?? undefined, assignments: [] };
      course.categories.push(cat);
    }
    const s = parseScore(get("score") ?? "");
    let earned = C.earned ? parseNumber(get("earned") ?? null) : s.earned;
    let possible = C.possible ? parseNumber(get("possible") ?? null) : s.possible;
    if (earned == null && C.earned && s.earned != null) earned = s.earned;
    if (possible == null && s.possible != null) possible = s.possible;
    if (earned == null && s.percent != null && possible != null) earned = (s.percent / 100) * possible;
    cat.assignments.push({
      name,
      dueDate: parseDate(get("due_date")),
      earned, possible,
      excluded: truthy(get("excluded")) || undefined,
      comments: cleanText(get("comments"), 2000) || undefined,
      sourceId: cleanText(get("id"), 100) || undefined,
      scoreText: cleanText(get("score"), 40) || undefined,
      flags: { ...s.flags, missing: truthy(get("missing")) || s.flags.missing, late: truthy(get("late")) || s.flags.late, exempt: truthy(get("exempt")) || s.flags.exempt },
    });
  });
  return finalizeReport("csv", "csv", [...courses.values()], issues);
}
