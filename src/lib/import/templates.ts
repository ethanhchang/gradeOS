import { CSV_TEMPLATE } from "./csv-parser";

export const JSON_TEMPLATE = JSON.stringify(
  {
    courses: [
      {
        name: "AP Biology",
        teacher: "Ms. Rivera",
        period: "2",
        gradingPeriod: "S1",
        model: "weighted",
        categories: [
          { name: "Tests", weight: 50, assignments: [{ name: "Unit 1 Test", dueDate: "2026-09-18", earned: 45, possible: 50 }] },
          { name: "Labs", weight: 30, dropLowest: 1, assignments: [{ name: "Enzyme Lab", dueDate: "2026-09-25", earned: 18, possible: 20 }] },
          { name: "Homework", weight: 20, assignments: [{ name: "Reading Quiz 3", dueDate: "2026-10-01", earned: null, possible: 10, missing: true }] },
        ],
      },
    ],
  },
  null,
  2,
);

export const HTML_TEMPLATE = `<!doctype html>
<html><head><meta charset="utf-8"><title>GradeOS import template</title></head>
<body>
<!-- One element per course / category / assignment. Scores may use data-earned + data-possible or data-score="18/20". -->
<section data-gradeos-course="AP Biology" data-teacher="Ms. Rivera" data-period="2" data-grading-period="S1" data-model="weighted">
  <div data-gradeos-category="Tests" data-weight="50">
    <span data-gradeos-assignment="Unit 1 Test" data-due="2026-09-18" data-earned="45" data-possible="50"></span>
  </div>
  <div data-gradeos-category="Labs" data-weight="30" data-drop-lowest="1">
    <span data-gradeos-assignment="Enzyme Lab" data-due="2026-09-25" data-score="18/20"></span>
  </div>
  <div data-gradeos-category="Homework" data-weight="20">
    <span data-gradeos-assignment="Reading Quiz 3" data-due="2026-10-01" data-possible="10" data-missing="true"></span>
  </div>
</section>
</body></html>
`;

export { CSV_TEMPLATE };
