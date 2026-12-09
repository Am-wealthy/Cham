import { jsPDF as JsPDFNamed } from "jspdf";
import jsPDFDefault from "jspdf";
import autoTable from "jspdf-autotable";
import { StudentComputed, ClassMetadata, StudentRaw, AnnualStudentResult } from "../types";
import { getOrdinal, computeAnnualClassResults } from "./gradeEngine";
import { SAMPLE_CREST_SVGS } from "../components/SchoolAuthModal";
import { getActiveSchool, getSchoolScopedData } from "./supabaseClient";
import { createSafeImage } from "./safeEvents";

// Resilient constructor resolver supporting ESM, CJS, and browser bundles
const jsPDF = typeof JsPDFNamed === "function" ? JsPDFNamed : (typeof jsPDFDefault === "function" ? jsPDFDefault : (jsPDFDefault as any)?.jsPDF || JsPDFNamed);

export interface PdfExportOptions {
  includeBroadsheet?: boolean;
  includeCards?: boolean;
  annualResultsMap?: Record<string, AnnualStudentResult>;
  rawStudents?: StudentRaw[];
  storedTerm1?: StudentRaw[];
  storedTerm2?: StudentRaw[];
}

/**
 * Robust helper to load an image source (PNG, JPEG, SVG data URL, SVG string, or web URL)
 * and rasterize it onto an HTML canvas to get a clean base64 PNG data URL that jsPDF handles smoothly.
 */
async function loadLogoAsPngDataUrl(logoSrc?: string): Promise<string | null> {
  if (!logoSrc) return null;
  // If already a base64 PNG or JPEG data URL, return directly
  if (logoSrc.startsWith("data:image/png;base64,") || logoSrc.startsWith("data:image/jpeg;base64,")) {
    return logoSrc;
  }

  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  return new Promise((resolve) => {
    try {
      const img = createSafeImage();
      img.crossOrigin = "anonymous";
      img.onload = () => {
        try {
          const canvas = document.createElement("canvas");
          canvas.width = img.naturalWidth || 200;
          canvas.height = img.naturalHeight || 200;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL("image/png"));
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => {
        resolve(null);
      };
      img.src = logoSrc;
    } catch {
      resolve(null);
    }
  });
}

export async function downloadResultsPdf(
  students: StudentComputed[],
  subjects: string[],
  metadata: ClassMetadata,
  classAverage: number,
  options: PdfExportOptions = { includeBroadsheet: true, includeCards: true }
): Promise<void> {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const activeSchool = typeof window !== "undefined" ? getActiveSchool() : null;

  // Dynamically resolve full subjects list so NO subject is omitted if present in student records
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
  if (options.rawStudents && Array.isArray(options.rawStudents)) {
    options.rawStudents.forEach((r) => {
      if (r?.scores && typeof r.scores === "object") {
        Object.keys(r.scores).forEach((s) => {
          if (s && typeof s === "string" && s.trim()) allSubjSet.add(s.trim());
        });
      }
      const rawSubjScores = (r as any)?.subjectScores;
      if (rawSubjScores && Array.isArray(rawSubjScores)) {
        rawSubjScores.forEach((ss: any) => {
          if (ss?.subject && typeof ss.subject === "string" && ss.subject.trim()) {
            allSubjSet.add(ss.subject.trim());
          }
        });
      }
    });
  }
  const resolvedSubjects = allSubjSet.size > 0 ? Array.from(allSubjSet) : subjects;
  subjects = resolvedSubjects;

  const schoolName = (metadata.schoolName || activeSchool?.schoolName || "EAGLES MIND").toUpperCase();
  const schoolAddress = (metadata.schoolAddress || activeSchool?.schoolAddress || "NO 1 KINGS AND QUEENS CLOSE AKUZOR NKPOR-AGU").toUpperCase();
  const schoolLgaState = (
    metadata.lga && metadata.state
      ? `${metadata.lga} ${metadata.state}`
      : activeSchool?.lga && activeSchool?.state
      ? `${activeSchool.lga} ${activeSchool.state}`
      : "IDEMILI NORTH L.G.A ANAMBRA STATE"
  ).toUpperCase();
  const className = metadata.className || "Class Broadsheet";
  const term = metadata.term || "Not Specified";
  const session = metadata.academicYear || "2025/2026";
  const nextResumption = metadata.nextTermResumption || "13/1/26";
  const accountDetails = metadata.accountDetails || activeSchool?.schoolContact || "Kings and Queens School. Access Bank (003743184) OR EcoBank (0872008149)";

  // Determine if this is a Third Term result
  const isThirdTerm =
    (term || "").toLowerCase().includes("3") ||
    (term || "").toLowerCase().includes("third");

  // Load School Logo: Check activeSchool.schoolLogo -> metadata.schoolLogoUrl -> default website logo
  const logoRawSrc =
    (activeSchool?.schoolLogo && activeSchool.schoolLogo.trim()) ||
    (metadata.schoolLogoUrl && metadata.schoolLogoUrl.trim()) ||
    "/assets/website_logo_square.jpg";
  const schoolLogoPng = await loadLogoAsPngDataUrl(logoRawSrc);

  // Compute or resolve Annual Results Map if Third Term
  let annualResultsMap: Record<string, AnnualStudentResult> = options.annualResultsMap || {};
  if (isThirdTerm && Object.keys(annualResultsMap).length === 0) {
    const schoolId = activeSchool?.id || "";
    const key1 = `class_term_${className}_1st_term`.toLowerCase().replace(/[^a-z0-9]/g, "_");
    const key2 = `class_term_${className}_2nd_term`.toLowerCase().replace(/[^a-z0-9]/g, "_");

    let term1Roster = options.storedTerm1;
    if (!term1Roster || term1Roster.length === 0) {
      term1Roster = schoolId ? getSchoolScopedData<StudentRaw[]>(schoolId, key1, []) : [];
      if (!term1Roster || term1Roster.length === 0) {
        try {
          const l = localStorage.getItem(`tp_${key1}`);
          if (l) term1Roster = JSON.parse(l);
        } catch {}
      }
    }

    let term2Roster = options.storedTerm2;
    if (!term2Roster || term2Roster.length === 0) {
      term2Roster = schoolId ? getSchoolScopedData<StudentRaw[]>(schoolId, key2, []) : [];
      if (!term2Roster || term2Roster.length === 0) {
        try {
          const l = localStorage.getItem(`tp_${key2}`);
          if (l) term2Roster = JSON.parse(l);
        } catch {}
      }
    }

    const rawList: StudentRaw[] = options.rawStudents && options.rawStudents.length > 0
      ? options.rawStudents
      : students.map((s) => ({
          id: s.id,
          name: s.name,
          gender: s.gender,
          scores: Object.entries(s.subjectResults).reduce(
            (acc, [subj, res]: [string, any]) => {
              acc[subj] = {
                test: Number(res?.test) || 0,
                exam: Number(res?.exam) || 0,
              };
              return acc;
            },
            {} as Record<string, { test: number; exam: number }>
          ),
        }));

    annualResultsMap = computeAnnualClassResults(rawList, students, subjects, term1Roster, term2Roster);
  }

  // Compute subject rankings across class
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

  let isFirstPage = true;

  // 1. MASTER BROADSHEET SUMMARY (LANDSCAPE ORIENTATION)
  if (options.includeBroadsheet) {
    doc.setPage(1);
    doc.deletePage(1);
    doc.addPage("a4", "landscape");
    isFirstPage = false;

    // School Crest Logo (Single Left Flanking)
    if (schoolLogoPng) {
      try {
        doc.addImage(schoolLogoPng, "PNG", 14, 6, 14, 14);
      } catch (err) {
        console.warn("Notice adding broadsheet logo:", err);
      }
    }

    // Header
    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(schoolName, 148, 11, { align: "center" });

    doc.setFontSize(8);
    doc.setFont("helvetica", "normal");
    doc.text(`${schoolAddress} • ${schoolLgaState}`, 148, 16, { align: "center" });

    // Green banner
    doc.setFillColor(18, 77, 38);
    doc.rect(14, 20, 269, 6.5, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      `OFFICIAL MASTER BROADSHEET — ${className.toUpperCase()} (${term.toUpperCase()} | ${session})`,
      148,
      24.5,
      { align: "center" }
    );

    // Broadsheet Table Headers
    const broadHeaders: string[] = ["S/N", "STUDENT NAME"];
    subjects.forEach((subj) => {
      broadHeaders.push(subj.substring(0, 10).toUpperCase());
    });
    broadHeaders.push("TOTAL", "AVG %", "POS");

    const broadRows = students.map((stu, sIdx) => {
      const row: string[] = [String(sIdx + 1), stu.name];
      subjects.forEach((subj) => {
        const res = stu.subjectResults[subj];
        row.push(res && res.total > 0 ? String(res.total) : (res && res.total === 0 ? "0" : ""));
      });
      row.push(
        stu.grandTotal > 0 ? String(stu.grandTotal) : (stu.grandTotal === 0 ? "0" : ""),
        stu.averagePercentage > 0 ? `${stu.averagePercentage}%` : "",
        stu.grandTotal > 0 ? getOrdinal(stu.classPosition) : ""
      );
      return row;
    });

    autoTable(doc, {
      startY: 29,
      head: [broadHeaders],
      body: broadRows,
      theme: "grid",
      pageBreak: "auto",
      styles: {
        fontSize: subjects.length > 8 ? (subjects.length > 12 ? 5.8 : 6.5) : 7.2,
        cellPadding: subjects.length > 8 ? 0.8 : 1.2,
        textColor: [0, 0, 0],
        lineColor: [0, 0, 0],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [240, 243, 246],
        textColor: [0, 0, 0],
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { halign: "center", cellWidth: 10 },
        1: { halign: "left", cellWidth: 45, fontStyle: "bold" },
      },
      didDrawPage: () => {
        doc.setFontSize(7);
        doc.setTextColor(100, 100, 100);
        doc.text(
          `Class Average: ${classAverage}% • Total Students: ${students.length} • Official Broad Record`,
          14,
          doc.internal.pageSize.height - 5
        );
      },
    });
  }

  // 2. INDIVIDUAL REPORT CARDS (PORTRAIT A4 - GUARANTEED 1 PAGE PER STUDENT)
  if (options.includeCards) {
    students.forEach((stu, sIdx) => {
      if (isFirstPage && sIdx === 0) {
        isFirstPage = false;
      } else {
        doc.addPage("a4", "portrait");
      }

      const pageWidth = doc.internal.pageSize.width; // 210mm
      const margin = 8; // Compact margin to guarantee 1-page fit
      const contentWidth = pageWidth - margin * 2; // 194mm

      // Top Header: Single School Logo on top-left
      const logoSize = 14;
      if (schoolLogoPng) {
        try {
          doc.addImage(schoolLogoPng, "PNG", margin, margin - 1, logoSize, logoSize);
        } catch (err) {
          console.warn("Notice adding card logo:", err);
        }
      }

      // School Name & Address (Centered between logos)
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11.5);
      doc.setTextColor(15, 23, 42);
      doc.text(schoolName, pageWidth / 2, margin + 3.5, { align: "center" });

      doc.setFontSize(7.5);
      doc.setFont("helvetica", "normal");
      doc.text(schoolAddress, pageWidth / 2, margin + 7.5, { align: "center" });

      doc.setFont("helvetica", "bold");
      doc.text(schoolLgaState, pageWidth / 2, margin + 11.5, { align: "center" });

      // Green Banner: Official Header
      const bannerY = margin + 14;
      const bannerTitle = "OFFICIAL TERMLY REPORT CARD";
      doc.setFillColor(18, 77, 38); // Dark Forest Green
      doc.rect(margin, bannerY, contentWidth, 5.2, "F");
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      doc.text(bannerTitle, pageWidth / 2, bannerY + 3.8, { align: "center" });

      // Student Bio Grid (2 Bordered Rows)
      const gridY = bannerY + 6.5;
      const rowH = 5;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.25);
      doc.setFillColor(255, 255, 255);

      // Row 1: NAME | Gender | Class
      doc.rect(margin, gridY, contentWidth, rowH);
      doc.line(margin + 90, gridY, margin + 90, gridY + rowH);
      doc.line(margin + 138, gridY, margin + 138, gridY + rowH);

      doc.setFontSize(7.5);
      doc.setTextColor(0, 0, 0);
      doc.setFont("helvetica", "bold");
      doc.text("NAME:", margin + 2, gridY + 3.5);
      doc.setFont("helvetica", "bold");
      doc.text(stu.name.toUpperCase(), margin + 16, gridY + 3.5);

      doc.text("Gender:", margin + 92, gridY + 3.5);
      doc.setFont("helvetica", "normal");
      doc.text(stu.gender === "F" ? "FEMALE" : "MALE", margin + 107, gridY + 3.5);

      doc.setFont("helvetica", "bold");
      doc.text("Class:", margin + 140, gridY + 3.5);
      doc.setFont("helvetica", "normal");
      doc.text(className, margin + 152, gridY + 3.5);

      // Row 2: Term | Session | Total score | Average | position
      const r2Y = gridY + rowH;
      doc.rect(margin, r2Y, contentWidth, rowH);
      doc.line(margin + 36, r2Y, margin + 36, r2Y + rowH);
      doc.line(margin + 75, r2Y, margin + 75, r2Y + rowH);
      doc.line(margin + 115, r2Y, margin + 115, r2Y + rowH);
      doc.line(margin + 152, r2Y, margin + 152, r2Y + rowH);

      doc.setFont("helvetica", "bold");
      doc.text("Term:", margin + 2, r2Y + 3.5);
      doc.setFont("helvetica", "normal");
      doc.text(term, margin + 12, r2Y + 3.5);

      doc.setFont("helvetica", "bold");
      doc.text("Session:", margin + 38, r2Y + 3.5);
      doc.setFont("helvetica", "normal");
      doc.text(session, margin + 53, r2Y + 3.5);

      doc.setFont("helvetica", "bold");
      doc.text("Total score:", margin + 77, r2Y + 3.5);
      doc.setFont("helvetica", "normal");
      doc.text(String(stu.grandTotal), margin + 98, r2Y + 3.5);

      doc.setFont("helvetica", "bold");
      doc.text("Average:", margin + 117, r2Y + 3.5);
      doc.setFont("helvetica", "normal");
      doc.text(`${stu.averagePercentage}%`, margin + 133, r2Y + 3.5);

      doc.setFont("helvetica", "bold");
      doc.text("Position:", margin + 154, r2Y + 3.5);
      doc.setFont("helvetica", "bold");
      doc.text(getOrdinal(stu.classPosition), margin + 170, r2Y + 3.5);

      // If Third Term: Render compact 3rd Term Examination Results + Annual Cumulative Record
      const annual = annualResultsMap[stu.id];

      if (isThirdTerm) {
        // Table 1: 3rd Term Examination & Continuous Assessment (Exact match with official report card screenshot)
        const subTableHead = [
          [
            { content: "Subjects", rowSpan: 2, styles: { halign: "left" as const, valign: "middle" as const } },
            { content: "Continous Assessment", colSpan: 4, styles: { halign: "center" as const } },
            { content: "C / A", styles: { halign: "center" as const } },
            { content: "Exam", styles: { halign: "center" as const } },
            { content: "Total", styles: { halign: "center" as const, fontStyle: "bold" as const } },
            { content: "Position", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
            { content: "Grade", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
            { content: "Remark", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
          ],
          [
            { content: "5", styles: { halign: "center" as const } },
            { content: "10", styles: { halign: "center" as const } },
            { content: "15", styles: { halign: "center" as const } },
            { content: "10", styles: { halign: "center" as const } },
            { content: "40", styles: { halign: "center" as const } },
            { content: "60", styles: { halign: "center" as const } },
            { content: "100", styles: { halign: "center" as const, fontStyle: "bold" as const } },
          ],
        ];

        const subTableBody = subjects.map((subj, idx) => {
          const res = stu.subjectResults[subj];
          const hasScore = res !== undefined;
          const isOffered = hasScore && (res.total > 0 || res.test > 0 || res.exam > 0);

          let ca5 = "";
          let ca10 = "";
          let ca15 = "";
          let ca10b = "";

          if (isOffered && res.test > 0) {
            if (res.test >= 40) {
              ca5 = "5";
              ca10 = "10";
              ca15 = "15";
              ca10b = "10";
            } else {
              const c1 = Math.round((res.test * 5) / 40);
              const c2 = Math.round((res.test * 10) / 40);
              const c3 = Math.round((res.test * 15) / 40);
              const c4 = Math.max(0, res.test - (c1 + c2 + c3));
              ca5 = c1 > 0 ? String(c1) : "";
              ca10 = c2 > 0 ? String(c2) : "";
              ca15 = c3 > 0 ? String(c3) : "";
              ca10b = c4 > 0 ? String(c4) : "";
            }
          }

          let grade = "";
          let remark = "";
          let pos = "";

          if (isOffered && res.total > 0) {
            if (res.total >= 70) {
              grade = "A";
              remark = "Distinction";
            } else if (res.total >= 55) {
              grade = "C";
              remark = "Credit";
            } else if (res.total >= 40) {
              grade = "P";
              remark = "Pass";
            } else {
              grade = "F";
              remark = "Fail";
            }
            pos = subjectPositionsMap[subj]?.[stu.id] || "1st";
          }

          return [
            `${idx + 1}. ${subj}`,
            ca5,
            ca10,
            ca15,
            ca10b,
            res && res.test > 0 ? String(res.test) : "",
            res && res.exam > 0 ? String(res.exam) : "",
            res && res.total > 0 ? String(res.total) : "",
            pos,
            grade,
            remark,
          ];
        });

        autoTable(doc, {
          startY: r2Y + rowH + 1.5,
          head: subTableHead as any,
          body: subTableBody,
          theme: "grid",
          pageBreak: "avoid",
          styles: {
            fontSize: subjects.length > 11 ? 5.8 : 6.4,
            cellPadding: 0.7,
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.2,
          },
          headStyles: {
            fillColor: [240, 244, 248],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            halign: "center",
          },
          columnStyles: {
            0: { cellWidth: 50, fontStyle: "bold" },
            1: { halign: "center", cellWidth: 10 },
            2: { halign: "center", cellWidth: 10 },
            3: { halign: "center", cellWidth: 10 },
            4: { halign: "center", cellWidth: 10 },
            5: { halign: "center", cellWidth: 14, fontStyle: "bold" },
            6: { halign: "center", cellWidth: 14, fontStyle: "bold" },
            7: { halign: "center", cellWidth: 16, fontStyle: "bold" },
            8: { halign: "center", cellWidth: 16 },
            9: { halign: "center", cellWidth: 14, fontStyle: "bold" },
            10: { halign: "center", cellWidth: 30 },
          },
          margin: { left: margin, right: margin },
        });

        // -------------------------------------------------------------
        // TERMLY DETAILS: Key to Grades, Affective Traits, Remarks Box
        // -------------------------------------------------------------
        let currentY = (doc as any).lastAutoTable.finalY + 1.8;

        // Key to Grades line
        doc.setFontSize(6.5);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0, 0, 0);
        doc.text(
          "Key to Grades: A.(Distinction) = 70% & above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F.(Fail) = Below 40%",
          margin,
          currentY + 2.5
        );

        // Affective & Psychomotor Grid (Compact 2 rows x 8 cols)
        const affectY = currentY + 4.2;
        const colW = contentWidth / 8;
        const affectRowH = 4.0;

        const punctuality = stu.behaviorTraits?.punctuality || 4;
        const attendance = 5;
        const neatness = stu.behaviorTraits?.neatness || 3;
        const selfControl = Math.min(5, Math.max(3, Math.round(stu.averagePercentage / 22))) || 4;
        const obedience = Math.min(5, Math.max(3, Math.round(stu.averagePercentage / 20))) || 4;
        const politeness = 5;
        const attentiveness = stu.behaviorTraits?.attentiveness || 3;
        const publicSpeaking = stu.behaviorTraits?.leadership || 4;

        doc.setDrawColor(0, 0, 0);
        doc.setLineWidth(0.2);
        doc.rect(margin, affectY, contentWidth, affectRowH * 2);
        doc.line(margin, affectY + affectRowH, margin + contentWidth, affectY + affectRowH);

        for (let i = 1; i < 8; i++) {
          doc.line(margin + i * colW, affectY, margin + i * colW, affectY + affectRowH * 2);
        }

        doc.setFontSize(6.2);
        doc.setFont("helvetica", "normal");
        doc.text("1. Punctuality", margin + 1, affectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(punctuality), margin + colW + colW / 2, affectY + 2.9, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("3. Neatness", margin + colW * 2 + 1, affectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(neatness), margin + colW * 3 + colW / 2, affectY + 2.9, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("5. Obedience", margin + colW * 4 + 1, affectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(obedience), margin + colW * 5 + colW / 2, affectY + 2.9, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("7. Attentive...", margin + colW * 6 + 1, affectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(attentiveness), margin + colW * 7 + colW / 2, affectY + 2.9, { align: "center" });

        const r2AffectY = affectY + affectRowH;
        doc.setFont("helvetica", "normal");
        doc.text("2. Attendance", margin + 1, r2AffectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(attendance), margin + colW + colW / 2, r2AffectY + 2.9, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("4. Self Control", margin + colW * 2 + 1, r2AffectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(selfControl), margin + colW * 3 + colW / 2, r2AffectY + 2.9, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("6. Politeness", margin + colW * 4 + 1, r2AffectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(politeness), margin + colW * 5 + colW / 2, r2AffectY + 2.9, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("8. Speaking", margin + colW * 6 + 1, r2AffectY + 2.9);
        doc.setFont("helvetica", "bold");
        doc.text(String(publicSpeaking), margin + colW * 7 + colW / 2, r2AffectY + 2.9, { align: "center" });

        // Remarks & Account Box (3 compact bordered rows matching screenshot)
        const remarksY = r2AffectY + affectRowH + 1.6;
        const remarkH = 4.5;
        doc.rect(margin, remarksY, contentWidth, remarkH * 3);
        doc.line(margin, remarksY + remarkH, margin + contentWidth, remarksY + remarkH);
        doc.line(margin, remarksY + remarkH * 2, margin + contentWidth, remarksY + remarkH * 2);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(6.5);
        doc.text("Form Teachers Comment:", margin + 1.5, remarksY + 3.2);
        doc.setFont("helvetica", "normal");
        const teacherText = (
          stu.teacherRemarks ||
          "Fair performance, but capable of much better. Recommended for supervised holiday tutorials and regular revision."
        ).substring(0, 115);
        doc.text(teacherText, margin + 42, remarksY + 3.2);

        doc.setFont("helvetica", "bold");
        doc.text("Principal's Comment:", margin + 1.5, remarksY + remarkH + 3.2);
        doc.setFont("helvetica", "normal");
        const princText = (
          stu.principalRemarks ||
          "Advised to attend mandatory academic support sessions. Improvement needed to maintain grade standing."
        ).substring(0, 115);
        doc.text(princText, margin + 42, remarksY + remarkH + 3.2);

        doc.setFont("helvetica", "bold");
        doc.text("Account Details:", margin + 1.5, remarksY + remarkH * 2 + 3.2);
        doc.setFont("helvetica", "normal");
        const accountDetailsText = (metadata.accountDetails || `${schoolName} Official School Account`).substring(0, 120);
        doc.text(accountDetailsText, margin + 42, remarksY + remarkH * 2 + 3.2);

        // -------------------------------------------------------------
        // FOUR-LINE SPACE BEFORE ANNUAL RESULT (User explicit requirement)
        // -------------------------------------------------------------
        const spacerStartY = remarksY + remarkH * 3 + 2;
        const fourLineSpaceHeight = 8.8; // 4 lines blank space (~2.2mm each)

        // Draw 4 subtle blank line guides
        doc.setDrawColor(215, 220, 226);
        doc.setLineWidth(0.12);
        const lineGap = fourLineSpaceHeight / 4;
        for (let l = 1; l <= 4; l++) {
          const ly = spacerStartY + l * lineGap;
          doc.line(margin, ly, margin + contentWidth, ly);
        }

        let nextSectionY = spacerStartY + fourLineSpaceHeight + 2.5;

        // -------------------------------------------------------------
        // CUMULATIVE ANNUAL RESULT (Placed after 4-line space)
        // -------------------------------------------------------------
        if (annual && annual.hasAnnualResult) {
          // Section header banner
          doc.setFillColor(235, 243, 238);
          doc.rect(margin, nextSectionY, contentWidth, 4.5, "F");
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.5);
          doc.setTextColor(18, 77, 38);
          doc.text("CUMULATIVE ANNUAL SESSION RECORD (1st, 2nd & 3rd Terms Verified)", pageWidth / 2, nextSectionY + 3.2, { align: "center" });

          const annualTableHead = [
            [
              { content: "Annual Subjects", styles: { halign: "left" as const, fontStyle: "bold" as const } },
              { content: "1st Term (100)", styles: { halign: "center" as const } },
              { content: "2nd Term (100)", styles: { halign: "center" as const } },
              { content: "3rd Term (100)", styles: { halign: "center" as const } },
              { content: "Total (300)", styles: { halign: "center" as const, fontStyle: "bold" as const } },
              { content: "Avg (100)", styles: { halign: "center" as const, fontStyle: "bold" as const } },
              { content: "Grade", styles: { halign: "center" as const } },
              { content: "Remark", styles: { halign: "center" as const } },
            ],
          ];

          const annualTableBody = annual.annualSubjects.map((as, aIdx) => [
            `${aIdx + 1}. ${as.subject}`,
            as.term1Score > 0 ? String(as.term1Score) : "",
            as.term2Score > 0 ? String(as.term2Score) : "",
            as.term3Score > 0 ? String(as.term3Score) : "",
            as.totalScore300 > 0 ? String(as.totalScore300) : "",
            as.average100 > 0 ? String(as.average100) : "",
            as.totalScore300 > 0 ? as.grade : "",
            as.totalScore300 > 0 ? as.remark : "",
          ]);

          autoTable(doc, {
            startY: nextSectionY + 5,
            head: annualTableHead as any,
            body: annualTableBody,
            theme: "grid",
            pageBreak: "avoid",
            styles: {
              fontSize: subjects.length > 11 ? 5.8 : 6.4,
              cellPadding: 0.6,
              textColor: [0, 0, 0],
              lineColor: [0, 0, 0],
              lineWidth: 0.2,
            },
            headStyles: {
              fillColor: [238, 242, 246],
              textColor: [0, 0, 0],
              fontStyle: "bold",
              halign: "center",
            },
            columnStyles: {
              0: { cellWidth: 52, fontStyle: "bold" },
              1: { halign: "center", cellWidth: 20 },
              2: { halign: "center", cellWidth: 20 },
              3: { halign: "center", cellWidth: 20 },
              4: { halign: "center", cellWidth: 22, fontStyle: "bold" },
              5: { halign: "center", cellWidth: 20, fontStyle: "bold" },
              6: { halign: "center", cellWidth: 16 },
              7: { halign: "center", cellWidth: 24 },
            },
            margin: { left: margin, right: margin },
          });

          // Annual Summary Bar
          const annSummaryY = (doc as any).lastAutoTable.finalY + 1.5;
          doc.setFillColor(242, 247, 242);
          doc.setDrawColor(18, 77, 38);
          doc.setLineWidth(0.3);
          doc.rect(margin, annSummaryY, contentWidth, 4.8, "FD");

          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.2);
          doc.setTextColor(18, 77, 38);
          const summaryStr = `Annual Total: ${annual.annualGrandTotal} / ${annual.annualSubjects.length * 300}   •   Annual Average: ${annual.annualAverage}%   •   Annual Position: ${getOrdinal(annual.annualPosition)}   •   Status: ${annual.promotionStatus}`;
          doc.text(summaryStr, pageWidth / 2, annSummaryY + 3.3, { align: "center" });

        } else {
          // Certified notice for student evaluated strictly on 3rd term (transfer / missing 1st or 2nd term)
          doc.setFillColor(254, 243, 199); // Amber tint
          doc.setDrawColor(217, 119, 6);
          doc.setLineWidth(0.3);
          doc.rect(margin, nextSectionY, contentWidth, 7.5, "FD");

          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.2);
          doc.setTextColor(146, 64, 14);
          doc.text("3RD TERM ONLY • NO ANNUAL CUMULATIVE RESULT", pageWidth / 2, nextSectionY + 3.0, { align: "center" });

          doc.setFont("helvetica", "normal");
          doc.setFontSize(6.6);
          doc.setTextColor(69, 26, 3);
          const missingMsg = `Student was not enrolled across 1st, 2nd, and 3rd terms (Missing: ${annual?.missingTerms?.join(" & ") || "earlier term records"}). Evaluated strictly on 3rd Term Examination results above.`;
          doc.text(missingMsg, pageWidth / 2, nextSectionY + 5.8, { align: "center" });
        }

      } else {
        // STANDARD 1ST OR 2ND TERM REPORT CARD
        const subTableHead = [
          [
            { content: "Subjects", rowSpan: 2, styles: { halign: "left" as const, valign: "middle" as const } },
            { content: "Continous Assessment", colSpan: 4, styles: { halign: "center" as const } },
            { content: "C / A", styles: { halign: "center" as const } },
            { content: "Exam", styles: { halign: "center" as const } },
            { content: "Total", styles: { halign: "center" as const, fontStyle: "bold" as const } },
            { content: "Position", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
            { content: "Grade", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
            { content: "Remark", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
          ],
          [
            { content: "5", styles: { halign: "center" as const } },
            { content: "10", styles: { halign: "center" as const } },
            { content: "15", styles: { halign: "center" as const } },
            { content: "10", styles: { halign: "center" as const } },
            { content: "40", styles: { halign: "center" as const } },
            { content: "60", styles: { halign: "center" as const } },
            { content: "100", styles: { halign: "center" as const, fontStyle: "bold" as const } },
          ],
        ];

        const subTableBody = subjects.map((subj, idx) => {
          const res = stu.subjectResults[subj];
          const hasScore = res !== undefined;
          const isOffered = hasScore && (res.total > 0 || res.test > 0 || res.exam > 0);
          const isExplicitZero = hasScore && res.total === 0 && res.test === 0 && res.exam === 0;

          let ca5 = "";
          let ca10 = "";
          let ca15 = "";
          let ca10b = "";

          if (isOffered && res.test > 0) {
            if (res.test >= 40) {
              ca5 = "5";
              ca10 = "10";
              ca15 = "15";
              ca10b = "10";
            } else {
              const c1 = Math.round((res.test * 5) / 40);
              const c2 = Math.round((res.test * 10) / 40);
              const c3 = Math.round((res.test * 15) / 40);
              const c4 = Math.max(0, res.test - (c1 + c2 + c3));
              ca5 = c1 > 0 ? String(c1) : "";
              ca10 = c2 > 0 ? String(c2) : "";
              ca15 = c3 > 0 ? String(c3) : "";
              ca10b = c4 > 0 ? String(c4) : "";
            }
          }

          let grade = "";
          let remark = "";
          let pos = "";

          if (isOffered && res.total > 0) {
            if (res.total >= 70) {
              grade = "A";
              remark = "Distinction";
            } else if (res.total >= 55) {
              grade = "C";
              remark = "Credit";
            } else if (res.total >= 40) {
              grade = "P";
              remark = "Pass";
            } else {
              grade = "F";
              remark = "Fail";
            }
            pos = subjectPositionsMap[subj]?.[stu.id] || "1st";
          }

          return [
            `${idx + 1}. ${subj}`,
            ca5,
            ca10,
            ca15,
            ca10b,
            res && res.test > 0 ? String(res.test) : "",
            res && res.exam > 0 ? String(res.exam) : "",
            res && res.total > 0 ? String(res.total) : "",
            res && res.total > 0 ? pos : "",
            res && res.total > 0 ? grade : "",
            res && res.total > 0 ? remark : "",
          ];
        });

        autoTable(doc, {
          startY: r2Y + rowH + 2,
          head: subTableHead as any,
          body: subTableBody,
          theme: "grid",
          pageBreak: "avoid",
          styles: {
            fontSize: 7.2,
            cellPadding: 1.0,
            textColor: [0, 0, 0],
            lineColor: [0, 0, 0],
            lineWidth: 0.25,
          },
          headStyles: {
            fillColor: [248, 250, 252],
            textColor: [0, 0, 0],
            fontStyle: "bold",
            lineWidth: 0.25,
          },
          columnStyles: {
            0: { cellWidth: 50, fontStyle: "bold" },
            1: { halign: "center", cellWidth: 9 },
            2: { halign: "center", cellWidth: 9 },
            3: { halign: "center", cellWidth: 9 },
            4: { halign: "center", cellWidth: 9 },
            5: { halign: "center", cellWidth: 12 },
            6: { halign: "center", cellWidth: 12 },
            7: { halign: "center", cellWidth: 14, fontStyle: "bold" },
            8: { halign: "center", cellWidth: 16 },
            9: { halign: "center", cellWidth: 14, fontStyle: "bold" },
            10: { halign: "center", cellWidth: 26 },
          },
          margin: { left: margin, right: margin },
        });

        const afterTableY = (doc as any).lastAutoTable.finalY + 2.5;

        // Key to Grades line
        doc.setFontSize(7.2);
        doc.setFont("helvetica", "bold");
        doc.setTextColor(0, 0, 0);
        doc.text(
          "Key to Grades: A.(Distinction) = 70% & above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F.(Fail) = Below 40%",
          margin,
          afterTableY
        );

        // Affective & Psychomotor Grid (2 rows x 8 cols)
        const affectY = afterTableY + 2.5;
        const colW = contentWidth / 8;
        const affectRowH = 5.0;

        const punctuality = stu.behaviorTraits?.punctuality || 4;
        const attendance = 5;
        const neatness = stu.behaviorTraits?.neatness || 3;
        const selfControl = Math.min(5, Math.max(3, Math.round(stu.averagePercentage / 22))) || 4;
        const obedience = Math.min(5, Math.max(3, Math.round(stu.averagePercentage / 20))) || 4;
        const politeness = 5;
        const attentiveness = stu.behaviorTraits?.attentiveness || 3;
        const publicSpeaking = stu.behaviorTraits?.leadership || 4;

        doc.rect(margin, affectY, contentWidth, affectRowH * 2);
        doc.line(margin, affectY + affectRowH, margin + contentWidth, affectY + affectRowH);

        for (let i = 1; i < 8; i++) {
          doc.line(margin + i * colW, affectY, margin + i * colW, affectY + affectRowH * 2);
        }

        doc.setFontSize(6.8);
        doc.setFont("helvetica", "normal");
        doc.text("1. Punctuality", margin + 1.5, affectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(punctuality), margin + colW + colW / 2, affectY + 3.5, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("3. Neatness", margin + colW * 2 + 1.5, affectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(neatness), margin + colW * 3 + colW / 2, affectY + 3.5, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("5. Obedience", margin + colW * 4 + 1.5, affectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(obedience), margin + colW * 5 + colW / 2, affectY + 3.5, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("7. Attentive...", margin + colW * 6 + 1.5, affectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(attentiveness), margin + colW * 7 + colW / 2, affectY + 3.5, { align: "center" });

        const r2AffectY = affectY + affectRowH;
        doc.setFont("helvetica", "normal");
        doc.text("2. Attendance", margin + 1.5, r2AffectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(attendance), margin + colW + colW / 2, r2AffectY + 3.5, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("4. Self Control", margin + colW * 2 + 1.5, r2AffectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(selfControl), margin + colW * 3 + colW / 2, r2AffectY + 3.5, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("6. Politeness", margin + colW * 4 + 1.5, r2AffectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(politeness), margin + colW * 5 + colW / 2, r2AffectY + 3.5, { align: "center" });

        doc.setFont("helvetica", "normal");
        doc.text("8. Speaking", margin + colW * 6 + 1.5, r2AffectY + 3.5);
        doc.setFont("helvetica", "bold");
        doc.text(String(publicSpeaking), margin + colW * 7 + colW / 2, r2AffectY + 3.5, { align: "center" });

        // Remarks & Bank details (3 bordered rows)
        const remarksY = r2AffectY + affectRowH + 2.5;
        const remarkH = 6;
        doc.rect(margin, remarksY, contentWidth, remarkH * 3);
        doc.line(margin, remarksY + remarkH, margin + contentWidth, remarksY + remarkH);
        doc.line(margin, remarksY + remarkH * 2, margin + contentWidth, remarksY + remarkH * 2);

        doc.setFont("helvetica", "bold");
        doc.setFontSize(7.2);
        doc.text("Form Teachers Comment:", margin + 2, remarksY + 4.0);
        doc.setFont("helvetica", "normal");
        const teacherText = (
          stu.teacherRemarks ||
          "Satisfactory work. More diligence and structured study time in quantitative subjects will elevate performance next term."
        ).substring(0, 115);
        doc.text(teacherText, margin + 45, remarksY + 4.0);

        doc.setFont("helvetica", "bold");
        doc.text("Principal's Comment:", margin + 2, remarksY + remarkH + 4.0);
        doc.setFont("helvetica", "normal");
        const princText = (
          stu.principalRemarks ||
          "Promoted with advice to redouble efforts, particularly in core examination subjects."
        ).substring(0, 115);
        doc.text(princText, margin + 45, remarksY + remarkH + 4.0);

        doc.setFont("helvetica", "bold");
        doc.text("Account Details:", margin + 2, remarksY + remarkH * 2 + 4.0);
        doc.setFont("helvetica", "normal");
        doc.text(accountDetails.substring(0, 115), margin + 35, remarksY + remarkH * 2 + 4.0);
      }
    });
  }

  // Generate file name
  const sanitizedClassName = (className || "Class_Broadsheet")
    .replace(/[^a-zA-Z0-9_-]/g, "_");
  const fileName = `${sanitizedClassName}_Official_Results.pdf`;

  // Direct download to browser
  doc.save(fileName);
}
