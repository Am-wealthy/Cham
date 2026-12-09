import React, { useState, useEffect, useMemo } from "react";
import {
  FileSpreadsheet,
  Plus,
  Download,
  Copy,
  Check,
  Award,
  HelpCircle,
  Calculator,
  Trash2,
  TrendingUp,
  Sparkles,
  ExternalLink,
  Loader2,
  X,
  Table,
  BarChart3,
  Send,
  Mail,
  History,
  HardDrive,
  Folder,
  FolderCheck,
  FileText,
  Printer,
  Calendar,
  Edit3,
  Save,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
} from "lucide-react";
import { StudentRaw, StudentComputed, ClassMetadata, TeacherSyncLog } from "../types";
import { getOrdinal, getGradeInfo } from "../utils/gradeEngine";
import { findScoreForSubject } from "../utils/tabularScoreParser";
import { downloadResultsPdf } from "../utils/pdfExportService";
import { safeLocalStorage } from "../utils/safeStorage";
import {
  requestGoogleAccessToken,
  exportToGoogleSheet,
  extractSpreadsheetId,
  getStoredAccessToken,
} from "../utils/googleSheetsService";
import {
  getActiveSchool,
  saveTeacherSyncLog,
  getTeacherSyncLogs,
  updateSchoolGoogleDriveFolder,
  updateSchoolAdminSheetUrl,
} from "../utils/supabaseClient";
import { AdminSheetConnector } from "./AdminSheetConnector";
import { GoogleSignInButton } from "./GoogleSignInButton";
import { isPaymentCompleted } from "../utils/paymentSecurity";
import { PaymentBlockedGate } from "./PaymentBlockedGate";
import { safeDispatchEvent } from "../utils/safeEvents";

interface DynamicSheetMatrixProps {
  students: StudentRaw[];
  subjects: string[];
  computedStudents: StudentComputed[];
  metadata: ClassMetadata;
  classAverage: number;
  subjectAverages: Record<string, number>;
  subjectHighest: Record<string, number>;
  onUpdateScore: (studentId: string, subject: string, type: "test" | "exam", value: number) => void;
  onBatchUpdateScores?: (
    updates: Array<{
      studentId: string;
      subject: string;
      type: "test" | "exam";
      val: number;
    }>
  ) => void;
  onUpdateStudentName: (studentId: string, newName: string) => void;
  onAddSubject: (subjectName: string) => void;
  onRemoveSubject: (subjectName: string) => void;
  onAddStudent: () => void;
  onRemoveStudent: (studentId: string) => void;
  onNavigateToReportCards: (studentId?: string) => void;
  adminSheetUrl?: string;
  onAdminSheetUrlChange?: (url: string) => void;
  onImportStudents?: (importedStudents: StudentRaw[], importedSubjects?: string[]) => void;
  onUpdateMetadata?: (updater: (prev: ClassMetadata) => ClassMetadata) => void;
  isTeacherSession?: boolean;
  onOpenPaymentModal?: () => void;
  hasPaidSubscription?: boolean;
  onSwitchTerm?: (term: "1st Term" | "2nd Term" | "3rd Term") => void;
  isActive?: boolean;
}

export const DynamicSheetMatrix: React.FC<DynamicSheetMatrixProps> = ({
  students,
  subjects,
  computedStudents,
  metadata,
  classAverage,
  subjectAverages,
  subjectHighest,
  onUpdateScore,
  onBatchUpdateScores,
  onUpdateStudentName,
  onAddSubject,
  onRemoveSubject,
  onAddStudent,
  onRemoveStudent,
  onNavigateToReportCards,
  adminSheetUrl,
  onAdminSheetUrlChange,
  onImportStudents,
  onUpdateMetadata,
  isTeacherSession,
  onOpenPaymentModal,
  hasPaidSubscription,
  onSwitchTerm,
  isActive = true,
}) => {
  // STRICT PAYMENT GATE CHECK: If user has not paid, conditionally show PaymentBlockedGate while preserving all hooks
  const isPaid = Boolean(hasPaidSubscription || isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term));

  useEffect(() => {
    if (isActive && !isPaid && onOpenPaymentModal) {
      onOpenPaymentModal();
    }
  }, [isActive, isPaid, onOpenPaymentModal]);

  // Navigation Tabs to organize jam-packed content into clean, focused sections
  type MatrixTab = "broadsheet" | "admin_sync" | "analytics";
  const [activeMatrixTab, setActiveMatrixTab] = useState<MatrixTab>("broadsheet");

  const [internalAdminSheetUrl, setInternalAdminSheetUrl] = useState<string>(() => {
    try {
      return safeLocalStorage.getItem("admin_google_sheet_url") || "";
    } catch {
      return "";
    }
  });

  const effectiveAdminUrl = adminSheetUrl ?? internalAdminSheetUrl;
  const handleAdminUrlChange = (newUrl: string) => {
    if (onAdminSheetUrlChange) {
      onAdminSheetUrlChange(newUrl);
    } else {
      setInternalAdminSheetUrl(newUrl);
      try {
        safeLocalStorage.setItem("admin_google_sheet_url", newUrl);
      } catch {}
    }
  };

  const [selectedCell, setSelectedCell] = useState<{
    coord: string;
    studentName: string;
    label: string;
    formula: string;
    value: string | number;
  }>({
    coord: "E2",
    studentName: students[0]?.name || "Student",
    label: "Subject Total Formula",
    formula: "=C2+D2",
    value: computedStudents[0]?.subjectResults[subjects[0]]?.total || 0,
  });

  const [copied, setCopied] = useState(false);
  const [newSubjectInput, setNewSubjectInput] = useState("");
  const [showAddSubjectModal, setShowAddSubjectModal] = useState(false);
  const [showMatrixHintPill, setShowMatrixHintPill] = useState(true);

  const getGradePillClass = (grade?: string) => {
    const g = (grade || "").toUpperCase();
    if (g === "A1" || g === "B2") {
      return "bg-emerald-500/15 text-emerald-300 border-emerald-500/30";
    }
    if (g === "B3" || g === "C4" || g === "C5" || g === "C6") {
      return "bg-sky-500/15 text-sky-300 border-sky-500/25";
    }
    if (g === "D7" || g === "E8") {
      return "bg-amber-500/15 text-amber-300 border-amber-500/30";
    }
    if (g === "F9") {
      return "bg-rose-500/15 text-rose-300 border-rose-500/30";
    }
    return "bg-slate-800/80 text-slate-300 border-white/[0.08]";
  };

  // Draft Multi-Number Edits (allows editing 1, 2, 10+ numbers freely without per-cell popups)
  // Key format: `${studentId}__${subject}__${type}`
  const [draftScores, setDraftScores] = useState<Record<string, string>>({});

  // Real-time calculation of unsaved modified score cells
  const changedEntries = useMemo(() => {
    const list: Array<{
      studentId: string;
      studentName: string;
      subject: string;
      type: "test" | "exam";
      val: number;
      originalVal: number;
      rawText: string;
    }> = [];

    Object.entries(draftScores).forEach(([key, rawVal]) => {
      const parts = key.split("__");
      if (parts.length !== 3) return;
      const [studentId, subject, typeStr] = parts;
      const type = typeStr as "test" | "exam";
      const stu = students.find((s) => s.id === studentId);
      if (!stu) return;

      const originalScore = stu.scores[subject] || { test: 0, exam: 0 };
      const originalVal = type === "test" ? originalScore.test : originalScore.exam;
      const maxVal = type === "test" ? 40 : 60;

      const valString = String(rawVal ?? "");
      const parsed = parseInt(valString, 10);
      const cleanVal = isNaN(parsed) ? 0 : Math.min(maxVal, Math.max(0, parsed));

      // Consider modified if parsed clean value differs from original stored score
      if (cleanVal !== originalVal) {
        list.push({
          studentId,
          studentName: stu.name,
          subject,
          type,
          val: cleanVal,
          originalVal,
          rawText: valString,
        });
      }
    });

    return list;
  }, [draftScores, students]);

  // Document AI Form Parser low confidence counter (< 85% confidence score - REVIEW_REQUIRED)
  const lowConfidenceCount = useMemo(() => {
    let count = 0;
    students.forEach((stu) => {
      // Check student name confidence (< 85%)
      if (
        stu.nameLowConfidence ||
        stu.nameReviewRequired ||
        (stu.nameConfidence !== undefined && stu.nameConfidence < 0.85)
      ) {
        count++;
      }

      subjects.forEach((subj) => {
        const testKey = `${stu.id}__${subj}__test`;
        const examKey = `${stu.id}__${subj}__exam`;
        const isTestModified = draftScores[testKey] !== undefined;
        const isExamModified = draftScores[examKey] !== undefined;

        if (
          !isTestModified &&
          (stu.lowConfidenceFlags?.[subj]?.test ||
            (stu.scoreConfidence?.[subj]?.test !== undefined && stu.scoreConfidence[subj].test < 0.85))
        ) {
          count++;
        }
        if (
          !isExamModified &&
          (stu.lowConfidenceFlags?.[subj]?.exam ||
            (stu.scoreConfidence?.[subj]?.exam !== undefined && stu.scoreConfidence[subj].exam < 0.85))
        ) {
          count++;
        }
      });
    });
    return count;
  }, [students, subjects, draftScores]);

  const [recalcToast, setRecalcToast] = useState<{
    studentName: string;
    subject: string;
    test: number;
    exam: number;
    total: number;
    grade: string;
    remarks: string;
  } | null>(null);

  useEffect(() => {
    if (recalcToast) {
      const timer = setTimeout(() => setRecalcToast(null), 4500);
      return () => clearTimeout(timer);
    }
  }, [recalcToast]);

  const handleSaveAllDraftScores = () => {
    if (changedEntries.length === 0) return;

    if (onBatchUpdateScores) {
      onBatchUpdateScores(changedEntries);
    } else {
      changedEntries.forEach((entry) => {
        onUpdateScore(entry.studentId, entry.subject, entry.type, entry.val);
      });
    }

    const count = changedEntries.length;
    setDraftScores({});

    setRecalcToast({
      studentName: `${count} score${count === 1 ? "" : "s"} saved`,
      subject: "Class Broadsheet",
      test: 0,
      exam: 0,
      total: 0,
      grade: "Recalculated",
      remarks: "All student totals, positions & class ranks updated",
    });
  };

  const handleDiscardAllDraftScores = () => {
    setDraftScores({});
  };

  // Academic Term Switch Handler
  const handleTermToggle = (term: "1st Term" | "2nd Term" | "3rd Term") => {
    if (onSwitchTerm) {
      onSwitchTerm(term);
    } else if (onUpdateMetadata) {
      onUpdateMetadata((prev) => ({ ...prev, term }));
    }
  };

  // Google Sheets Export States
  const [isExportingToSheets, setIsExportingToSheets] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [googleSheetResult, setGoogleSheetResult] = useState<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    sheetTitle?: string;
    sharedWithEmail?: string;
    emailShareSuccess?: boolean;
    folderId?: string;
    folderUrl?: string;
    folderName?: string;
    individualSheets?: Array<{
      studentId: string;
      studentName: string;
      spreadsheetId: string;
      spreadsheetUrl: string;
      title: string;
    }>;
  } | null>(null);
  const [showIndividualSheetsModal, setShowIndividualSheetsModal] = useState<boolean>(false);
  const [sheetsSyncError, setSheetsSyncError] = useState<string | null>(null);
  const [inlineSheetInput, setInlineSheetInput] = useState<string>("");
  const [isSavingInlineSheet, setIsSavingInlineSheet] = useState<boolean>(false);

  // Sync Logs Modal State & Audit History
  const [showSyncLogsModal, setShowSyncLogsModal] = useState<boolean>(false);
  const [syncLogs, setSyncLogs] = useState<TeacherSyncLog[]>([]);
  const [isLoadingSyncLogs, setIsLoadingSyncLogs] = useState<boolean>(false);

  const fetchSyncLogs = async () => {
    setIsLoadingSyncLogs(true);
    try {
      const activeSchool = getActiveSchool();
      const schoolId = activeSchool?.id || "default_school";
      const teacherName = metadata.teacherName || "";
      const logs = await getTeacherSyncLogs(schoolId, teacherName);
      setSyncLogs(logs);
    } catch (err) {
      console.warn("Failed to fetch teacher sync logs:", err);
    } finally {
      setIsLoadingSyncLogs(false);
    }
  };

  useEffect(() => {
    fetchSyncLogs();
  }, [metadata.teacherName, metadata.className]);

  // Handle direct Google Sheets API Export (to Admin Sheet if linked, or school Google Drive folder)
  const handleExportToLiveGoogleSheet = async (overrideSpreadsheetId?: string) => {
    // STRICT PAYMENT ENFORCEMENT: Payment through Squad gateway is required. No bypass allowed!
    if (!hasPaidSubscription) {
      if (onOpenPaymentModal) {
        onOpenPaymentModal();
      } else {
        alert("Payment is strictly required before synchronizing Google Sheets. Please subscribe to continue.");
      }
      return;
    }

    setIsExportingToSheets(true);
    setSheetsSyncError(null);
    try {
      const activeSchool = getActiveSchool();
      const token = await requestGoogleAccessToken(false);
      const isEmailMode = metadata.adminDestinationType === "admin_email";
      const targetId = overrideSpreadsheetId || (!isEmailMode ? extractSpreadsheetId(effectiveAdminUrl) || undefined : undefined);
      const adminEmail = isEmailMode ? metadata.adminEmail?.trim() : undefined;
      const targetFolderId =
        activeSchool?.googleDriveFolderId ||
        activeSchool?.google_drive_folder_id ||
        metadata.googleDriveFolderId ||
        metadata.google_drive_folder_id;

      const result = await exportToGoogleSheet({
        metadata,
        students,
        subjects,
        computedStudents,
        token,
        targetSpreadsheetId: targetId,
        adminEmail,
        googleDriveFolderId: targetFolderId,
      });
      setGoogleSheetResult(result);

      // Persist to database (TeacherGrades / SyncLogs) with generated_sheet_url and folder info
      try {
        const schoolId = activeSchool?.id || "default_school";
        const teacherName = metadata.teacherName || "Teacher";

        await saveTeacherSyncLog({
          id: `sync_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`,
          school_id: schoolId,
          teacher_name: teacherName,
          class_name: metadata.className || "Class",
          term: metadata.term || "1st Term",
          academic_year: metadata.academicYear || "2025/2026",
          generated_sheet_url: result.spreadsheetUrl,
          spreadsheet_id: result.spreadsheetId,
          sheet_title: result.sheetTitle,
          student_count: students.length,
          synced_at: new Date().toISOString(),
          status: "synced",
          class_arm: (metadata as any).classArm || undefined,
          average_percentage: classAverage,
          student_data: {
            folderId: result.folderId,
            folderUrl: result.folderUrl,
            folderName: result.folderName,
            individualSheets: result.individualSheets,
            students: students.map((s) => ({
              id: s.id,
              name: s.name,
              gender: s.gender,
              scores: s.scores,
              totalScore: computedMap.get(s.id)?.grandTotal || 0,
              average: computedMap.get(s.id)?.averagePercentage || 0,
              position: computedMap.get(s.id)?.classPosition || 0,
            })),
            subjects: subjects,
          },
        });
        await fetchSyncLogs();
      } catch (logErr) {
        console.warn("Notice: could not record sync log:", logErr);
      }
    } catch (err: any) {
      console.warn("Google Sheets sync notice:", err?.message);
      setSheetsSyncError(err?.message || "Failed to export to Google Sheets.");
    } finally {
      setIsExportingToSheets(false);
    }
  };

  const handleConnectSheetAndRetrySync = async () => {
    if (!inlineSheetInput.trim()) return;
    setIsSavingInlineSheet(true);
    try {
      const activeSchool = getActiveSchool();
      if (activeSchool) {
        await updateSchoolGoogleDriveFolder(activeSchool.id, inlineSheetInput.trim());
        updateSchoolAdminSheetUrl(activeSchool.id, inlineSheetInput.trim());
      }
      if (onAdminSheetUrlChange) {
        onAdminSheetUrlChange(inlineSheetInput.trim());
      }
      setInternalAdminSheetUrl(inlineSheetInput.trim());
      setSheetsSyncError(null);
      const sheetId = extractSpreadsheetId(inlineSheetInput.trim());
      await handleExportToLiveGoogleSheet(sheetId || undefined);
    } catch (err: any) {
      setSheetsSyncError(err?.message || "Failed to connect Google Sheet.");
    } finally {
      setIsSavingInlineSheet(false);
    }
  };

  // Map student computed details by ID for quick lookup
  const computedMap = new Map<string, StudentComputed>();
  computedStudents.forEach((cs) => computedMap.set(cs.id, cs));

  // Copy table TSV for pasting into Google Sheets
  const handleCopyForGoogleSheets = () => {
    let header = "Student Name\tRoll Number";
    subjects.forEach((subj) => {
      header += `\t${subj} Test (40)\t${subj} Exam (60)\t${subj} Total (100)\t${subj} Grade`;
    });
    header += "\tGrand Total\tAverage %\tClass Position\tRemarks\n";

    let rows = "";
    students.forEach((stu) => {
      const comp = computedMap.get(stu.id);
      rows += `${stu.name}\t${comp?.rollNumber || ""}`;
      subjects.forEach((subj) => {
        const score = stu.scores[subj] || findScoreForSubject(stu.scores, subj) || { test: 0, exam: 0 };
        const subComp = comp?.subjectResults[subj];
        const tStr = score.test > 0 ? score.test : "";
        const eStr = score.exam > 0 ? score.exam : "";
        const totStr = subComp && subComp.total > 0 ? subComp.total : "";
        const grdStr = subComp && subComp.total > 0 ? (subComp.grade || "") : "";
        rows += `\t${tStr}\t${eStr}\t${totStr}\t${grdStr}`;
      });
      const gtStr = comp && comp.grandTotal > 0 ? comp.grandTotal : "";
      const avgStr = comp && comp.grandTotal > 0 ? `${comp.averagePercentage}%` : "";
      const posStr = comp && comp.grandTotal > 0 ? `${getOrdinal(comp.classPosition)}${comp.isTiedPosition ? " (Tied)" : ""}` : "";
      const clStr = comp && comp.grandTotal > 0 ? (comp.overallClassification || "") : "";
      rows += `\t${gtStr}\t${avgStr}\t${posStr}\t${clStr}\n`;
    });

    navigator.clipboard.writeText(header + rows);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  // 1-Click Copy table and open Google Sheets (Zero-Auth, no Google login required)
  const handleCopyAndOpenGoogleSheets = () => {
    handleCopyForGoogleSheets();
    const url = effectiveAdminUrl || "https://sheets.new";
    window.open(url, "_blank", "noopener,noreferrer");
  };

  // Export CSV for Google Sheets
  const handleExportCSV = () => {
    let csv = "Student Name,Roll Number";
    subjects.forEach((subj) => {
      csv += `,${subj} Test (40),${subj} Exam (60),${subj} Total (100),${subj} Grade`;
    });
    csv += ",Grand Total,Average %,Class Position,Remarks\n";

    students.forEach((stu) => {
      const comp = computedMap.get(stu.id);
      csv += `"${stu.name}","${comp?.rollNumber || ""}"`;
      subjects.forEach((subj) => {
        const score = stu.scores[subj] || findScoreForSubject(stu.scores, subj) || { test: 0, exam: 0 };
        const subComp = comp?.subjectResults[subj];
        const tStr = score.test > 0 ? score.test : "";
        const eStr = score.exam > 0 ? score.exam : "";
        const totStr = subComp && subComp.total > 0 ? subComp.total : "";
        const grdStr = subComp && subComp.total > 0 ? (subComp.grade || "") : "";
        csv += `,${tStr},${eStr},${totStr},"${grdStr}"`;
      });
      const gtStr = comp && comp.grandTotal > 0 ? comp.grandTotal : "";
      const avgStr = comp && comp.grandTotal > 0 ? `${comp.averagePercentage}%` : "";
      const posStr = comp && comp.grandTotal > 0 ? `${getOrdinal(comp.classPosition)}${comp.isTiedPosition ? " [Tied]" : ""}` : "";
      const clStr = comp && comp.grandTotal > 0 ? (comp.overallClassification || "") : "";
      csv += `,${gtStr},${avgStr},"${posStr}","${clStr}"\n`;
    });

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.setAttribute("download", "Class_Grading_Matrix_GoogleSheets.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleDownloadPdf = async () => {
    if (computedStudents.length === 0) {
      alert("No student records available to export as PDF.");
      return;
    }
    setIsDownloadingPdf(true);
    try {
      await downloadResultsPdf(computedStudents, subjects, metadata, classAverage, {
        includeBroadsheet: true,
        includeCards: true,
        rawStudents: students,
      });
    } catch (err: any) {
      console.error("Failed to generate PDF:", err);
      alert("Could not generate PDF: " + (err?.message || "Unknown error"));
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleAddNewSubjectSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newSubjectInput.trim()) {
      onAddSubject(newSubjectInput.trim());
      setNewSubjectInput("");
      setShowAddSubjectModal(false);
    }
  };

  // Get Excel-style column letters
  const getColLetter = (colIndex: number): string => {
    let temp,
      letter = "";
    let n = colIndex;
    while (n >= 0) {
      temp = n % 26;
      letter = String.fromCharCode(temp + 65) + letter;
      n = Math.floor(n / 26) - 1;
    }
    return letter;
  };

  // The container carrying "Dynamic Google Sheet Matrix" and all buttons
  // The container carrying "Dynamic Google Sheet Matrix" and all buttons
  // Brought down after the calculated sheet per user specification:
  // 1st button: Login in with Google
  // 2nd button: Sync to Sheet
  // Then other buttons (Subscription, Add Subject, Add Student, Copy & Open, etc.)
  // Executive Action Drawer: Top Gold Hero CTA + Secondary 2-Col Row + Export 3-Col Row + Cloud/Utility Controls
  const matrixControlsContainer = (
    <div className="w-full bg-[#111827] p-5 sm:p-6 rounded-2xl border border-white/[0.08] dynamic-card space-y-4">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-white/[0.06]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
            <FileSpreadsheet className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm sm:text-base font-bold font-display text-[#F8FAFC]">
                Broadsheet Controls &amp; Exports
              </h2>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                Live Formulas
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Totals, class averages, and competition ranks recalculate automatically.
            </p>
          </div>
        </div>
      </div>

      {/* 1. Top Full-Width Emerald Hero CTA: Generate Cards */}
      <button
        type="button"
        onClick={() => onNavigateToReportCards()}
        className="btn-primary-emerald w-full min-h-[48px] px-5 py-3 rounded-xl text-sm font-semibold text-white flex items-center justify-center gap-2.5 transition-all cursor-pointer"
      >
        <Award className="w-4 h-4 text-white shrink-0" />
        <span>Generate Cards</span>
      </button>

      {/* 2. Secondary 2-Column Row: + Add Student & Copy & Open Sheets */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
        <button
          type="button"
          onClick={onAddStudent}
          className="btn-secondary-outline w-full min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-4 h-4 text-blue-400 shrink-0" />
          <span>+ Add Student</span>
        </button>

        <button
          type="button"
          onClick={handleCopyAndOpenGoogleSheets}
          className="btn-secondary-outline w-full min-h-[46px] px-4 py-2.5 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          title="Copy entire broadsheet and open Google Sheets in a new tab without needing Google sign-in"
        >
          <ExternalLink className="w-4 h-4 text-blue-400 shrink-0" />
          <span className="truncate">Copy &amp; Open Sheets</span>
        </button>
      </div>

      {/* 3. Export Row (3 compact icon buttons): PDF, CSV, Print Broadsheet */}
      <div className="grid grid-cols-3 gap-2 w-full">
        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={isDownloadingPdf}
          className="btn-secondary-outline w-full min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          title="Download complete PDF booklet of all students' official termly report cards and master broadsheet"
        >
          {isDownloadingPdf ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400 shrink-0" />
          ) : (
            <FileText className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          )}
          <span className="truncate">{isDownloadingPdf ? "Building..." : "PDF"}</span>
        </button>

        <button
          type="button"
          onClick={handleExportCSV}
          className="btn-secondary-outline w-full min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          title="Download CSV for Google Sheets"
        >
          <Download className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="truncate">CSV</span>
        </button>

        <button
          type="button"
          onClick={() => window.print()}
          className="btn-secondary-outline w-full min-h-[44px] px-2.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
          title="Print the entire master broadsheet table"
        >
          <Printer className="w-3.5 h-3.5 text-slate-300 shrink-0" />
          <span className="truncate">Print Broadsheet</span>
        </button>
      </div>

      {/* 4. Secondary Cloud Sync & Ledger Utilities */}
      <div className="pt-2 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 w-full">
        <div className="w-full h-full min-h-[44px]">
          <GoogleSignInButton compact={true} variant="compact" />
        </div>

        <button
          type="button"
          onClick={() => handleExportToLiveGoogleSheet()}
          disabled={isExportingToSheets}
          className="btn-secondary-outline w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
          title={
            effectiveAdminUrl
              ? "Write computed marks, totals, and positions directly into the Admin's Google Sheet"
              : "Create a live Google Sheet in your Google Drive with formulas"
          }
        >
          {isExportingToSheets ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
          ) : (
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
          )}
          <span className="truncate">
            {isExportingToSheets
              ? "Syncing..."
              : effectiveAdminUrl
              ? (isTeacherSession ? "Sync to School Sheet" : "Sync to Admin Sheet")
              : (isTeacherSession ? "Auto-Sync Sheet" : "Sync to Sheet")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setShowAddSubjectModal(true)}
          className="btn-secondary-outline w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5 text-blue-400" />
          <span>Add Subject</span>
        </button>

        <button
          type="button"
          onClick={() => {
            fetchSyncLogs();
            setShowSyncLogsModal(true);
          }}
          className="btn-secondary-outline w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
          title="View all generated Google Sheets and cloud sync audit history for this teacher"
        >
          <History className="w-3.5 h-3.5 text-slate-300" />
          <span className="truncate">Generated Sheets</span>
          {syncLogs.length > 0 && (
            <span className="px-2 py-0.5 rounded-full text-[11px] font-mono-code font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none tabular-nums">
              {syncLogs.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={handleCopyForGoogleSheets}
          className="btn-secondary-outline w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
          title="Copy table data formatted for pasting into Google Sheets"
        >
          {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5 text-slate-300" />}
          <span>{copied ? "Copied!" : "Copy Table"}</span>
        </button>

        {onOpenPaymentModal ? (
          <button
            type="button"
            onClick={onOpenPaymentModal}
            className="btn-secondary-outline w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 cursor-pointer"
          >
            <Award className={`w-3.5 h-3.5 ${hasPaidSubscription ? "text-emerald-400" : "text-blue-400"}`} />
            <span className="truncate">
              {hasPaidSubscription ? "Subscription Active" : "Subscribe to Continue"}
            </span>
          </button>
        ) : (
          <div className="w-full min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium bg-[#0B0F19] border border-white/[0.06] text-slate-300 flex items-center justify-center gap-2 select-none">
            <Check className="w-3.5 h-3.5 text-emerald-400" />
            <span>School Enrolled</span>
          </div>
        )}
      </div>
    </div>
  );

  if (!isPaid) {
    return (
      <div className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-1 sm:px-2 py-4 sm:py-6 central-content-container">
        <PaymentBlockedGate
          metadata={metadata}
          onOpenPaymentModal={onOpenPaymentModal || (() => {})}
          onBackToCapture={() => {
            safeDispatchEvent("navigate_to_tab", { tab: "capture" });
          }}
          targetViewName="Sheet Matrix"
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto space-y-3.5 sm:space-y-4 central-content-container pb-8">
      {/* 1. Floating Top-of-Page Save & Recalculate Bar (Pops out when numbers are edited) */}
      {changedEntries.length > 0 && (
        <div className="fixed top-3 sm:top-4 inset-x-0 mx-auto z-50 max-w-2xl w-[94%] bg-[#111827]/95 backdrop-blur-2xl border border-blue-500/50 text-[#F8FAFC] p-3 sm:p-3.5 rounded-2xl shadow-[0_16px_48px_rgba(0,0,0,0.85)] flex items-center justify-between gap-3 animate-in slide-in-from-top-6 fade-in duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-semibold text-white flex items-center gap-2">
                <span className="font-mono-code tabular-nums">
                  {changedEntries.length} {changedEntries.length === 1 ? "Number Edited" : "Numbers Edited"}
                </span>
                <span className="px-2 py-0.5 bg-blue-500/15 text-blue-300 border border-blue-500/30 rounded-full text-[11px] font-medium select-none">
                  Unsaved
                </span>
              </div>
              <div className="text-[11px] text-slate-400 truncate hidden xs:block">
                Edit scores freely, then save to recalculate rankings.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleDiscardAllDraftScores}
              className="btn-secondary-outline min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl cursor-pointer"
              title="Discard all pending edits"
            >
              Discard
            </button>

            <button
              type="button"
              onClick={handleSaveAllDraftScores}
              className="btn-primary-blue text-white min-h-[36px] px-3.5 sm:px-4 py-1.5 text-xs font-semibold rounded-xl flex items-center gap-1.5 cursor-pointer"
              title="Save all edited numbers and recalculate all student totals and ranks"
            >
              <Save className="w-3.5 h-3.5 text-white" />
              <span className="font-mono-code tabular-nums">Save ({changedEntries.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Segmented Sub-View Switcher + Inline Academic Term Switcher (Zero Overlap) */}
      <div className="flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="overflow-x-auto no-scrollbar flex items-center gap-1 p-1 bg-[#111827] border border-white/[0.08] rounded-xl flex-1 min-w-0">
          <button
            type="button"
            onClick={() => setActiveMatrixTab("broadsheet")}
            className={`flex-1 min-w-fit min-h-[40px] py-2 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeMatrixTab === "broadsheet"
                ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] font-medium"
            }`}
          >
            <Table className={`w-3.5 h-3.5 shrink-0 ${activeMatrixTab === "broadsheet" ? "text-white" : "text-slate-500"}`} />
            <span>Score Broadsheet</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono-code tabular-nums shrink-0 ${
                activeMatrixTab === "broadsheet"
                  ? "bg-white/20 text-white"
                  : "bg-[#0B0F19] text-slate-300 border border-white/[0.08]"
              }`}
            >
              {students.length}
            </span>
          </button>

          {!isTeacherSession && (
            <button
              type="button"
              onClick={() => setActiveMatrixTab("admin_sync")}
              className={`flex-1 min-w-fit min-h-[40px] py-2 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                activeMatrixTab === "admin_sync"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] font-medium"
              }`}
            >
              <Send className={`w-3.5 h-3.5 shrink-0 ${activeMatrixTab === "admin_sync" ? "text-white" : "text-slate-500"}`} />
              <span>Admin Hub</span>
              {metadata.adminDestinationType === "admin_email" ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                    activeMatrixTab === "admin_sync"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  }`}
                >
                  Gmail
                </span>
              ) : effectiveAdminUrl ? (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-medium ${
                    activeMatrixTab === "admin_sync"
                      ? "bg-white/20 text-white"
                      : "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                  }`}
                >
                  Link
                </span>
              ) : null}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveMatrixTab("analytics")}
            className={`flex-1 min-w-fit min-h-[40px] py-2 px-2.5 sm:px-3 rounded-lg text-[11px] sm:text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap shrink-0 ${
              activeMatrixTab === "analytics"
                ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.04] font-medium"
            }`}
          >
            <BarChart3 className={`w-3.5 h-3.5 shrink-0 ${activeMatrixTab === "analytics" ? "text-white" : "text-slate-500"}`} />
            <span>Analytics &amp; Grading</span>
          </button>
        </div>

        {/* Inline Academic Term Switcher */}
        {(() => {
          const termLower = (metadata.term || "").toLowerCase();
          const activeTermIdx = termLower.includes("3") ? 2 : termLower.includes("2") ? 1 : 0;
          const termItems = [
            { id: "1st Term" as const, shortLabel: "1st Term", fullLabel: "First Term (1st Term)" },
            { id: "2nd Term" as const, shortLabel: "2nd Term", fullLabel: "Second Term (2nd Term)" },
            { id: "3rd Term" as const, shortLabel: "3rd Term", fullLabel: "Third Term (3rd Term)" },
          ];

          return (
            <nav
              aria-label="Academic Term Navigation"
              className="no-print shrink-0 bg-[#111827] border border-white/[0.08] rounded-xl p-1"
            >
              <div className="grid grid-cols-3 items-center gap-1">
                {termItems.map((t, idx) => {
                  const isSelected = idx === activeTermIdx;
                  return (
                    <button
                      key={`inline-term-btn-${t.id}`}
                      type="button"
                      onClick={() => handleTermToggle(t.id)}
                      className={`min-h-[38px] px-2.5 sm:px-3 py-1.5 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer text-[11px] sm:text-xs whitespace-nowrap ${
                        isSelected
                          ? "bg-[#059669] text-white font-semibold shadow-sm"
                          : "text-slate-400 hover:text-white hover:bg-white/[0.04] font-medium"
                      }`}
                      title={`Switch to ${t.fullLabel}`}
                    >
                      <span>{t.shortLabel}</span>
                    </button>
                  );
                })}
              </div>
            </nav>
          );
        })()}
      </div>

      {/* Google Sheets Sync Notification Banner */}
      {googleSheetResult && (
        <div className="bg-[#111827] border border-emerald-500/40 rounded-2xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs dynamic-card">
          <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1">
              <h4 className="font-bold text-white text-sm">
                {googleSheetResult.folderUrl
                  ? `Master Broadsheet & ${students.length} Student Results Synced to School Drive!`
                  : googleSheetResult.sharedWithEmail
                  ? `Google Sheet Created & Shared with ${googleSheetResult.sharedWithEmail}!`
                  : "Google Sheet Created & Synced Successfully"}
              </h4>
              <p className="text-emerald-300 break-words mt-0.5 leading-relaxed">
                {googleSheetResult.folderUrl
                  ? `Saved directly in your school Google Drive folder: Master Broadsheet plus individual Termly Report Cards for all ${students.length} students with official continuous assessments, dynamic grading, and principal remarks.`
                  : googleSheetResult.sharedWithEmail
                  ? `Created Master Broadsheet and shared with ${googleSheetResult.sharedWithEmail} with full Edit access.`
                  : `Created Master Broadsheet plus individual Termly Report Card tabs for all ${students.length} students with dynamic formulas (=Test+Exam, =SUM, =RANK) and behavioral assessments.`}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto shrink-0">
            {googleSheetResult.folderUrl && (
              <a
                href={googleSheetResult.folderUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary-blue text-white responsive-btn px-3.5 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 text-center"
              >
                <Folder className="w-3.5 h-3.5 text-white" />
                <span>Open School Drive Folder</span>
                <ExternalLink className="w-3.5 h-3.5 text-white" />
              </a>
            )}
            <a
              href={googleSheetResult.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-secondary-outline responsive-btn px-3.5 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 text-center"
            >
              <span>Open Master Broadsheet</span>
              <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
            </a>
            {googleSheetResult.individualSheets && googleSheetResult.individualSheets.length > 0 && (
              <button
                type="button"
                onClick={() => setShowIndividualSheetsModal(true)}
                className="btn-secondary-outline responsive-btn px-3 py-2 rounded-lg font-semibold flex items-center justify-center gap-1.5 text-center cursor-pointer"
              >
                <span className="tabular-nums">View {googleSheetResult.individualSheets.length} Student Result Sheets</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setGoogleSheetResult(null)}
              className="responsive-btn px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-xs text-center cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* TAB 2: Admin Google Sheet Connection & Synchronization Hub - Only for School Admin */}
      {!isTeacherSession && activeMatrixTab === "admin_sync" && (
        <div className="space-y-4">
          <AdminSheetConnector
            adminSheetUrl={effectiveAdminUrl}
            onAdminSheetUrlChange={handleAdminUrlChange}
            metadata={metadata}
            students={students}
            subjects={subjects}
            computedStudents={computedStudents}
            onImportStudents={onImportStudents}
            onUpdateMetadata={onUpdateMetadata}
          />
          {matrixControlsContainer}
        </div>
      )}

      {/* Google Sheets Sync Error Banner */}
      {sheetsSyncError && (
        <div className="bg-[#111827] border border-rose-500/40 rounded-2xl p-5 text-xs text-rose-200 space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shrink-0 mt-1" />
              <div>
                <h4 className="font-bold text-sm text-rose-100">Google Sheets Sync Notice</h4>
                <p className="mt-0.5 text-rose-200/90 leading-relaxed">{sheetsSyncError}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setSheetsSyncError(null)}
              className="text-slate-400 hover:text-white px-2 py-1 text-xs shrink-0 rounded hover:bg-slate-800 cursor-pointer"
            >
              Dismiss
            </button>
          </div>

          {/* Special Actionable Guide for Google "Access Blocked / Testing Mode / Error 403: access_denied" */}
          {(sheetsSyncError.includes("Testing") ||
            sheetsSyncError.includes("verification") ||
            sheetsSyncError.includes("testers") ||
            sheetsSyncError.includes("access_denied") ||
            sheetsSyncError.includes("closed")) && (
            <div className="mt-2 p-4 bg-[#0B0F19] rounded-xl border border-blue-500/30 text-slate-200 space-y-3 font-sans-ui">
              <div className="font-bold text-xs text-blue-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-blue-400" />
                <span>Why did Google show "Access blocked: has not completed verification"?</span>
              </div>

              <p className="text-[11px] text-slate-300 leading-relaxed">
                The Google Cloud OAuth Consent Screen for this project is currently in <strong className="text-blue-300 font-semibold">"Testing"</strong> mode. Google blocks any teacher whose email is not on the developer's approved test users list (giving <code className="text-rose-300 font-mono">Error 403: access_denied</code>).
              </p>

              <div className="space-y-1.5 text-[11px] text-slate-300 bg-[#111827] p-3.5 rounded-lg border border-slate-800">
                <div className="font-semibold text-emerald-400">Two Permanent Solutions for School Admin:</div>
                <ol className="list-decimal list-inside space-y-1 pl-1">
                  <li>
                    <strong>Fix for ALL Teachers (Recommended):</strong> Open{" "}
                    <a
                      href="https://console.cloud.google.com/apis/credentials/consent?project=gen-lang-client-0666207801"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 underline font-semibold hover:text-blue-300 inline-flex items-center gap-0.5"
                    >
                      Google Cloud OAuth Consent Screen
                      <ExternalLink className="w-3 h-3 inline" />
                    </a>{" "}
                    and click <strong className="text-white bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-700">"PUBLISH APP"</strong>. This switches status from "Testing" to "In Production", allowing any teacher to sign in without pre-approval!
                  </li>
                  <li>
                    <strong>Add Individual Teachers:</strong> In the same consent screen under <strong>"Test users"</strong>, click <strong>"+ ADD USERS"</strong> and enter their Gmail.
                  </li>
                </ol>
              </div>

              {/* Zero-Auth 1-Click Action */}
              <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={handleCopyAndOpenGoogleSheets}
                  className="btn-secondary-outline px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <ExternalLink className="w-4 h-4 text-blue-400" />
                  <span>1-Click Copy & Open Google Sheets (No Login Required)</span>
                </button>
                <a
                  href="https://console.cloud.google.com/apis/credentials/consent?project=gen-lang-client-0666207801"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-secondary-outline px-3 py-2 rounded-lg font-semibold flex items-center gap-1.5"
                >
                  <span>Open Google Cloud Settings</span>
                  <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                </a>
              </div>
            </div>
          )}

          {/* Special Actionable Guide for Firebase Authorized Domains */}
          {sheetsSyncError.includes("Authorized Domains") && (
            <div className="mt-2 p-4 bg-[#0B0F19] rounded-xl border border-blue-500/30 text-slate-200 space-y-2.5 font-sans-ui">
              <div className="font-bold text-xs text-blue-300 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
                <span>How to Authorize Your Domain in Firebase (1-Minute Fix):</span>
              </div>
              <ol className="list-decimal list-inside space-y-1 text-[11px] text-slate-300">
                <li>
                  Open the{" "}
                  <a
                    href="https://console.firebase.google.com/project/teachers-pride/authentication/settings"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-400 underline font-semibold hover:text-blue-300 inline-flex items-center gap-0.5"
                  >
                    Firebase Console Auth Settings
                    <ExternalLink className="w-3 h-3 inline" />
                  </a>
                </li>
                <li>
                  Click on <strong>Authorized domains</strong>.
                </li>
                <li>
                  Click <strong>Add domain</strong> and paste:{" "}
                  <code className="px-1.5 py-0.5 rounded bg-slate-800 text-blue-300 font-mono select-all">
                    {typeof window !== "undefined" ? window.location.hostname : "the-teachers-pride.vercel.app"}
                  </code>
                </li>
                <li>Click <strong>Save</strong> and then retry clicking <strong>Sync Sheets</strong>!</li>
              </ol>
              <div className="pt-1 flex items-center gap-2 flex-wrap text-[11px]">
                <a
                  href="https://console.firebase.google.com/project/teachers-pride/authentication/settings"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary-blue text-white px-3 py-1.5 rounded-lg font-semibold inline-flex items-center gap-1"
                >
                  <span>Open Firebase Settings</span>
                  <ExternalLink className="w-3 h-3 text-white" />
                </a>
                <span className="text-slate-300">Or use instant offline export:</span>
                <button
                  type="button"
                  onClick={handleCopyForGoogleSheets}
                  className="btn-secondary-outline px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                >
                  Copy Table Data
                </button>
                <button
                  type="button"
                  onClick={handleExportCSV}
                  className="btn-secondary-outline px-2.5 py-1.5 rounded-lg font-semibold cursor-pointer"
                >
                  Download CSV
                </button>
              </div>
            </div>
          )}

          {/* Special Actionable Guide for Google Drive Storage Quota / Missing Sheet */}
          {(sheetsSyncError.includes("Quota") ||
            sheetsSyncError.includes("No Google Spreadsheet") ||
            sheetsSyncError.includes("School Google Sheet Setup Required") ||
            sheetsSyncError.includes("storageQuotaExceeded")) && (
            <div className="mt-2 p-4 bg-[#0B0F19] rounded-xl border border-blue-500/30 text-slate-200 space-y-3 font-sans-ui">
              <div className="font-bold text-xs text-blue-300 flex items-center gap-1.5">
                <HardDrive className="w-4 h-4 text-blue-400" />
                <span>Quick Fix: Connect School Master Google Sheet (Bypasses Storage Quota)</span>
              </div>

              <p className="text-[11px] text-slate-300 leading-relaxed">
                In personal Google Drive, automated file creation by background services is restricted by Google's quota system. To sync marks directly with zero storage limits, connect your Master Google Sheet below:
              </p>

              <div className="space-y-1.5">
                <label htmlFor="inline-master-sheet-url" className="block text-xs font-medium text-slate-300">
                  Master Google Sheet URL
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    id="inline-master-sheet-url"
                    type="text"
                    value={inlineSheetInput}
                    onChange={(e) => setInlineSheetInput(e.target.value)}
                    placeholder="Paste Master Google Sheet URL (https://docs.google.com/spreadsheets/d/...)"
                    className="flex-1 h-11 px-3.5 bg-[#111827] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-xs text-white placeholder-slate-500 focus:outline-none font-mono-code"
                  />
                  <button
                    type="button"
                    onClick={handleConnectSheetAndRetrySync}
                    disabled={isSavingInlineSheet || !inlineSheetInput.trim()}
                    className="btn-primary-blue text-white h-11 px-4 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {isSavingInlineSheet ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-white" />
                        <span>Connecting...</span>
                      </>
                    ) : (
                      <>
                        <Check className="w-3.5 h-3.5 text-white" />
                        <span>Connect &amp; Sync Now</span>
                      </>
                    )}
                  </button>
                  <a
                    href="https://sheets.new"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary-outline h-11 px-3 rounded-lg font-semibold text-xs flex items-center justify-center gap-1.5 shrink-0"
                  >
                    <span>+ Create Sheet at sheets.new</span>
                    <ExternalLink className="w-3 h-3 text-blue-400" />
                  </a>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 1: Score Broadsheet */}
      {activeMatrixTab === "broadsheet" && (
        <>
          {/* Notion/Linear Style Monospace Formula Command Bar */}
          <div className="bg-[#111827] rounded-xl border border-white/[0.08] px-3 py-2 flex items-center gap-2.5 font-mono-code text-xs shadow-sm">
            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B0F19] border border-slate-700 text-blue-300 font-semibold min-w-[52px] justify-center tabular-nums">
              {selectedCell.coord}
            </div>
            <div className="h-4 w-px bg-white/[0.08] shrink-0" />
            <div className="text-slate-500 font-semibold flex items-center gap-1 select-none shrink-0">
              <Calculator className="w-3.5 h-3.5 text-blue-400" />
              <span>fx</span>
            </div>
            <div className="flex-1 min-w-0 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="text-emerald-400 font-medium truncate tabular-nums">{selectedCell.formula}</span>
                <span className="text-slate-500 text-[11px] hidden sm:inline truncate">
                  {selectedCell.label}: <span className="text-slate-300 tabular-nums">{selectedCell.value}</span>
                </span>
              </div>
              {changedEntries.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveAllDraftScores}
                  className="btn-primary-blue px-3 py-1 rounded-lg text-[11px] flex items-center gap-1.5 cursor-pointer shrink-0"
                  title="Save all edited numbers"
                >
                  <Save className="w-3 h-3 text-white" />
                  <span className="tabular-nums">Save ({changedEntries.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Condensed Slim Dismissible Info Pill (Direct Number Editing + Mobile Swipe) */}
          {showMatrixHintPill && (
            <div className="flex items-center justify-between gap-2 px-3 py-1.5 bg-[#111827]/90 border border-white/[0.08] rounded-full text-[11px] text-slate-300">
              <div className="flex items-center gap-2 min-w-0">
                <Sparkles className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="truncate">
                  <strong className="text-slate-100 font-medium">Direct Edit:</strong> Tap any score cell to edit
                  <span className="hidden md:inline"> freely, then save at top</span>
                  <span className="md:hidden"> · Swipe sideways for {subjects.length} subjects</span>
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {changedEntries.length > 0 && (
                  <span className="text-[10px] font-mono-code tabular-nums text-blue-300 font-semibold">
                    {changedEntries.length} pending
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => setShowMatrixHintPill(false)}
                  className="p-0.5 rounded-full text-slate-400 hover:text-white hover:bg-white/[0.08] transition-colors cursor-pointer"
                  aria-label="Dismiss hint"
                  title="Dismiss"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Document AI REVIEW_REQUIRED Banner (when confidence < 85%) */}
          {lowConfidenceCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5 bg-rose-950/60 border border-rose-500/40 rounded-xl text-xs text-rose-200 animate-in fade-in duration-200">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>
                  <strong>Review Required:</strong> {lowConfidenceCount} {lowConfidenceCount === 1 ? "cell is" : "cells are"} highlighted below 85% confidence. Double-check before generating PDF.
                </span>
              </div>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-code font-semibold bg-rose-500/20 text-rose-200 border border-rose-500/35 shrink-0 tabular-nums select-none">
                {lowConfidenceCount} flagged
              </span>
            </div>
          )}

      {/* Spreadsheet Table Container */}
      <div className="bg-[#111827] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden">
        <div className="overflow-x-auto max-h-[640px] relative overscroll-x-contain">
          <table className="w-full text-left text-xs border-collapse">
            {/* Table Header: Grouped Subject Headers */}
            <thead className="bg-[#0F172A] text-slate-200 sticky top-0 z-20 border-b border-white/[0.08]">
              <tr className="border-b border-white/[0.08] text-[11px]">
                <th className="p-2 w-9 min-w-[36px] max-w-[36px] sm:w-12 sm:min-w-[48px] sm:max-w-[48px] bg-[#0B0F19] text-center text-slate-400 font-mono-code border-r border-white/[0.08] sticky left-0 top-0 z-30">
                  #
                </th>
                <th className="p-2.5 w-[136px] min-w-[136px] sm:w-[225px] sm:min-w-[225px] bg-[#0F172A] border-r border-white/[0.08] font-semibold text-[#F8FAFC] sticky left-9 sm:left-12 top-0 z-30 shadow-[4px_0_10px_rgba(0,0,0,0.4)]">
                  Student Name
                </th>
                <th className="p-2.5 min-w-[96px] bg-[#0F172A] border-r border-white/[0.08] text-slate-400 font-mono-code text-center">
                  Roll ID
                </th>

                {/* Subject Group Headers */}
                {subjects.map((subj) => (
                  <th
                    key={subj}
                    colSpan={4}
                    className="p-2 text-center border-r border-white/[0.08] bg-[#131C2E] text-blue-300 font-semibold tracking-wide"
                  >
                    <div className="flex items-center justify-between px-2 gap-1.5">
                      <span className="truncate">{subj}</span>
                      <button
                        onClick={() => onRemoveSubject(subj)}
                        title={`Remove ${subj}`}
                        className="text-slate-500 hover:text-rose-400 transition-colors p-0.5 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </th>
                ))}

                {/* Formula Aggregation Columns */}
                <th className="p-2.5 bg-[#162033] text-blue-300 border-r border-white/[0.08] text-center font-semibold">
                  Grand Total
                </th>
                <th className="p-2.5 bg-[#162033] text-blue-300 border-r border-white/[0.08] text-center font-semibold">
                  Class Avg %
                </th>
                <th className="p-2.5 bg-[#172554]/50 text-blue-200 border-r border-white/[0.08] text-center font-semibold">
                  Position
                </th>
                <th className="p-2.5 bg-[#0F172A] text-slate-300 text-center font-medium min-w-[140px]">
                  Remarks &amp; Action
                </th>
              </tr>

              {/* Sub-Header Columns: Test(40), Exam(60), Total(100), Grade */}
              <tr className="border-b border-white/[0.08] text-[10px] text-slate-400 font-mono-code bg-[#0B0F19]">
                <th className="p-1.5 w-9 min-w-[36px] max-w-[36px] sm:w-12 sm:min-w-[48px] sm:max-w-[48px] text-center bg-[#0B0F19] border-r border-white/[0.08] sticky left-0 z-30">A</th>
                <th className="p-1.5 w-[136px] min-w-[136px] sm:w-[225px] sm:min-w-[225px] border-r border-white/[0.08] text-center bg-[#0B0F19] sticky left-9 sm:left-12 z-30 shadow-[4px_0_10px_rgba(0,0,0,0.4)]">B</th>
                <th className="p-1.5 border-r border-white/[0.08] text-center">C</th>

                {subjects.map((subj, sIdx) => {
                  const baseCol = 3 + sIdx * 4;
                  return (
                    <React.Fragment key={`${subj}-subheaders`}>
                      <th className="p-1.5 text-center border-r border-white/[0.06] bg-[#0F172A] text-slate-300 font-normal">
                        Test (40) <span className="text-slate-500">[{getColLetter(baseCol)}]</span>
                      </th>
                      <th className="p-1.5 text-center border-r border-white/[0.06] bg-[#0F172A] text-slate-300 font-normal">
                        Exam (60) <span className="text-slate-500">[{getColLetter(baseCol + 1)}]</span>
                      </th>
                      <th className="p-1.5 text-center border-r border-white/[0.06] bg-[#131C2E] text-blue-300 font-medium">
                        Total <span className="text-blue-300/60">[{getColLetter(baseCol + 2)}]</span>
                      </th>
                      <th className="p-1.5 text-center border-r border-white/[0.08] bg-[#0F172A] text-slate-400 font-normal">
                        Grade
                      </th>
                    </React.Fragment>
                  );
                })}

                <th className="p-1.5 text-center border-r border-white/[0.08] bg-[#131C2E] text-blue-300">
                  SUM({subjects.length})
                </th>
                <th className="p-1.5 text-center border-r border-white/[0.08] bg-[#131C2E] text-blue-300">
                  AVG %
                </th>
                <th className="p-1.5 text-center border-r border-white/[0.08] bg-[#172554]/40 text-blue-200">
                  RANK
                </th>
                <th className="p-1.5 text-center bg-[#0B0F19] text-slate-400">Card</th>
              </tr>
            </thead>

            {/* Table Rows: Students (High-Contrast Zebra Stripes) */}
            <tbody className="divide-y divide-white/[0.06] font-sans-ui">
              {students.length === 0 ? (
                <tr>
                  <td
                    colSpan={subjects.length * 4 + 7}
                    className="p-12 text-center text-slate-400 bg-[#0D1320]"
                  >
                    <div className="flex flex-col items-center justify-center max-w-md mx-auto space-y-3">
                      <div className="w-12 h-12 rounded-2xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                        <FileSpreadsheet className="w-6 h-6" />
                      </div>
                      <h4 className="text-base font-bold text-[#F8FAFC] font-display">
                        No Results or Students in {metadata.term || "this Term"}
                      </h4>
                      <p className="text-xs text-slate-400 leading-relaxed">
                        You have not recorded scores or added students in {metadata.term || "this term"} yet. Add students manually or scan a score sheet.
                      </p>
                      <button
                        type="button"
                        onClick={onAddStudent}
                        className="mt-2 btn-secondary-outline px-4 py-2.5 min-h-[42px] text-xs rounded-xl flex items-center gap-1.5 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5 text-blue-400" />
                        <span>Add First Student</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                students.map((stu, rowIdx) => {
                const comp = computedMap.get(stu.id);
                const rowNum = rowIdx + 2; // Spreadsheet row index
                const rowBgClass = rowIdx % 2 === 0 ? "bg-[#0D1320]" : "bg-[#111827]";

                return (
                  <tr
                    key={`stu-row-${stu.id}-${rowIdx}`}
                    className={`group transition-colors ${rowBgClass} hover:bg-[#192234] ${
                      comp?.isTiedPosition ? "ring-1 ring-inset ring-blue-500/20" : ""
                    }`}
                  >
                    {/* Sticky Left Row Number */}
                    <td className={`p-2 w-9 min-w-[36px] max-w-[36px] sm:w-12 sm:min-w-[48px] sm:max-w-[48px] text-center text-slate-500 font-mono-code tabular-nums border-r border-white/[0.08] sticky left-0 z-10 ${rowBgClass} group-hover:bg-[#192234]`}>
                      {rowIdx + 1}
                    </td>

                    {/* Sticky Left Student Name (Editable - REVIEW_REQUIRED if confidence < 85%) */}
                    <td className={`p-1.5 w-[136px] min-w-[136px] sm:w-[225px] sm:min-w-[225px] border-r border-white/[0.08] sticky left-9 sm:left-12 z-10 ${rowBgClass} group-hover:bg-[#192234] shadow-[4px_0_10px_rgba(0,0,0,0.35)]`}>
                      {(() => {
                        const isNameReviewRequired = Boolean(
                          stu.nameLowConfidence ||
                          stu.nameReviewRequired ||
                          stu.reviewRequiredFlags?.name ||
                          (stu.nameConfidence !== undefined && stu.nameConfidence < 0.85)
                        );
                        return (
                          <div className="relative">
                            <input
                              type="text"
                              value={stu.name}
                              onChange={(e) => onUpdateStudentName(stu.id, e.target.value)}
                              className={`w-full font-medium px-2 py-1.5 rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/80 ${
                                isNameReviewRequired
                                  ? "bg-rose-950/80 text-rose-100 border border-rose-500 ring-1 ring-rose-500/60 font-semibold"
                                  : "bg-transparent text-[#F8FAFC] focus:bg-[#0B0F19]"
                              }`}
                              title={
                                isNameReviewRequired
                                  ? `REVIEW_REQUIRED: Name confidence < 85% (${stu.nameConfidence !== undefined ? Math.round(stu.nameConfidence * 100) : 78}%) - Please double-check against handwritten sheet before generating final PDF`
                                  : stu.name
                              }
                            />
                            {isNameReviewRequired && (
                              <span
                                className="absolute -top-1.5 -right-1 px-1 py-0.2 bg-rose-600 text-white text-[8px] font-bold rounded-full"
                                title="REVIEW_REQUIRED (< 85%)"
                              >
                                REVIEW
                              </span>
                            )}
                          </div>
                        );
                      })()}
                    </td>

                    {/* Roll ID */}
                    <td className="p-2 border-r border-white/[0.08] text-center font-mono-code tabular-nums text-slate-400 text-[11px]">
                      {comp?.rollNumber}
                    </td>

                    {/* Subject Scores & Formulas */}
                    {subjects.map((subj, sIdx) => {
                      const score = stu.scores[subj] || findScoreForSubject(stu.scores, subj) || { test: 0, exam: 0 };
                      const subComp = comp?.subjectResults[subj];
                      const testCol = getColLetter(3 + sIdx * 4);
                      const examCol = getColLetter(4 + sIdx * 4);
                      const totalCol = getColLetter(5 + sIdx * 4);

                      const testKey = `${stu.id}__${subj}__test`;
                      const examKey = `${stu.id}__${subj}__exam`;

                      const hasDraftTest = draftScores[testKey] !== undefined;
                      const hasDraftExam = draftScores[examKey] !== undefined;

                      const testDisplay = hasDraftTest
                        ? draftScores[testKey]
                        : (score.test === 0 ? "0" : String(score.test));

                      const examDisplay = hasDraftExam
                        ? draftScores[examKey]
                        : (score.exam === 0 ? "0" : String(score.exam));

                      const isTestModified =
                        hasDraftTest && (parseInt(draftScores[testKey], 10) || 0) !== score.test;
                      const isExamModified =
                        hasDraftExam && (parseInt(draftScores[examKey], 10) || 0) !== score.exam;

                      const isTestLowConfidence = Boolean(
                        !isTestModified &&
                          (stu.reviewRequiredFlags?.[subj]?.test ||
                            stu.lowConfidenceFlags?.[subj]?.test ||
                            (stu.scoreConfidence?.[subj]?.test !== undefined &&
                              stu.scoreConfidence[subj].test < 0.85))
                      );
                      const isExamLowConfidence = Boolean(
                        !isExamModified &&
                          (stu.reviewRequiredFlags?.[subj]?.exam ||
                            stu.lowConfidenceFlags?.[subj]?.exam ||
                            (stu.scoreConfidence?.[subj]?.exam !== undefined &&
                              stu.scoreConfidence[subj].exam < 0.85))
                      );
                      const testConfVal = stu.scoreConfidence?.[subj]?.test;
                      const examConfVal = stu.scoreConfidence?.[subj]?.exam;

                      const curTest = hasDraftTest
                        ? (isNaN(parseInt(draftScores[testKey], 10))
                            ? 0
                            : Math.min(40, Math.max(0, parseInt(draftScores[testKey], 10))))
                        : score.test;
                      const curExam = hasDraftExam
                        ? (isNaN(parseInt(draftScores[examKey], 10))
                            ? 0
                            : Math.min(60, Math.max(0, parseInt(draftScores[examKey], 10))))
                        : score.exam;
                      const liveTotal = curTest + curExam;

                      return (
                        <React.Fragment key={`cell-${stu.id}-${subj}-${rowIdx}`}>
                          {/* Test Mark (Max 40) */}
                          <td className="p-1.5 border-r border-white/[0.06] text-center relative">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={testDisplay}
                              onChange={(e) => {
                                const clean = e.target.value.replace(/[^0-9]/g, "");
                                const num = parseInt(clean, 10);
                                const capped = isNaN(num) ? "" : String(Math.min(40, num));
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [testKey]: capped,
                                }));
                              }}
                              onFocus={(e) => {
                                e.target.select();
                                setSelectedCell({
                                  coord: `${testCol}${rowNum}`,
                                  studentName: stu.name,
                                  label: `${subj} Test Score`,
                                  formula: String(score.test),
                                  value: curTest,
                                });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveAllDraftScores();
                                }
                              }}
                              className={`w-12 h-8 mx-auto text-center font-mono-code tabular-nums text-xs rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-blue-400 ${
                                isTestModified
                                  ? "bg-blue-500/15 text-blue-200 border border-blue-400/70 font-semibold"
                                  : isTestLowConfidence
                                  ? "bg-rose-950/80 text-rose-100 border border-rose-500 font-semibold ring-1 ring-rose-500/60 cursor-pointer"
                                  : "bg-[#0B0F19]/85 hover:bg-[#1E293B] text-[#F8FAFC] border border-slate-700/80 font-medium"
                              }`}
                              title={
                                isTestLowConfidence
                                  ? `REVIEW_REQUIRED: Confidence < 85% (${testConfVal !== undefined ? Math.round(testConfVal * 100) : 74}%) - Double-check against handwritten sheet before generating final PDF`
                                  : `${stu.name} - ${subj} Test Mark (Max: 40)`
                              }
                            />
                            {isTestLowConfidence && (
                              <span
                                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500"
                                title="REVIEW_REQUIRED (< 85%)"
                              />
                            )}
                          </td>

                          {/* Exam Mark (Max 60) */}
                          <td className="p-1.5 border-r border-white/[0.06] text-center relative">
                            <input
                              type="text"
                              inputMode="numeric"
                              pattern="[0-9]*"
                              value={examDisplay}
                              onChange={(e) => {
                                const clean = e.target.value.replace(/[^0-9]/g, "");
                                const num = parseInt(clean, 10);
                                const capped = isNaN(num) ? "" : String(Math.min(60, num));
                                setDraftScores((prev) => ({
                                  ...prev,
                                  [examKey]: capped,
                                }));
                              }}
                              onFocus={(e) => {
                                e.target.select();
                                setSelectedCell({
                                  coord: `${examCol}${rowNum}`,
                                  studentName: stu.name,
                                  label: `${subj} Exam Score`,
                                  formula: String(score.exam),
                                  value: curExam,
                                });
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  handleSaveAllDraftScores();
                                }
                              }}
                              className={`w-12 h-8 mx-auto text-center font-mono-code tabular-nums text-xs rounded-lg transition-all focus:outline-none focus:ring-2 focus:ring-blue-500/80 focus:border-blue-400 ${
                                isExamModified
                                  ? "bg-blue-500/15 text-blue-200 border border-blue-400/70 font-semibold"
                                  : isExamLowConfidence
                                  ? "bg-rose-950/80 text-rose-100 border border-rose-500 font-semibold ring-1 ring-rose-500/60 cursor-pointer"
                                  : "bg-[#0B0F19]/85 hover:bg-[#1E293B] text-[#F8FAFC] border border-slate-700/80 font-medium"
                              }`}
                              title={
                                isExamLowConfidence
                                  ? `REVIEW_REQUIRED: Confidence < 85% (${examConfVal !== undefined ? Math.round(examConfVal * 100) : 74}%) - Double-check against handwritten sheet before generating final PDF`
                                  : `${stu.name} - ${subj} Exam Mark (Max: 60)`
                              }
                            />
                            {isExamLowConfidence && (
                              <span
                                className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-rose-500"
                                title="REVIEW_REQUIRED (< 85%)"
                              />
                            )}
                          </td>

                          {/* Subject Total (=Test+Exam) */}
                          <td
                            className={`p-1.5 border-r border-white/[0.06] text-center font-mono-code tabular-nums font-semibold transition-colors cursor-pointer ${
                              isTestModified || isExamModified
                                ? "bg-blue-500/10 text-blue-300"
                                : "bg-white/[0.02]"
                            }`}
                            title={`${stu.name}'s ${subj} Total: ${liveTotal}. Calculated from Test + Exam.`}
                            onClick={() => {
                              setSelectedCell({
                                coord: `${totalCol}${rowNum}`,
                                studentName: stu.name,
                                label: `${subj} Total Formula`,
                                formula: `=${testCol}${rowNum}+${examCol}${rowNum}`,
                                value: liveTotal,
                              });
                            }}
                          >
                            <div className="flex items-center justify-center gap-1">
                              <span
                                className={
                                  isTestModified || isExamModified
                                    ? "text-blue-300 font-bold"
                                    : liveTotal >= 75
                                    ? "text-emerald-400"
                                    : liveTotal >= 50
                                    ? "text-slate-100"
                                    : "text-rose-400"
                                }
                              >
                                {liveTotal}
                              </span>
                              {(isTestModified || isExamModified) && (
                                <span
                                  className="w-1.5 h-1.5 rounded-full bg-blue-400"
                                  title="Unsaved calculation"
                                />
                              )}
                            </div>
                          </td>

                          {/* Grade Pill Badge */}
                          <td className="p-1.5 border-r border-white/[0.08] text-center">
                            {subComp?.total && subComp.total > 0 ? (
                              <span
                                className={`inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-mono-code tabular-nums font-semibold border select-none ${getGradePillClass(
                                  subComp.grade
                                )}`}
                              >
                                {subComp.grade}
                              </span>
                            ) : (
                              <span className="text-slate-600 font-mono-code">-</span>
                            )}
                          </td>
                        </React.Fragment>
                      );
                    })}

                    {/* Grand Total */}
                    <td
                      className="p-2 border-r border-white/[0.08] text-center font-mono-code tabular-nums font-bold text-blue-300 bg-white/[0.02] cursor-pointer"
                      onClick={() =>
                        setSelectedCell({
                          coord: `GT${rowNum}`,
                          studentName: stu.name,
                          label: "Grand Total Formula",
                          formula: `=SUM(${subjects
                            .map((_, i) => `${getColLetter(5 + i * 4)}${rowNum}`)
                            .join(",")})`,
                          value: comp?.grandTotal || 0,
                        })
                      }
                    >
                      {comp?.grandTotal && comp.grandTotal > 0 ? comp.grandTotal : ""}
                    </td>

                    {/* Class Average % */}
                    <td
                      className="p-2 border-r border-white/[0.08] text-center font-mono-code tabular-nums font-semibold text-slate-200 bg-white/[0.02] cursor-pointer"
                      onClick={() =>
                        setSelectedCell({
                          coord: `AVG${rowNum}`,
                          studentName: stu.name,
                          label: "Student Average %",
                          formula: `=GT${rowNum}/${subjects.length}`,
                          value: `${comp?.averagePercentage || 0}%`,
                        })
                      }
                    >
                      {comp?.grandTotal && comp.grandTotal > 0 ? `${comp.averagePercentage}%` : ""}
                    </td>

                    {/* Final Class Position with Automatic Tie-Skipping */}
                    <td
                      className="p-2 border-r border-white/[0.08] text-center font-mono-code tabular-nums font-semibold bg-blue-500/[0.04] cursor-pointer"
                      onClick={() =>
                        setSelectedCell({
                          coord: `POS${rowNum}`,
                          studentName: stu.name,
                          label: "Competition Rank Formula (Tie-Skipping)",
                          formula: `=RANK(GT${rowNum}, $GT$2:$GT$${students.length + 1}, 0)`,
                          value: `${getOrdinal(comp?.classPosition || 0)}${
                            comp?.isTiedPosition ? " [Tied]" : ""
                          }`,
                        })
                      }
                    >
                      {comp?.grandTotal && comp.grandTotal > 0 ? (
                        <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 text-[11px] select-none">
                          <span>{getOrdinal(comp?.classPosition || 0)}</span>
                          {comp?.isTiedPosition && (
                            <span className="text-[9px] text-blue-400 font-bold uppercase">
                              Tied
                            </span>
                          )}
                        </div>
                      ) : null}
                    </td>

                    {/* Remarks & Quick Card Trigger */}
                    <td className="p-2 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="text-[11px] text-slate-400 hidden xl:inline truncate max-w-[110px]">
                          {comp?.overallClassification}
                        </span>
                        <button
                          onClick={() => onNavigateToReportCards(stu.id)}
                          className="btn-secondary-outline min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] cursor-pointer"
                        >
                          View Card
                        </button>
                        <button
                          onClick={() => onRemoveStudent(stu.id)}
                          title="Delete student row"
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }))}
            </tbody>

            {/* Table Footer: Class Summary & Highest / Lowest Formulas */}
            {students.length > 0 && (
              <tfoot className="bg-[#0F172A] border-t border-white/[0.12] text-slate-300 font-mono-code tabular-nums text-[11px]">
                {/* Class Average Row */}
                <tr>
                  <td className="p-2 w-9 min-w-[36px] max-w-[36px] sm:w-12 sm:min-w-[48px] sm:max-w-[48px] text-center bg-[#0B0F19] text-slate-400 font-semibold border-r border-white/[0.08] sticky left-0 z-10">
                    AVG
                  </td>
                  <td className="p-2 w-[136px] min-w-[136px] sm:w-[225px] sm:min-w-[225px] font-semibold text-[#F8FAFC] border-r border-white/[0.08] sticky left-9 sm:left-12 z-10 bg-[#0F172A] shadow-[4px_0_10px_rgba(0,0,0,0.4)] font-sans-ui">
                    Class Average
                  </td>
                  <td className="p-2 text-center border-r border-white/[0.08] text-slate-500">-</td>

                  {subjects.map((subj) => (
                    <React.Fragment key={`${subj}-avg-row`}>
                      <td colSpan={2} className="p-2 text-center border-r border-white/[0.06] text-slate-400">
                        Mean
                      </td>
                      <td className="p-2 text-center border-r border-white/[0.06] font-semibold text-blue-300 bg-white/[0.03]">
                        {subjectAverages[subj] || 0}
                      </td>
                      <td className="p-2 text-center border-r border-white/[0.08] text-slate-500">-</td>
                    </React.Fragment>
                  ))}

                  <td className="p-2 text-center border-r border-white/[0.08] font-semibold text-blue-300">
                    -
                  </td>
                  <td className="p-2 text-center border-r border-white/[0.08] font-bold text-emerald-400">
                    {classAverage}%
                  </td>
                  <td className="p-2 text-center border-r border-white/[0.08] text-slate-400">
                    {students.length} Total
                  </td>
                  <td className="p-2 text-center text-slate-500">Benchmark</td>
                </tr>

                {/* Subject Highest Row */}
                <tr className="bg-[#0B0F19] text-[10px]">
                  <td className="p-1.5 w-9 min-w-[36px] max-w-[36px] sm:w-12 sm:min-w-[48px] sm:max-w-[48px] text-center text-slate-500 border-r border-white/[0.08] sticky left-0 z-10 bg-[#0B0F19]">MAX</td>
                  <td className="p-1.5 w-[136px] min-w-[136px] sm:w-[225px] sm:min-w-[225px] font-medium text-emerald-400 border-r border-white/[0.08] sticky left-9 sm:left-12 z-10 bg-[#0B0F19] shadow-[4px_0_10px_rgba(0,0,0,0.4)] font-sans-ui">
                    Highest Mark
                  </td>
                  <td className="p-1.5 text-center border-r border-white/[0.08] text-slate-600">-</td>

                  {subjects.map((subj) => (
                    <React.Fragment key={`${subj}-max-row`}>
                      <td colSpan={2} className="p-1.5 text-center border-r border-white/[0.06] text-slate-500">
                        Top
                      </td>
                      <td className="p-1.5 text-center border-r border-white/[0.06] font-semibold text-emerald-400">
                        {subjectHighest[subj] || 0}
                      </td>
                      <td className="p-1.5 text-center border-r border-white/[0.08] text-slate-600">-</td>
                    </React.Fragment>
                  ))}

                  <td colSpan={4} className="p-1.5 text-center text-slate-500 font-sans-ui">
                    Auto-synchronized with official report cards
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* The container carrying "Dynamic Google Sheet Matrix" and other buttons brought down AFTER the calculated sheet */}
      {matrixControlsContainer}
    </>
  )}

      {/* TAB 3: Analytics, Grading Scale & Competition Tie-Skipping */}
      {activeMatrixTab === "analytics" && (
        <div className="space-y-6">
          {/* Top Performers Podium */}
          <div className="bg-[#111827] p-5 sm:p-6 rounded-2xl border border-white/[0.08] shadow-xl space-y-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-[#F8FAFC] font-display">Class Honors Podium</h3>
                  <p className="text-xs text-slate-400">Top ranking students evaluated across all subjects</p>
                </div>
              </div>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-medium font-mono-code tabular-nums bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 select-none">
                Class Average: {classAverage.toFixed(1)}%
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
              {computedStudents
                .filter((s) => s.classPosition <= 3)
                .slice(0, 3)
                .map((student, idx) => {
                  const rankLabel = idx === 0 ? "1st" : idx === 1 ? "2nd" : "3rd";
                  const borderColor = idx === 0 ? "border-blue-500/40" : "border-white/[0.08]";
                  return (
                    <div
                      key={`top-card-${student.id}-${idx}`}
                      className={`p-4 rounded-xl bg-[#0B0F19] border ${borderColor} flex flex-col justify-between gap-3`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold font-mono-code px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                          {rankLabel} Position
                        </span>
                        <span className="text-xs font-semibold text-emerald-400 font-mono-code tabular-nums">
                          {student.averagePercentage.toFixed(1)}%
                        </span>
                      </div>
                      <div>
                        <h4 className="font-semibold text-[#F8FAFC] text-sm truncate font-display">{student.name}</h4>
                        <p className="text-xs text-slate-400 mt-0.5 font-mono-code tabular-nums">
                          Grand Total: <strong className="text-slate-200">{student.grandTotal}</strong> pts
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onNavigateToReportCards(student.id)}
                        className="mt-1 w-full btn-secondary-outline min-h-[38px] py-2 rounded-lg text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5 text-blue-400" />
                        <span>View Card</span>
                      </button>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Tie-Skipping Explanation & Mathematical Architecture Callout */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-[#111827] p-5 rounded-xl border border-white/[0.08] flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <TrendingUp className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <h4 className="font-semibold text-white font-display mb-1">Standard Competition Ranking</h4>
                <p className="text-slate-400 leading-relaxed">
                  When students tie for a rank, identical positions are assigned (e.g. 2nd and 2nd), and subsequent positions are <strong>automatically skipped</strong> (jumping to 4th).
                </p>
              </div>
            </div>

            <div className="bg-[#111827] p-5 rounded-xl border border-white/[0.08] flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                <Calculator className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <h4 className="font-semibold text-white font-display mb-1">Live Formula Engine</h4>
                <p className="text-slate-400 leading-relaxed">
                  Adjust any score in the cells above. Grand Totals, Class Averages, Subject Highests, and Ranks recompute immediately across the class.
                </p>
              </div>
            </div>

            <div className="bg-[#111827] p-5 rounded-xl border border-white/[0.08] flex items-start gap-3">
              <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="text-xs">
                <h4 className="font-semibold text-white font-display mb-1">Dynamic Column Expansion</h4>
                <p className="text-slate-400 leading-relaxed">
                  New subjects detected during scan or added manually automatically create Test, Exam, Total, and Grade columns on the fly.
                </p>
              </div>
            </div>
          </div>

          {/* Official WAEC / Nigerian 9-Point Grading Scale Benchmark */}
          <div className="bg-[#111827] p-5 sm:p-6 rounded-2xl border border-white/[0.08] shadow-xl space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <FileSpreadsheet className="w-4 h-4" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white font-display">WAEC / Nigerian 9-Point Grading Standard</h4>
                <p className="text-xs text-slate-400">Official benchmark scale used for report cards and broadsheet letters</p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse font-sans-ui">
                <thead>
                  <tr className="bg-[#0B0F19] text-slate-300 border-b border-white/[0.08] font-mono-code text-[11px]">
                    <th className="p-2.5">Grade</th>
                    <th className="p-2.5">Score Range</th>
                    <th className="p-2.5">Remark</th>
                    <th className="p-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.06] text-slate-200 text-xs">
                  <tr className="hover:bg-white/[0.03]">
                    <td className="p-2.5 font-bold text-emerald-400 font-mono-code">A1</td>
                    <td className="p-2.5 font-mono-code tabular-nums">75% - 100%</td>
                    <td className="p-2.5 font-medium">Excellent</td>
                    <td className="p-2.5"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-950 text-emerald-300 border border-emerald-800 select-none">Distinction</span></td>
                  </tr>
                  <tr className="hover:bg-white/[0.03]">
                    <td className="p-2.5 font-bold text-emerald-300 font-mono-code">B2</td>
                    <td className="p-2.5 font-mono-code tabular-nums">70% - 74%</td>
                    <td className="p-2.5 font-medium">Very Good</td>
                    <td className="p-2.5"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-emerald-950 text-emerald-300 border border-emerald-800 select-none">Distinction</span></td>
                  </tr>
                  <tr className="hover:bg-white/[0.03]">
                    <td className="p-2.5 font-bold text-blue-300 font-mono-code">B3</td>
                    <td className="p-2.5 font-mono-code tabular-nums">65% - 69%</td>
                    <td className="p-2.5 font-medium">Good</td>
                    <td className="p-2.5"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-blue-950 text-blue-300 border border-blue-800 select-none">Credit</span></td>
                  </tr>
                  <tr className="hover:bg-white/[0.03]">
                    <td className="p-2.5 font-bold text-sky-300 font-mono-code">C4 - C6</td>
                    <td className="p-2.5 font-mono-code tabular-nums">50% - 64%</td>
                    <td className="p-2.5 font-medium">Credit / Average</td>
                    <td className="p-2.5"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-sky-950 text-sky-300 border border-sky-800 select-none">Credit</span></td>
                  </tr>
                  <tr className="hover:bg-white/[0.03]">
                    <td className="p-2.5 font-bold text-slate-300 font-mono-code">D7 - E8</td>
                    <td className="p-2.5 font-mono-code tabular-nums">40% - 49%</td>
                    <td className="p-2.5 font-medium">Pass</td>
                    <td className="p-2.5"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-800 text-slate-300 border border-slate-700 select-none">Pass</span></td>
                  </tr>
                  <tr className="hover:bg-white/[0.03]">
                    <td className="p-2.5 font-bold text-rose-400 font-mono-code">F9</td>
                    <td className="p-2.5 font-mono-code tabular-nums">0% - 39%</td>
                    <td className="p-2.5 font-medium">Fail</td>
                    <td className="p-2.5"><span className="px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-rose-950 text-rose-300 border border-rose-800 select-none">Needs Remediation</span></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          {matrixControlsContainer}
        </div>
      )}

      {/* Add New Subject Modal */}
      {showAddSubjectModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 bg-black/80 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowAddSubjectModal(false);
          }}
        >
          <div
            className="bg-[#111827] border-t sm:border border-white/[0.08] rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 max-w-md w-full shadow-2xl space-y-4 animate-in fade-in slide-in-from-bottom-8 sm:slide-in-from-bottom-0 duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto sm:hidden shrink-0" />
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <Plus className="w-4 h-4" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white font-display">Add Subject Column</h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSubjectModal(false)}
                className="min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Enter the subject name. The engine will build Test (40), Exam (60), Total (100), and Grade columns on the fly for every student.
            </p>
            <form onSubmit={handleAddNewSubjectSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Subject Name
                </label>
                <input
                  type="text"
                  value={newSubjectInput}
                  onChange={(e) => setNewSubjectInput(e.target.value)}
                  placeholder="e.g. Further Mathematics, Visual Arts, Music"
                  className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                  autoFocus
                />
              </div>
              <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setShowAddSubjectModal(false)}
                  className="btn-secondary-outline min-h-[44px] px-4 py-2.5 rounded-xl text-xs sm:text-sm cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newSubjectInput.trim()}
                  className="btn-primary-blue min-h-[44px] px-5 py-2.5 rounded-xl text-xs sm:text-sm disabled:opacity-50 cursor-pointer"
                >
                  Create Columns
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Generated Sheets & Sync Logs Modal */}
      {showSyncLogsModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200"
          onClick={() => setShowSyncLogsModal(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[85vh] overflow-y-auto bg-[#111827] border border-white/[0.08] rounded-2xl shadow-2xl p-5 sm:p-6 space-y-4 text-slate-100"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <History className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white font-display">Generated Google Sheets & Sync History</h3>
                  <p className="text-xs text-slate-400">
                    Saved in your school's isolated Google Drive folder with zero quota issues
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowSyncLogsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {isLoadingSyncLogs ? (
              <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
                <Loader2 className="w-6 h-6 animate-spin text-blue-400" />
                <span className="text-xs">Loading sync records...</span>
              </div>
            ) : syncLogs.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#0B0F19] border border-white/[0.08] mx-auto flex items-center justify-center text-slate-400">
                  <FileSpreadsheet className="w-6 h-6" />
                </div>
                <div>
                  <h4 className="text-sm font-semibold text-white font-display">No Generated Sheets Found Yet</h4>
                  <p className="text-xs text-slate-400 max-w-md mx-auto mt-1">
                    When you click "Sync Sheets", your master broadsheet will automatically be created in your school's Google Drive folder and logged here.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowSyncLogsModal(false);
                    handleExportToLiveGoogleSheet();
                  }}
                  className="btn-primary-blue px-4 py-2 rounded-xl text-xs cursor-pointer"
                >
                  Sync Now to School Drive
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                <div className="text-xs font-semibold text-slate-400 uppercase tracking-wider">
                  Audit History ({syncLogs.length} {syncLogs.length === 1 ? "sheet" : "sheets"})
                </div>
                <div className="space-y-2.5">
                  {syncLogs.map((log, lIdx) => (
                    <div
                      key={`synclog-${log.id}-${lIdx}`}
                      className="p-3.5 rounded-xl bg-[#0B0F19] border border-white/[0.08] hover:border-blue-500/40 transition-colors flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="font-bold text-sm text-white flex items-center gap-2">
                          <span className="truncate">{log.sheet_title || "Assessment Broadsheet"}</span>
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-mono-code font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 shrink-0 select-none">
                            {log.class_name}
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>Term: <strong className="text-slate-200">{log.term}</strong></span>
                          <span className="tabular-nums">Students: <strong className="text-slate-200">{log.student_count || 0}</strong></span>
                          <span>Synced: <strong className="text-slate-200">{new Date(log.synced_at).toLocaleString()}</strong></span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                        <a
                          href={log.generated_sheet_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-secondary-outline px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5"
                        >
                          <span>Open Sheet</span>
                          <ExternalLink className="w-3.5 h-3.5 text-blue-400" />
                        </a>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(log.generated_sheet_url);
                          }}
                          className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-colors cursor-pointer"
                          title="Copy Sheet URL"
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Individual Student Result Sheets Modal */}
      {showIndividualSheetsModal && googleSheetResult?.individualSheets && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-[#111827] border border-white/[0.08] rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
            {/* Header */}
            <div className="p-4 sm:p-5 border-b border-white/[0.08] flex items-center justify-between bg-[#0B0F19]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-white text-base font-display">
                    Individual Student Result Sheets
                  </h3>
                  <p className="text-xs text-emerald-300/90 tabular-nums">
                    {googleSheetResult.individualSheets.length} student sheets generated & saved in your Google Drive folder
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowIndividualSheetsModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Folder Quick Access Bar */}
            {googleSheetResult.folderUrl && (
              <div className="px-5 py-3 bg-[#0F172A] border-b border-white/[0.08] flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 text-slate-300">
                  <Folder className="w-4 h-4 text-blue-400 shrink-0" />
                  <span>
                    Location: <strong className="text-white">{googleSheetResult.folderName || "School Records Folder"}</strong>
                  </span>
                </div>
                <a
                  href={googleSheetResult.folderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary-blue px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5"
                >
                  <span>Open Folder in Drive</span>
                  <ExternalLink className="w-3 h-3 text-white" />
                </a>
              </div>
            )}

            {/* Student List */}
            <div className="p-4 sm:p-5 overflow-y-auto space-y-2.5 max-h-[55vh]">
              {googleSheetResult.individualSheets.map((item, idx) => (
                <div
                  key={`stu-sheet-${item.studentId || idx}`}
                  className="p-3 rounded-xl bg-[#0B0F19] border border-white/[0.08] hover:border-emerald-500/40 flex items-center justify-between gap-3 transition-colors"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-7 h-7 rounded-lg bg-slate-800 flex items-center justify-center text-xs font-mono-code tabular-nums font-bold text-slate-300 shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-sm text-white truncate">
                        {item.studentName}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {item.title}
                      </div>
                    </div>
                  </div>

                  <a
                    href={item.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-secondary-outline px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0"
                  >
                    <span>Open Sheet</span>
                    <ExternalLink className="w-3 h-3 text-blue-400" />
                  </a>
                </div>
              ))}
            </div>

            {/* Footer */}
            <div className="p-4 border-t border-white/[0.08] bg-[#0B0F19] flex items-center justify-between">
              <a
                href={googleSheetResult.spreadsheetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1.5"
              >
                <span>Open Master Broadsheet</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
              <button
                type="button"
                onClick={() => setShowIndividualSheetsModal(false)}
                className="btn-secondary-outline px-4 py-2 rounded-xl text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 12. Toast Notification When Score is Saved & Recalculated */}
      {recalcToast && (
        <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 max-w-md w-[92%] bg-emerald-950/95 border border-emerald-500/50 text-emerald-100 p-3.5 rounded-2xl shadow-2xl flex items-center justify-between gap-3 animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center text-emerald-300 shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div className="min-w-0 text-xs">
              <div className="font-bold text-white truncate">
                Saved &amp; Recalculated!
              </div>
              <div className="text-emerald-200 text-[11px] truncate tabular-nums">
                {recalcToast.studentName}: {recalcToast.subject} = <span className="font-bold text-white">{recalcToast.total}/100</span> ({recalcToast.grade} {recalcToast.remarks}). Positions updated.
              </div>
            </div>
          </div>
          <button
            onClick={() => setRecalcToast(null)}
            className="p-1 rounded-lg hover:bg-emerald-900/60 text-emerald-300 shrink-0 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

    </div>
  );
};
