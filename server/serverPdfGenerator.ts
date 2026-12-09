import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { StudentComputed, ClassMetadata } from "../src/types";
import { getOrdinal } from "../src/utils/gradeEngine";

interface ServerPdfOptions {
  schoolName?: string;
  className?: string;
  term?: string;
  academicYear?: string;
}

/**
 * Server-Side PDF Generator for Asynchronous Background Worker
 * Generates both the Master Broadsheet table and Individual Student Report Cards
 * and returns the compiled binary Buffer.
 */
export async function generateClassroomPdf(
  students: StudentComputed[],
  subjects: string[],
  metadata: ClassMetadata,
  classAverage: number,
  subjectAverages: Record<string, number> = {},
  options: ServerPdfOptions = {}
): Promise<Buffer> {
  const doc = new jsPDF({
    orientation: "landscape",
    unit: "mm",
    format: "a4",
  });

  const schoolName = (options.schoolName || metadata.schoolName || "EAGLES MIND SCHOOLS").toUpperCase();
  const className = options.className || metadata.className || "Class Broadsheet";
  const term = options.term || metadata.term || "1st Term";
  const session = options.academicYear || metadata.academicYear || "2025/2026";

  // =========================================================================
  // PAGE 1: MASTER BROADSHEET TABLE
  // =========================================================================
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.setTextColor(20, 30, 45);
  doc.text(schoolName, 148, 12, { align: "center" });

  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(80, 90, 100);
  doc.text(`OFFICIAL MASTER ASSESSMENT BROADSHEET`, 148, 17, { align: "center" });
  doc.text(`Class: ${className}   |   Term: ${term}   |   Session: ${session}   |   Class Avg: ${classAverage}%   |   Enrolled: ${students.length}`, 148, 22, { align: "center" });

  // Dynamically resolve all subjects present in student records
  const allSubjSet = new Set<string>();
  (subjects || []).forEach((s) => {
    if (s && typeof s === "string" && s.trim()) allSubjSet.add(s.trim());
  });
  (students || []).forEach((stu) => {
    if (stu?.subjectResults && typeof stu.subjectResults === "object") {
      Object.keys(stu.subjectResults).forEach((s) => {
        if (s && typeof s === "string" && s.trim()) allSubjSet.add(s.trim());
      });
    }
  });
  const resolvedSubjects = allSubjSet.size > 0 ? Array.from(allSubjSet) : subjects;
  subjects = resolvedSubjects;

  // Compute subject rankings
  const subjectPositionsMap: Record<string, Record<string, string>> = {};
  subjects.forEach((subj) => {
    subjectPositionsMap[subj] = {};
    const enrolled = students
      .map((s) => ({
        id: s.id,
        total: Number(s.subjectResults[subj]?.total) || 0,
        hasScore: s.subjectResults[subj] !== undefined,
      }))
      .filter((s) => s.hasScore)
      .sort((a, b) => b.total - a.total);

    let currentRank = 1;
    for (let i = 0; i < enrolled.length; i++) {
      if (i > 0 && enrolled[i].total === enrolled[i - 1].total) {
        subjectPositionsMap[subj][enrolled[i].id] = subjectPositionsMap[subj][enrolled[i - 1].id];
      } else {
        currentRank = i + 1;
        subjectPositionsMap[subj][enrolled[i].id] = getOrdinal(currentRank);
      }
    }
  });

  // Table Columns
  const tableHead = [
    [
      { content: "S/N", rowSpan: 2 },
      { content: "STUDENT NAME", rowSpan: 2 },
      ...subjects.map((s) => ({ content: s.toUpperCase(), colSpan: 3, styles: { halign: "center" as const } })),
      { content: "TOTAL", rowSpan: 2 },
      { content: "AVG", rowSpan: 2 },
      { content: "POS", rowSpan: 2 },
      { content: "REMARK", rowSpan: 2 },
    ],
    [
      ...subjects.flatMap(() => [
        { content: "T40", styles: { halign: "center" as const, fontSize: 6 } },
        { content: "E60", styles: { halign: "center" as const, fontSize: 6 } },
        { content: "TOT", styles: { halign: "center" as const, fontSize: 6, fontStyle: "bold" as const } },
      ]),
    ],
  ];

  const tableBody = students.map((stu, idx) => {
    const row = [
      String(idx + 1),
      stu.name.toUpperCase(),
    ];

    subjects.forEach((subj) => {
      const res = stu.subjectResults[subj];
      if (res) {
        row.push(String(res.test ?? "-"));
        row.push(String(res.exam ?? "-"));
        row.push(String(res.total ?? "-"));
      } else {
        row.push("-", "-", "-");
      }
    });

    row.push(String(stu.grandTotal));
    row.push(`${stu.averagePercentage}%`);
    row.push(getOrdinal(stu.classPosition));
    row.push(stu.overallClassification);

    return row;
  });

  autoTable(doc, {
    head: tableHead,
    body: tableBody,
    startY: 26,
    theme: "grid",
    styles: {
      fontSize: 7,
      cellPadding: 1.2,
      lineColor: [200, 205, 215],
      lineWidth: 0.1,
      textColor: [20, 25, 35],
    },
    headStyles: {
      fillColor: [15, 23, 42],
      textColor: [255, 255, 255],
      fontStyle: "bold",
      halign: "center",
    },
    columnStyles: {
      0: { cellWidth: 10, halign: "center" },
      1: { cellWidth: 38, fontStyle: "bold" },
    },
    margin: { left: 8, right: 8, bottom: 8 },
  });

  // =========================================================================
  // PAGE 2+: INDIVIDUAL STUDENT REPORT CARDS (PORTRAIT ORIENTATION)
  // =========================================================================
  students.forEach((student) => {
    doc.addPage("a4", "portrait");

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(schoolName, 105, 14, { align: "center" });

    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(80, 90, 100);
    doc.text("CONTINUOUS ASSESSMENT & TERMINAL REPORT SHEET", 105, 19, { align: "center" });

    // Student Info Card
    autoTable(doc, {
      startY: 23,
      body: [
        [
          { content: "STUDENT NAME:", styles: { fontStyle: "bold", cellWidth: 30 } },
          { content: student.name.toUpperCase(), styles: { fontStyle: "bold", textColor: [15, 23, 42] } },
          { content: "CLASS:", styles: { fontStyle: "bold", cellWidth: 20 } },
          { content: className, styles: { cellWidth: 30 } },
        ],
        [
          { content: "ADMISSION NO:", styles: { fontStyle: "bold" } },
          { content: student.rollNumber || student.id },
          { content: "TERM / YEAR:", styles: { fontStyle: "bold" } },
          { content: `${term} (${session})` },
        ],
        [
          { content: "POSITION IN CLASS:", styles: { fontStyle: "bold" } },
          { content: `${getOrdinal(student.classPosition)} OUT OF ${students.length} STUDENTS`, styles: { fontStyle: "bold", textColor: [180, 83, 9] } },
          { content: "CLASS AVERAGE:", styles: { fontStyle: "bold" } },
          { content: `${student.averagePercentage}% (Class: ${classAverage}%)`, styles: { fontStyle: "bold" } },
        ],
      ],
      theme: "plain",
      styles: { fontSize: 8, cellPadding: 1.5, lineColor: [210, 215, 225], lineWidth: 0.1 },
      margin: { left: 14, right: 14 },
    });

    const infoY = (doc as any).lastAutoTable?.finalY || 42;

    // Subject Scores Table
    const cardHead = [
      ["SUBJECT", "TEST (40)", "EXAM (60)", "TOTAL (100)", "GRADE", "POINTS", "REMARK", "CLASS POS"],
    ];

    const cardBody = subjects.map((subj) => {
      const res = student.subjectResults[subj];
      if (!res) {
        return [subj.toUpperCase(), "-", "-", "-", "-", "-", "-", "-"];
      }
      return [
        subj.toUpperCase(),
        String(res.test),
        String(res.exam),
        String(res.total),
        res.grade,
        res.gradePoint.toFixed(1),
        res.remarks,
        subjectPositionsMap[subj]?.[student.id] || "-",
      ];
    });

    autoTable(doc, {
      startY: infoY + 3,
      head: cardHead,
      body: cardBody,
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: 1.6,
        lineColor: [210, 215, 225],
        lineWidth: 0.1,
      },
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { cellWidth: 50, fontStyle: "bold" },
        1: { halign: "center" },
        2: { halign: "center" },
        3: { halign: "center", fontStyle: "bold" },
        4: { halign: "center", fontStyle: "bold" },
        5: { halign: "center" },
        6: { fontStyle: "italic" },
        7: { halign: "center" },
      },
      margin: { left: 14, right: 14 },
    });

    const tableY = (doc as any).lastAutoTable?.finalY || 160;

    // Remarks Section
    autoTable(doc, {
      startY: tableY + 4,
      body: [
        [
          { content: "TEACHER'S REMARK:", styles: { fontStyle: "bold", cellWidth: 40 } },
          { content: student.teacherRemarks, styles: { fontStyle: "italic" } },
        ],
        [
          { content: "PRINCIPAL'S REMARK:", styles: { fontStyle: "bold" } },
          { content: student.principalRemarks, styles: { fontStyle: "italic" } },
        ],
        [
          { content: "DECISION:", styles: { fontStyle: "bold" } },
          { content: student.overallClassification, styles: { fontStyle: "bold", textColor: [15, 23, 42] } },
        ],
      ],
      theme: "plain",
      styles: { fontSize: 8, cellPadding: 2, lineColor: [210, 215, 225], lineWidth: 0.1 },
      margin: { left: 14, right: 14 },
    });
  });

  const arrayBuffer = doc.output("arraybuffer");
  return Buffer.from(arrayBuffer);
}
