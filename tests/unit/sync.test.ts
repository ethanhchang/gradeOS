import { describe, expect, it } from "vitest";
import { SyncMachine, canTransition } from "@/lib/sync/state-machine";
import { stepFor, isInfiniteCampusApp } from "@/lib/sync/classlink";

describe("sync state machine", () => {
  it("follows the happy path", () => {
    const m = new SyncMachine();
    for (const p of ["STARTING", "WAITING_FOR_LOGIN", "AUTHENTICATED", "IMPORTING", "COMPLETE"] as const) expect(m.transition(p)).toBe(true);
    expect(m.terminal).toBe(true);
  });
  it("rejects invalid transitions", () => {
    const m = new SyncMachine();
    expect(m.transition("IMPORTING")).toBe(false);
    expect(m.phase).toBe("IDLE");
    expect(canTransition("WAITING_FOR_LOGIN", "COMPLETE")).toBe(false);
  });
  it("handles failure states", () => {
    const m = new SyncMachine();
    m.transition("STARTING");
    m.transition("WAITING_FOR_LOGIN");
    expect(m.transition("SESSION_EXPIRED")).toBe(true);
    expect(m.transition("STARTING")).toBe(true);
    expect(m.transition("USER_CANCELLED")).toBe(true);
  });
});

describe("ClassLink / IC URL detection", () => {
  it.each([
    ["https://classlink.srvusd.net/", "classlink"],
    ["https://launchpad.classlink.com/srvusd", "classlink"],
    ["https://login.microsoftonline.com/common/oauth2", "microsoft"],
    ["https://srvusd.infinitecampus.org/campus/SSO/srvusd/portal/students", "infinite-campus-login"],
    ["https://srvusd.infinitecampus.org/campus/nav-wrapper/student/portal/student/grades", "infinite-campus"],
    ["https://evil.example.com/campus/", "other"],
    ["https://infinitecampus.org.evil.com/campus/", "other"],
  ])("%s → %s", (u, s) => expect(stepFor(u)).toBe(s));
  it("IC app detection rejects login pages", () => {
    expect(isInfiniteCampusApp("https://x.infinitecampus.org/campus/portal/students/srvusd.jsp")).toBe(false);
    expect(isInfiniteCampusApp("https://x.infinitecampus.org/campus/apps/portal/student/grades")).toBe(true);
  });
});

import { combineIcPayloads } from "@/lib/sync/infinite-campus";
import { parseJsonValue } from "@/lib/import/json-parser";

describe("Infinite Campus API payload pairing", () => {
  // Shapes modelled on the Campus Student portal: a list of enrollments → terms → courses,
  // and per-section detail payloads that do NOT repeat the course name.
  const list = [{ enrollmentID: 1, terms: [{ termName: "S1", courses: [
    { sectionID: 101, courseName: "AP Biology", teacherDisplay: "Rivera, A", periodName: "2", gradingTasks: [{ taskName: "Semester", progressScore: "A-", progressPercent: 91.2 }] },
    { sectionID: 202, courseName: "Spanish 3", teacherDisplay: "Morales, S", periodName: "5", gradingTasks: [] },
  ] }] }];
  const cat = (name: string, weight: number, assignments: object[]) => ({ name, weight, isWeighted: true, assignments });
  const a = (id: number, name: string, earned: number | null, total: number) => ({ objectSectionID: id, assignmentName: name, scorePoints: earned, totalPoints: total, dueDate: "2026-09-10" });
  const bioCats = [cat("Tests", 60, [a(1, "Unit 1 Test", 45, 50)]), cat("Labs", 40, [a(2, "Enzyme Lab", 18, 20)])];
  const details = new Map<string, unknown>([
    // Two grading tasks repeat the same categories — assignments must not double.
    ["101", { details: [{ task: { taskName: "Progress" }, categories: bioCats }, { task: { taskName: "Semester" }, categories: bioCats }] }],
    ["202", { details: [{ categories: [cat("Quizzes", 30, [a(3, "Quiz 1", 27, 30)]), cat("Exams", 70, [a(4, "Examen 1", 80, 100)])] }] }],
  ]);

  it("keeps each class separate with its categories and weights", () => {
    const r = parseJsonValue(combineIcPayloads(list, details));
    expect(r.courses.map((c) => c.name)).toEqual(["AP Biology", "Spanish 3"]);
    const bio = r.courses[0]!;
    expect(bio.teacher).toBe("Rivera, A");
    expect(bio.model).toBe("weighted");
    expect(bio.categories.map((k) => [k.name, k.weight, k.assignments.length])).toEqual([["Tests", 60, 1], ["Labs", 40, 1]]);
    expect(r.courses[1]!.categories.map((k) => k.weight)).toEqual([30, 70]);
    expect(r.issues.some((i) => /without a course name/.test(i.message))).toBe(false);
    expect(r.stats.assignments).toBe(4);
  });
});
