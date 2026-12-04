import type { Gradebook } from "@/hooks/use-gradebook";

export async function academicReportPdf(gb: Gradebook): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const p = gb.settings.precision;
  const name = gb.settings.studentName || gb.ws.student.displayName || "Student";
  doc.setFont("helvetica", "bold");
  doc.setFontSize(18);
  doc.text("GradeOS Academic Report", 48, 56);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(100);
  doc.text(`${name} · Generated ${new Date().toLocaleString()}`, 48, 74);
  if (gb.ws.isDemo) doc.text("DEMO DATA — not real grades", 48, 88);
  doc.text(
    `Estimated GPA (unweighted / weighted): ${gb.gpaActual.unweighted?.toFixed(2) ?? "—"} / ${gb.gpaActual.weighted?.toFixed(2) ?? "—"}  —  estimates using your configured GPA rules, not official.`,
    48, gb.ws.isDemo ? 102 : 88,
  );
  doc.setTextColor(0);
  autoTable(doc, {
    startY: gb.ws.isDemo ? 118 : 104,
    head: [["Course", "Teacher", "Actual", "Letter", gb.scenario ? `What-if (${gb.scenario.name})` : "Target", "Assignments", "Missing"]],
    body: gb.courses.map((c) => [
      c.course.name, c.course.teacher ?? "", c.actual.percent == null ? "—" : `${c.actual.percent.toFixed(p)}%`, c.actual.letter ?? "—",
      gb.scenario ? (c.result.percent == null ? "—" : `${c.result.percent.toFixed(p)}% ${c.result.letter ?? ""}`) : `${c.target}%`,
      String(c.assignments.length), String(c.actual.missingCount),
    ]),
    styles: { fontSize: 9 },
    headStyles: { fillColor: [79, 70, 229] },
  });
  for (const c of gb.courses) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
    autoTable(doc, {
      startY: y,
      head: [[`${c.course.name} — categories`, "Weight", "Earned", "Possible", "Average", "Contribution"]],
      body: c.actual.categories.map((k) => [
        k.name + (k.excluded ? " (excluded)" : ""), c.actual.model === "weighted" ? `${k.weight}%` : "—", k.earned.toFixed(2), k.possible.toFixed(2),
        k.percent == null ? "—" : `${k.percent.toFixed(p)}%`, `${k.contribution.toFixed(p)} pts`,
      ]),
      styles: { fontSize: 8 },
      headStyles: { fillColor: [39, 39, 42] },
    });
  }
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("Calculated by GradeOS from imported data. Verify against Infinite Campus; teachers' gradebooks are authoritative.", 48, doc.internal.pageSize.getHeight() - 24);
  return doc.output("blob");
}
