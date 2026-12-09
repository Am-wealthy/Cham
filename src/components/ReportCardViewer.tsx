import React, { useState, useMemo, useEffect } from "react";
import {
  Award,
  ChevronLeft,
  ChevronRight,
  Printer,
  Sparkles,
  Download,
  Calendar,
  CheckCircle,
  Star,
  ShieldCheck,
  User,
  GraduationCap,
  Eye,
  FileSpreadsheet,
  ExternalLink,
  Loader2,
  Check,
  AlertCircle,
  Clock,
  Trash2,
  RefreshCw,
  X,
} from "lucide-react";
import { StudentComputed, StudentRaw, ClassMetadata } from "../types";
import { getOrdinal, computeAnnualClassResults, findMatchingStudentInRoster } from "../utils/gradeEngine";
import { getSchoolScopedData, getActiveSchool } from "../utils/supabaseClient";
import { SAMPLE_CREST_SVGS } from "./SchoolAuthModal";
import { downloadResultsPdf } from "../utils/pdfExportService";
import {
  requestGoogleAccessToken,
  exportToGoogleSheet,
  extractSpreadsheetId,
} from "../utils/googleSheetsService";
import {
  registerAnnualResultGeneration,
  getAnnualRetentionStatus,
  purgeClassResultsEverywhere,
} from "../utils/sessionRetentionManager";
import { isPaymentCompleted } from "../utils/paymentSecurity";
import { PaymentBlockedGate } from "./PaymentBlockedGate";
import { safeDispatchEvent } from "../utils/safeEvents";

interface ReportCardViewerProps {
  students: StudentComputed[];
  rawStudents?: StudentRaw[];
  metadata: ClassMetadata;
  selectedStudentId?: string;
  subjects: string[];
  classAverage: number;
  onNavigateToMatrix: () => void;
  adminSheetUrl?: string;
  hasPaidSubscription?: boolean;
  onOpenPaymentModal?: () => void;
  onUpdateTermScore?: (
    studentId: string,
    subject: string,
    term: "term1" | "term2",
    score: number
  ) => void;
  isActive?: boolean;
}

export const ReportCardViewer: React.FC<ReportCardViewerProps> = ({
  students,
  rawStudents,
  metadata,
  selectedStudentId,
  subjects,
  classAverage,
  onNavigateToMatrix,
  adminSheetUrl,
  hasPaidSubscription = false,
  onOpenPaymentModal,
  isActive = true,
}) => {
  const [currentStudentIndex, setCurrentStudentIndex] = useState<number>(() => {
    if (selectedStudentId) {
      const found = students.findIndex((s) => s.id === selectedStudentId);
      return found >= 0 ? found : 0;
    }
    return 0;
  });

  const [printAllMode, setPrintAllMode] = useState<boolean>(false);
  const [cardTemplate, setCardTemplate] = useState<"eagles-mind" | "luxury-gold">("eagles-mind");
  const [themeMode, setThemeMode] = useState<"screen-gold" | "print-light">("screen-gold");
  const [isExportingToSheets, setIsExportingToSheets] = useState<boolean>(false);
  const [googleSheetResult, setGoogleSheetResult] = useState<{
    spreadsheetId: string;
    spreadsheetUrl: string;
  } | null>(null);
  const [sheetsSyncError, setSheetsSyncError] = useState<string | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);

  const schoolId = metadata.schoolId || "";
  const className = metadata.className || "";

  // STRICT PAYMENT GATE CHECK: If user has not paid, conditionally show PaymentBlockedGate while preserving all hooks
  const isPaid = Boolean(hasPaidSubscription || isPaymentCompleted(schoolId, className, metadata.term));

  useEffect(() => {
    if (isActive && !isPaid && onOpenPaymentModal) {
      onOpenPaymentModal();
    }
  }, [isActive, isPaid, onOpenPaymentModal]);

  // Pull matching student rosters from 1st and 2nd term storage
  const storedTerm1: StudentRaw[] = useMemo(() => {
    const key1 = `class_term_${className}_1st_term`.toLowerCase().replace(/[^a-z0-9]/g, "_");
    let res: StudentRaw[] = schoolId ? getSchoolScopedData<StudentRaw[]>(schoolId, key1, []) : [];
    if (!res || res.length === 0) {
      try {
        const local = localStorage.getItem(`tp_${key1}`);
        if (local) res = JSON.parse(local);
      } catch {}
    }
    return Array.isArray(res) ? res : [];
  }, [schoolId, className]);

  const storedTerm2: StudentRaw[] = useMemo(() => {
    const key2 = `class_term_${className}_2nd_term`.toLowerCase().replace(/[^a-z0-9]/g, "_");
    let res: StudentRaw[] = schoolId ? getSchoolScopedData<StudentRaw[]>(schoolId, key2, []) : [];
    if (!res || res.length === 0) {
      try {
        const local = localStorage.getItem(`tp_${key2}`);
        if (local) res = JSON.parse(local);
      } catch {}
    }
    return Array.isArray(res) ? res : [];
  }, [schoolId, className]);

  // Merge rawStudents with term 1 and 2 scores resolved from class storage
  const effectiveRawStudents: StudentRaw[] = useMemo(() => {
    const base =
      rawStudents && rawStudents.length > 0
        ? rawStudents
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

    return base.map((s) => {
      // Find term 1 scores for this student using resilient fuzzy matching (handles typos/misspellings)
      let term1Scores = s.term1Scores ? { ...s.term1Scores } : {};
      if (Object.keys(term1Scores).length === 0 && Array.isArray(storedTerm1) && storedTerm1.length > 0) {
        const match1 = findMatchingStudentInRoster(s, storedTerm1);
        if (match1 && match1.scores) {
          Object.entries(match1.scores).forEach(([subj, sc]) => {
            term1Scores[subj] = (Number(sc?.test) || 0) + (Number(sc?.exam) || 0);
          });
        }
      }

      // Find term 2 scores for this student using resilient fuzzy matching (handles typos/misspellings)
      let term2Scores = s.term2Scores ? { ...s.term2Scores } : {};
      if (Object.keys(term2Scores).length === 0 && Array.isArray(storedTerm2) && storedTerm2.length > 0) {
        const match2 = findMatchingStudentInRoster(s, storedTerm2);
        if (match2 && match2.scores) {
          Object.entries(match2.scores).forEach(([subj, sc]) => {
            term2Scores[subj] = (Number(sc?.test) || 0) + (Number(sc?.exam) || 0);
          });
        }
      }

      return {
        ...s,
        term1Scores,
        term2Scores,
      };
    });
  }, [rawStudents, students, schoolId, className, storedTerm1, storedTerm2]);

  // Resolve union of all subjects across explicit subjects array, student results, and raw scores
  const resolvedSubjects = useMemo(() => {
    const set = new Set<string>();
    (subjects || []).forEach((s) => s && s.trim() && set.add(s.trim()));
    (students || []).forEach((stu) => {
      if (stu?.subjectResults) {
        Object.keys(stu.subjectResults).forEach((s) => s && s.trim() && set.add(s.trim()));
      }
    });
    if (rawStudents) {
      rawStudents.forEach((r) => {
        if (r?.scores) {
          Object.keys(r.scores).forEach((s) => s && s.trim() && set.add(s.trim()));
        }
      });
    }
    return set.size > 0 ? Array.from(set) : subjects;
  }, [subjects, students, rawStudents]);

  const annualResultsMap = useMemo(() => {
    return computeAnnualClassResults(effectiveRawStudents, students, resolvedSubjects, storedTerm1, storedTerm2);
  }, [effectiveRawStudents, students, resolvedSubjects, storedTerm1, storedTerm2]);

  // Subject ranking across students (for 1st, 2nd, 3rd per subject)
  const subjectPositionsMap = useMemo(() => {
    const map: Record<string, Record<string, string>> = {};
    resolvedSubjects.forEach((subj) => {
      map[subj] = {};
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
          map[subj][enrolled[i].id] = map[subj][enrolled[i - 1].id];
        } else {
          currentRank = i + 1;
          map[subj][enrolled[i].id] = getOrdinal(currentRank);
        }
      }
    });
    return map;
  }, [students, resolvedSubjects]);

  const isThirdTerm =
    (metadata.term || "").toLowerCase().includes("3") ||
    (metadata.term || "").toLowerCase().includes("third");

  // 10-Day Annual Results Retention Lifecycle hooks (placed at top to adhere strictly to React hook rules)
  const [retentionInfo, setRetentionInfo] = useState<any>(null);
  const [isPurgingResults, setIsPurgingResults] = useState(false);
  const [purgeSuccessMsg, setPurgeSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isThirdTerm || !schoolId || !metadata.className) return;

    // Check or register retention
    const status = getAnnualRetentionStatus(
      schoolId,
      metadata.className,
      metadata.academicYear || "2025/2026"
    );

    if (!status.record || status.record.status === "purged") {
      registerAnnualResultGeneration(
        schoolId,
        metadata.schoolName || "School",
        metadata.className,
        metadata.academicYear || "2025/2026"
      ).then(() => {
        setRetentionInfo(
          getAnnualRetentionStatus(
            schoolId,
            metadata.className,
            metadata.academicYear || "2025/2026"
          )
        );
      });
    } else {
      setRetentionInfo(status);
    }
  }, [isThirdTerm, schoolId, metadata.className, metadata.academicYear, metadata.schoolName]);

  if (!isPaid) {
    return (
      <div className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-1 sm:px-2 py-4 sm:py-6 central-content-container">
        <PaymentBlockedGate
          metadata={metadata}
          onOpenPaymentModal={onOpenPaymentModal || (() => {})}
          onBackToCapture={() => {
            safeDispatchEvent("navigate_to_tab", { tab: "capture" });
          }}
          targetViewName="Report Cards"
        />
      </div>
    );
  }

  if (!students || students.length === 0) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-2xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center mx-auto text-blue-400">
          <Award className="w-8 h-8" />
        </div>
        <h3 className="text-xl font-display font-bold text-[#F8FAFC]">No Report Cards Generated Yet</h3>
        <p className="text-sm text-slate-400 max-w-md mx-auto">
          Please upload or snap a score sheet in Step 1, or enter raw marks in the Dynamic Sheet Matrix.
        </p>
        <button
          type="button"
          onClick={onNavigateToMatrix}
          className="px-5 py-2.5 rounded-xl font-semibold text-xs btn-primary-blue text-white cursor-pointer"
        >
          Open Sheet Matrix
        </button>
      </div>
    );
  }

  const activeStudent = students[currentStudentIndex] || students[0];

  const handlePrevious = () => {
    setCurrentStudentIndex((prev) => (prev > 0 ? prev - 1 : students.length - 1));
  };

  const handleNext = () => {
    setCurrentStudentIndex((prev) => (prev < students.length - 1 ? prev + 1 : 0));
  };

  const handlePrintSingle = () => {
    setPrintAllMode(false);
    setTimeout(() => {
      window.print();
    }, 150);
  };

  const handlePrintAll = () => {
    setPrintAllMode(true);
    setTimeout(() => {
      window.print();
      setPrintAllMode(false);
    }, 200);
  };

  const handleDownloadPdf = async () => {
    if (!students || students.length === 0) return;
    setIsDownloadingPdf(true);
    try {
      await downloadResultsPdf(students, resolvedSubjects, metadata, classAverage, {
        includeBroadsheet: true,
        includeCards: true,
        annualResultsMap,
        rawStudents: effectiveRawStudents,
        storedTerm1,
        storedTerm2,
      });
    } catch (err: any) {
      console.error("Failed to generate PDF:", err);
      alert("Could not generate PDF: " + (err?.message || "Unknown error"));
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleExportToGoogleSheets = async () => {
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
      const token = await requestGoogleAccessToken(false);
      const effectiveRawStudents: StudentRaw[] =
        rawStudents && rawStudents.length > 0
          ? rawStudents
          : students.map((s) => ({
              id: s.id,
              name: s.name,
              gender: s.gender,
              scores: Object.entries(s.subjectResults).reduce((acc, [subj, res]: [string, any]) => {
                acc[subj] = { test: Number(res?.test) || 0, exam: Number(res?.exam) || 0 };
                return acc;
              }, {} as Record<string, { test: number; exam: number }>),
            }));

      const targetId = extractSpreadsheetId(adminSheetUrl || "") || undefined;

      const res = await exportToGoogleSheet({
        metadata,
        students: effectiveRawStudents,
        subjects,
        computedStudents: students,
        token,
        targetSpreadsheetId: targetId,
        targetTabName: metadata.className || "Broadsheet",
        syncStudentTabs: true,
      });
      setGoogleSheetResult(res);
    } catch (err: any) {
      console.error("Sheets export failed:", err);
      setSheetsSyncError(err?.message || "Failed to export report cards to Google Sheets.");
    } finally {
      setIsExportingToSheets(false);
    }
  };

  const handlePurgeForNextSession = async () => {
    if (
      !confirm(
        `Are you sure you want to delete all 1st term, 2nd term, 3rd term, and annual results for ${metadata.className}? This completely clears database and storage records to begin the next academic session.`
      )
    ) {
      return;
    }

    setIsPurgingResults(true);
    try {
      const res = await purgeClassResultsEverywhere(
        schoolId,
        metadata.className,
        metadata.academicYear || "2025/2026"
      );
      setPurgeSuccessMsg(res.message);
      setRetentionInfo(null);
    } catch (e: any) {
      alert("Error purging results: " + e.message);
    } finally {
      setIsPurgingResults(false);
    }
  };

  if (!isPaid) {
    return (
      <div className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-1 sm:px-2 py-4 sm:py-6 central-content-container">
        <PaymentBlockedGate
          metadata={metadata}
          onOpenPaymentModal={onOpenPaymentModal || (() => {})}
          onBackToCapture={() => {
            safeDispatchEvent("navigate_to_tab", { tab: "capture" });
          }}
          targetViewName="Report Cards"
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-1 sm:px-2 py-4 sm:py-6 space-y-4 sm:space-y-6 central-content-container">
      
      {/* 10-DAY ANNUAL SESSION RETENTION COUNTDOWN BANNER (Rule: Results stay for 10 days before deletion) */}
      {isThirdTerm && retentionInfo?.isActive && (
        <div className="no-print p-4 sm:p-5 rounded-2xl bg-[#111827] border border-blue-500/35 text-slate-200 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs animate-fade-in">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Clock className="w-4 h-4 animate-pulse" />
            </div>
            <div>
              <p className="font-bold text-white text-xs sm:text-sm flex flex-wrap items-center gap-2">
                <span>10-Day Annual Session Retention Active</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none tabular-nums">
                  {retentionInfo.timeInfo?.formattedCountdown || "10 days remaining"}
                </span>
              </p>
              <p className="text-slate-300 text-xs mt-0.5">
                All 1st, 2nd, 3rd term and annual results stay for 10 days before being automatically deleted from the database everywhere to prepare for the next academic session.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handlePurgeForNextSession}
            disabled={isPurgingResults}
            className="px-3.5 py-2 rounded-xl bg-rose-950/80 hover:bg-rose-900 border border-rose-500/40 text-rose-200 text-xs font-semibold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <Trash2 className="w-3.5 h-3.5 text-rose-400" />
            <span>{isPurgingResults ? "Resetting Session..." : "Purge Now for Next Session"}</span>
          </button>
        </div>
      )}

      {purgeSuccessMsg && (
        <div className="no-print p-4 rounded-xl bg-[#111827] border border-emerald-500/40 text-emerald-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>{purgeSuccessMsg}</span>
          </div>
          <button
            type="button"
            onClick={() => setPurgeSuccessMsg(null)}
            className="text-emerald-400 hover:text-white font-semibold text-xs cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Navigation & Controls (Hidden in Print) */}
      <div className="no-print bg-[#111827] border border-white/[0.08] rounded-2xl p-4 sm:p-5 flex flex-col gap-3.5">
        {/* Student Selector Switcher */}
        <div className="flex items-center gap-2 sm:gap-3 w-full">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handlePrevious}
              className="btn-secondary-outline min-w-[44px] min-h-[44px] p-2.5 rounded-xl flex items-center justify-center cursor-pointer"
              title="Previous Student"
              aria-label="Previous Student"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="btn-secondary-outline min-w-[44px] min-h-[44px] p-2.5 rounded-xl flex items-center justify-center cursor-pointer"
              title="Next Student"
              aria-label="Next Student"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="relative flex-1 sm:flex-initial">
            <select
              aria-label="Select Student Report Card"
              value={activeStudent.id}
              onChange={(e) => {
                const idx = students.findIndex((s) => s.id === e.target.value);
                if (idx >= 0) setCurrentStudentIndex(idx);
              }}
              className="w-full sm:w-auto h-11 px-3.5 py-2 rounded-xl bg-[#0B0F19] text-[#F8FAFC] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 text-sm sm:text-xs font-semibold font-mono-code tabular-nums focus:outline-none appearance-none pr-8 cursor-pointer"
            >
              {students.map((s, idx) => (
                <option key={`opt-${s.id}-${idx}`} value={s.id} className="bg-[#111827] text-white">
                  {idx + 1}. {s.name} — {getOrdinal(s.classPosition)} ({s.averagePercentage}%)
                  {s.isTiedPosition ? " [Tied]" : ""}
                </option>
              ))}
            </select>
          </div>

          <span className="text-xs text-slate-400 hidden lg:inline shrink-0 font-mono-code tabular-nums">
            <strong className="text-[#F8FAFC]">{currentStudentIndex + 1}</strong> of{" "}
            <strong className="text-[#F8FAFC]">{students.length}</strong>
          </span>
        </div>

        {/* Action Buttons Toolbar */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 w-full pt-1">
          {/* 1. Template Switcher */}
          <div className="col-span-2 sm:col-span-1 bg-[#0B0F19] p-1 rounded-xl border border-white/[0.08] flex items-center text-xs min-h-[44px] h-[44px]">
            <button
              type="button"
              onClick={() => setCardTemplate("eagles-mind")}
              className={`flex-1 px-2.5 py-1.5 h-full rounded-lg transition-all text-xs font-semibold cursor-pointer whitespace-nowrap ${
                cardTemplate === "eagles-mind"
                  ? "bg-[#2563EB] text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Official
            </button>
            <button
              type="button"
              onClick={() => setCardTemplate("luxury-gold")}
              className={`flex-1 px-2.5 py-1.5 h-full rounded-lg transition-all text-xs font-semibold cursor-pointer whitespace-nowrap ${
                cardTemplate === "luxury-gold"
                  ? "bg-[#2563EB] text-white shadow-sm"
                  : "text-slate-400 hover:text-slate-200"
              }`}
            >
              Executive
            </button>
          </div>

          {/* 2. Sync to Admin Sheet */}
          <button
            type="button"
            onClick={handleExportToGoogleSheets}
            disabled={isExportingToSheets}
            className="btn-secondary-outline w-full min-h-[44px] h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            title={
              adminSheetUrl
                ? "Sync full broadsheet and student report cards directly into the Admin's Google Sheet"
                : "Create Google Sheet with individual tabs for every student"
            }
          >
            {isExportingToSheets ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-400" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
            )}
            <span className="truncate">
              {isExportingToSheets
                ? "Syncing..."
                : adminSheetUrl
                ? "Sync Admin"
                : "Sync Sheet"}
            </span>
          </button>

          {/* 3. Download PDF */}
          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            className="btn-secondary-outline w-full min-h-[44px] h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            title="Download official broadsheet and all student report cards as PDF with school logo and annual results"
          >
            {isDownloadingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-400" />
            ) : (
              <Download className="w-3.5 h-3.5 text-blue-400" />
            )}
            <span className="truncate">{isDownloadingPdf ? "Building..." : "Download PDF"}</span>
          </button>

          {/* 4. Print Current Card */}
          <button
            type="button"
            onClick={handlePrintSingle}
            className="btn-secondary-outline w-full min-h-[44px] h-[44px] px-3 py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-blue-400" />
            <span className="truncate">Print Single</span>
          </button>

          {/* 5. Print All Cards (Single Primary Royal Blue CTA) */}
          <button
            type="button"
            onClick={handlePrintAll}
            className="w-full min-h-[44px] h-[44px] px-3 py-2 rounded-xl text-xs font-semibold btn-primary-blue text-white active:scale-[0.98] flex items-center justify-center gap-1.5 transition-all cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 text-white" />
            <span className="truncate font-mono-code tabular-nums">Print All ({students.length})</span>
          </button>

          {/* 6. Return to Matrix */}
          <button
            type="button"
            onClick={onNavigateToMatrix}
            className="btn-secondary-outline w-full min-h-[44px] h-[44px] px-3 py-2 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            title="Return to Sheet Matrix"
            aria-label="Return to Sheet Matrix"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
            <span className="truncate text-xs font-semibold">Sheet Matrix</span>
          </button>
        </div>
      </div>

      {/* Google Sheets Sync Notification Banner */}
      {googleSheetResult && (
        <div className="no-print bg-[#111827] border border-emerald-500/40 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
              <Check className="w-4 h-4" />
            </div>
            <div>
              <h4 className="font-bold text-white text-sm">Google Sheet Created & Synced Successfully</h4>
              <p className="text-emerald-300">
                Created Master Broadsheet plus individual Termly Report Card tabs for all {students.length} students.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <a
              href={googleSheetResult.spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary-emerald text-white px-3.5 py-2 rounded-lg font-semibold flex items-center gap-1.5"
            >
              <span>Open in Google Sheets</span>
              <ExternalLink className="w-3.5 h-3.5 text-white" />
            </a>
            <button
              type="button"
              onClick={() => setGoogleSheetResult(null)}
              className="px-2.5 py-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 text-xs cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Google Sheets Sync Error Banner */}
      {sheetsSyncError && (
        <div className="no-print bg-[#111827] border border-rose-500/40 rounded-xl p-4 flex items-center justify-between gap-3 text-xs text-rose-200">
          <div className="flex items-center gap-2.5">
            <div className="w-2 h-2 rounded-full bg-rose-500 shrink-0" />
            <span>{sheetsSyncError}</span>
          </div>
          <button
            type="button"
            onClick={() => setSheetsSyncError(null)}
            aria-label="Dismiss sync error"
            className="text-slate-400 hover:text-white p-1.5 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* RENDER ACTIVE STUDENT REPORT CARD */}
      <div className={printAllMode ? "hidden" : "block"}>
        <SingleReportCardDocument
          student={activeStudent}
          metadata={metadata}
          subjects={subjects}
          classAverage={classAverage}
          totalStudents={students.length}
          themeMode={themeMode}
          cardTemplate={cardTemplate}
          subjectPositionsMap={subjectPositionsMap}
          annualResultsMap={annualResultsMap}
          isThirdTerm={isThirdTerm}
          effectiveRawStudents={effectiveRawStudents}
        />
      </div>

      {/* PRINT-ALL CONTAINER (Rendered during batch printing) */}
      {printAllMode && (
        <div className="space-y-8">
          {students.map((student, sIdx) => (
            <div key={`print-card-${student.id}-${sIdx}`} className="printable-card">
              <SingleReportCardDocument
                student={student}
                metadata={metadata}
                subjects={subjects}
                classAverage={classAverage}
                totalStudents={students.length}
                themeMode="print-light"
                cardTemplate="eagles-mind"
                subjectPositionsMap={subjectPositionsMap}
                annualResultsMap={annualResultsMap}
                isThirdTerm={isThirdTerm}
                effectiveRawStudents={effectiveRawStudents}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/* ==========================================================================
   OFFICIAL EAGLES MIND / KINGS & QUEENS REPORT CARD TEMPLATE (EXACT STRUCTURE)
   ========================================================================== */
interface EaglesMindOfficialReportCardProps {
  student: StudentComputed;
  metadata: ClassMetadata;
  subjects: string[];
  classAverage: number;
  totalStudents: number;
  subjectPositionsMap?: Record<string, Record<string, string>>;
  annualResultsMap?: Record<string, any>;
  isThirdTerm?: boolean;
  effectiveRawStudents?: StudentRaw[];
}

const EaglesMindOfficialReportCard: React.FC<EaglesMindOfficialReportCardProps> = ({
  student,
  metadata,
  subjects,
  classAverage,
  totalStudents,
  subjectPositionsMap = {},
  annualResultsMap = {},
  isThirdTerm = false,
  effectiveRawStudents = [],
}) => {
  const resolvedSubjects = useMemo(() => {
    const set = new Set<string>();
    (subjects || []).forEach((s) => s && s.trim() && set.add(s.trim()));
    if (student?.subjectResults) {
      Object.keys(student.subjectResults).forEach((s) => s && s.trim() && set.add(s.trim()));
    }
    return set.size > 0 ? Array.from(set) : subjects;
  }, [subjects, student]);

  const schoolName = metadata.schoolName?.trim()
    ? metadata.schoolName.toUpperCase()
    : "EAGLES MIND";
  const schoolAddress = metadata.schoolAddress?.trim()
    ? metadata.schoolAddress.toUpperCase()
    : "NO 1 KINGS AND QUEENS CLOSE AKUZOR NKPOR-AGU";
  const schoolLgaState =
    metadata.lga && metadata.state
      ? `${metadata.lga} ${metadata.state}`.toUpperCase()
      : "IDEMILI NORTH L.G.A ANAMBRA STATE";

  const activeSchool = typeof window !== "undefined" ? getActiveSchool() : null;
  const schoolLogo =
    (activeSchool?.schoolLogo && activeSchool.schoolLogo.trim()) ||
    (metadata.schoolLogoUrl && metadata.schoolLogoUrl.trim()) ||
    "/assets/website_logo_square.jpg";

  // Affective traits ratings (scale 1 - 5)
  const punctuality = student.behaviorTraits?.punctuality || 4;
  const attendanceRating = 5;
  const neatness = student.behaviorTraits?.neatness || 3;
  const selfControl = Math.min(5, Math.max(3, Math.round(student.averagePercentage / 22))) || 4;
  const obedience = Math.min(5, Math.max(3, Math.round(student.averagePercentage / 20))) || 4;
  const politeness = 5;
  const attentiveness = student.behaviorTraits?.attentiveness || 3;
  const publicSpeaking = student.behaviorTraits?.leadership || 4;

  return (
    <div className="w-full overflow-x-auto rounded-2xl sm:rounded-3xl border border-slate-700/50 shadow-2xl p-2 sm:p-5 lg:p-7 bg-[#0B0F15] print:p-0 print:border-none print:shadow-none print:bg-transparent">
      {/* Mobile Hint Banner */}
      <div className="md:hidden text-[11px] text-blue-300 mb-2 flex items-center gap-1.5 font-medium no-print">
        <span>Swipe table horizontally to see all columns</span>
      </div>

      <div className="bg-white text-black p-3.5 sm:p-6 lg:p-8 max-w-4xl mx-auto border-2 border-black shadow-lg printable-card font-sans">
        {/* 1. TOP HEADER: Top Crest & School Name & Address */}
        <div className="flex items-center justify-between gap-3 mb-2.5">
          <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl border border-black/20 bg-slate-50 flex items-center justify-center shrink-0 overflow-hidden shadow-sm">
            <img
              src={schoolLogo}
              alt="School Crest"
              className="w-full h-full object-contain p-1"
              onError={(e) => {
                (e.target as HTMLImageElement).src =
                  "https://i.postimg.cc/yY5xYvDn/Gemini-Generated-Image-22f6d522f6d522f6.jpg";
              }}
            />
          </div>

          <div className="text-center space-y-0.5 flex-1 min-w-0">
            <h1 className="font-extrabold text-base sm:text-lg lg:text-xl tracking-wider uppercase text-black">
              {schoolName}
            </h1>
            <p className="text-[11px] sm:text-xs font-semibold text-black uppercase">
              {schoolAddress}
            </p>
            <p className="text-[11px] sm:text-xs font-bold text-black uppercase">
              {schoolLgaState}
            </p>
          </div>

          {/* Single Left Logo - Right side uses invisible spacer for symmetry */}
          <div className="w-12 sm:w-16 shrink-0" aria-hidden="true" />
        </div>

        {/* 2. GREEN BANNER: OFFICIAL TERMLY REPORT CARD */}
        <div className="bg-[#043b22] text-white text-center py-1 sm:py-1.5 font-bold uppercase tracking-widest text-xs sm:text-sm mb-2.5 shadow-sm">
          OFFICIAL TERMLY REPORT CARD
        </div>

        {/* 3. STUDENT PROFILE & RESULTS SUMMARY GRID */}
        <div className="border border-black text-[11px] sm:text-xs mb-2.5 divide-y divide-black bg-white">
          {/* Row 1: NAME | Gender | Class */}
          <div className="grid grid-cols-12 divide-x divide-black">
            <div className="col-span-6 sm:col-span-5 p-1 font-medium flex items-center gap-1">
              <span className="font-bold">NAME:</span>
              <span className="font-extrabold uppercase truncate">{student.name}</span>
            </div>
            <div className="col-span-3 sm:col-span-3 p-1 flex items-center gap-1">
              <span className="font-bold">Gender:</span>
              <span className="uppercase font-semibold">
                {student.gender === "F" ? "FEMALE" : "MALE"}
              </span>
            </div>
            <div className="col-span-3 sm:col-span-4 p-1 flex items-center gap-1">
              <span className="font-bold">Class:</span>
              <span className="truncate font-semibold">{metadata.className || "Class Broadsheet"}</span>
            </div>
          </div>

          {/* Row 2: Term | Session | Total score | Average | Position */}
          <div className="grid grid-cols-12 divide-x divide-black text-[10px] sm:text-[11px]">
            <div className="col-span-3 sm:col-span-2 p-1 flex items-center gap-1">
              <span className="font-bold">Term:</span>
              <span className="truncate">{metadata.term || "Not Specified"}</span>
            </div>
            <div className="col-span-2 sm:col-span-2 p-1 flex items-center gap-1">
              <span className="font-bold">Session:</span>
              <span className="truncate">{metadata.academicYear || "2025/2026"}</span>
            </div>
            <div className="col-span-3 sm:col-span-3 p-1 flex items-center gap-1">
              <span className="font-bold">Total score:</span>
              <span className="font-bold">{student.grandTotal > 0 ? student.grandTotal : ""}</span>
            </div>
            <div className="col-span-2 sm:col-span-2 p-1 flex items-center gap-1">
              <span className="font-bold">Average:</span>
              <span className="font-bold">{student.grandTotal > 0 ? `${student.averagePercentage}%` : ""}</span>
            </div>
            <div className="col-span-2 sm:col-span-3 p-1 flex items-center gap-1">
              <span className="font-bold">Position:</span>
              <span className="font-bold">{student.grandTotal > 0 ? getOrdinal(student.classPosition) : ""}</span>
            </div>
          </div>

          {/* Row 3: Next Term Begins */}
          <div className="p-1 flex items-center gap-1 text-[10px] sm:text-[11px]">
            <span className="font-bold">Next Term Begins:</span>
            <span className="font-semibold">{metadata.nextTermResumption || "13/1/26"}</span>
          </div>
        </div>

        {/* 4. MAIN ACADEMIC SUBJECTS TABLE */}
        <div className="overflow-x-auto mb-1">
          <table className="w-full border-collapse border border-black text-[10px] sm:text-xs text-black">
            <thead>
              <tr className="bg-slate-50 font-bold">
                <th rowSpan={2} className="border border-black p-1 text-center min-w-[120px] sm:min-w-[170px]">
                  Subjects
                </th>
                <th colSpan={4} className="border border-black p-1 text-center">
                  Continous Assessment
                </th>
                <th className="border border-black p-1 text-center w-9 sm:w-11">C / A</th>
                <th className="border border-black p-1 text-center w-9 sm:w-11">Exam</th>
                <th className="border border-black p-1 text-center w-11 sm:w-14 font-bold">Total</th>
                <th rowSpan={2} className="border border-black p-1 text-center w-12 sm:w-14">Position</th>
                <th rowSpan={2} className="border border-black p-1 text-center w-9 sm:w-11">Grade</th>
                <th rowSpan={2} className="border border-black p-1 text-center w-16 sm:w-24">Remark</th>
              </tr>
              <tr className="bg-slate-50 font-bold text-[9px] sm:text-[11px]">
                <th className="border border-black p-0.5 text-center w-6 sm:w-8">5</th>
                <th className="border border-black p-0.5 text-center w-6 sm:w-8">10</th>
                <th className="border border-black p-0.5 text-center w-6 sm:w-8">15</th>
                <th className="border border-black p-0.5 text-center w-6 sm:w-8">10</th>
                <th className="border border-black p-0.5 text-center">40</th>
                <th className="border border-black p-0.5 text-center">60</th>
                <th className="border border-black p-0.5 text-center font-bold">100</th>
              </tr>
            </thead>
            <tbody>
              {resolvedSubjects.map((subj, idx) => {
                const res = student.subjectResults[subj];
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
                  pos = subjectPositionsMap[subj]?.[student.id] || "1st";
                }

                const testDisplay = res && res.test > 0 ? String(res.test) : "";
                const examDisplay = res && res.exam > 0 ? String(res.exam) : "";
                const totalDisplay = res && res.total > 0 ? String(res.total) : "";

                return (
                  <tr key={`subject-row-${subj}-${idx}`} className="hover:bg-slate-50/80">
                    <td className="border border-black px-1.5 py-0.5 text-left font-medium">
                      {idx + 1}. {subj}
                    </td>
                    <td className="border border-black p-0.5 text-center text-slate-700">{ca5}</td>
                    <td className="border border-black p-0.5 text-center text-slate-700">{ca10}</td>
                    <td className="border border-black p-0.5 text-center text-slate-700">{ca15}</td>
                    <td className="border border-black p-0.5 text-center text-slate-700">{ca10b}</td>
                    <td className="border border-black p-0.5 text-center font-medium">
                      {testDisplay}
                    </td>
                    <td className="border border-black p-0.5 text-center font-medium">
                      {examDisplay}
                    </td>
                    <td className="border border-black p-0.5 text-center font-bold">
                      {totalDisplay}
                    </td>
                    <td className="border border-black p-0.5 text-center text-slate-800">
                      {pos}
                    </td>
                    <td className="border border-black p-0.5 text-center font-bold">
                      {grade}
                    </td>
                    <td className="border border-black px-1 py-0.5 text-center text-[10px] sm:text-xs">
                      {remark}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* 5. KEY TO GRADES */}
        <div className="text-[10px] sm:text-[11px] text-black font-semibold mb-2 py-0.5">
          Key to Grades: A.(Distinction) = 70% &amp; above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F.(Fail) = Below 40%
        </div>

        {/* 6. AFFECTIVE & PSYCHOMOTOR GRID (Exact 2 rows x 4 columns matching screenshot) */}
        <div className="border border-black text-[10px] sm:text-[11px] mb-2">
          <div className="grid grid-cols-8 divide-x divide-black border-b border-black">
            <div className="col-span-3 sm:col-span-1 p-1">1. Punctuality</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{punctuality}</div>
            <div className="col-span-3 sm:col-span-1 p-1">3. Neatness</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{neatness}</div>
            <div className="col-span-3 sm:col-span-1 p-1">5. Obedience</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{obedience}</div>
            <div className="col-span-3 sm:col-span-1 p-1 truncate">7. Attentive...</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{attentiveness}</div>
          </div>
          <div className="grid grid-cols-8 divide-x divide-black">
            <div className="col-span-3 sm:col-span-1 p-1">2. Attendance</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{attendanceRating}</div>
            <div className="col-span-3 sm:col-span-1 p-1">4. Self Control</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{selfControl}</div>
            <div className="col-span-3 sm:col-span-1 p-1">6. Politeness</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{politeness}</div>
            <div className="col-span-3 sm:col-span-1 p-1">8. Speaking</div>
            <div className="col-span-1 sm:col-span-1 p-1 text-center font-bold">{publicSpeaking}</div>
          </div>
        </div>

        {/* 7. REMARKS AND ACCOUNT DETAILS TABLE */}
        <div className="border border-black text-[10px] sm:text-[11px] divide-y divide-black">
          <div className="p-1.5 leading-snug">
            <span className="font-bold">Form Teachers Comment:</span>{" "}
            {student.teacherRemarks ||
              "Fair performance, but capable of much better. Recommended for supervised holiday tutorials and regular revision."}
          </div>
          <div className="p-1.5 leading-snug">
            <span className="font-bold">Principal&apos;s Comment:</span>{" "}
            {student.principalRemarks ||
              "Advised to attend mandatory academic support sessions. Improvement needed to maintain grade standing."}
          </div>
          <div className="p-1.5 leading-snug">
            <span className="font-bold">Account Details:</span>{" "}
            {metadata.accountDetails ||
              (activeSchool?.schoolName
                ? `${activeSchool.schoolName} Official School Account`
                : "REGINA PACIS Official School Account")}
          </div>
        </div>

        {/* 8. THIRD TERM ANNUAL RESULT (with Four-Line Space before Annual Result) */}
        {isThirdTerm && annualResultsMap[student.id] && (
          <div className="mt-4">
            {/* Exactly 4-Line Space before putting the Annual Result under */}
            <div className="my-3 py-1.5 border-y border-dashed border-black/40 bg-slate-50/60 select-none">
              <div className="flex items-center justify-center gap-2 mb-1">
                <div className="h-px bg-black/20 flex-1" />
                <span className="text-[9px] font-mono-code uppercase font-bold text-slate-600 tracking-wider">
                  — 4 Blank Lines Spacing —
                </span>
                <div className="h-px bg-black/20 flex-1" />
              </div>
              <div className="grid grid-cols-1 gap-0.5">
                {[1, 2, 3, 4].map((ln) => (
                  <div
                    key={`line-spacer-${ln}`}
                    className="h-2 border-b border-dotted border-black/20 flex items-center justify-between px-2 text-[7.5px] text-slate-500 font-mono-code"
                  >
                    <span>Line {ln}</span>
                    <span>[Blank Space]</span>
                  </div>
                ))}
              </div>
            </div>

            {annualResultsMap[student.id].hasAnnualResult ? (
              <div className="pt-2">
                <div className="bg-[#043b22] text-white text-center py-1 sm:py-1.5 font-bold uppercase tracking-widest text-xs sm:text-sm mb-2 shadow-sm">
                  CUMULATIVE ANNUAL SESSION RECORD (1ST, 2ND &amp; 3RD TERMS)
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse border border-black text-[10px] sm:text-xs text-black">
                    <thead>
                      <tr className="bg-slate-50 font-bold">
                        <th className="border border-black p-1 text-left min-w-[120px] sm:min-w-[170px]">Subjects</th>
                        <th className="border border-black p-1 text-center w-12 sm:w-16">1st Term (100)</th>
                        <th className="border border-black p-1 text-center w-12 sm:w-16">2nd Term (100)</th>
                        <th className="border border-black p-1 text-center w-12 sm:w-16">3rd Term (100)</th>
                        <th className="border border-black p-1 text-center w-14 sm:w-18 font-bold">Total (300)</th>
                        <th className="border border-black p-1 text-center w-14 sm:w-18 font-bold">Average (100)</th>
                        <th className="border border-black p-1 text-center w-10 sm:w-12">Grade</th>
                        <th className="border border-black p-1 text-center w-16 sm:w-24">Remark</th>
                      </tr>
                    </thead>
                    <tbody>
                      {annualResultsMap[student.id].annualSubjects.map((as: any, aIdx: number) => (
                        <tr key={`ann-row-${student.id}-${as.subject}-${aIdx}`} className="hover:bg-slate-50/80">
                          <td className="border border-black px-1.5 py-0.5 text-left font-medium">
                            {aIdx + 1}. {as.subject}
                          </td>
                          <td className="border border-black p-0.5 text-center">{as.term1Score > 0 ? as.term1Score : ""}</td>
                          <td className="border border-black p-0.5 text-center">{as.term2Score > 0 ? as.term2Score : ""}</td>
                          <td className="border border-black p-0.5 text-center">{as.term3Score > 0 ? as.term3Score : ""}</td>
                          <td className="border border-black p-0.5 text-center font-bold">{as.totalScore300 > 0 ? as.totalScore300 : ""}</td>
                          <td className="border border-black p-0.5 text-center font-bold">{as.average100 > 0 ? as.average100 : ""}</td>
                          <td className="border border-black p-0.5 text-center font-bold">{as.totalScore300 > 0 ? as.grade : ""}</td>
                          <td className="border border-black px-1 py-0.5 text-center">{as.totalScore300 > 0 ? as.remark : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Key to Annual Grades */}
                <div className="text-[10px] sm:text-[11px] text-black font-semibold my-1.5">
                  Key to Grades: A.(Distinction) = 70% &amp; above, C.(Credit) = 55 - 69%, P.(Pass) = 40 - 54%, F.(Fail) = Below 40%
                </div>

                {/* Annual Summary & Promotion Status Box */}
                <div className="border border-black p-2 mt-2 bg-slate-50 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      <strong className="font-bold">Annual Grand Total:</strong>{" "}
                      <span className="font-extrabold">{annualResultsMap[student.id].annualGrandTotal}</span> / {annualResultsMap[student.id].annualSubjects.length * 300}
                    </span>
                    <span>
                      <strong className="font-bold">Annual Average:</strong>{" "}
                      <span className="font-extrabold">{annualResultsMap[student.id].annualAverage}%</span>
                    </span>
                    <span>
                      <strong className="font-bold">Annual Position:</strong>{" "}
                      <span className="font-extrabold">{getOrdinal(annualResultsMap[student.id].annualPosition)}</span>
                    </span>
                  </div>
                  <div className="px-3 py-1 rounded bg-[#043b22] text-white font-extrabold text-xs uppercase tracking-wide">
                    {annualResultsMap[student.id].promotionStatus}
                  </div>
                </div>
              </div>
          ) : (
            <div className="mt-4 pt-3 border-t-2 border-dashed border-black">
              <div className="p-2.5 bg-slate-100 border border-slate-300 rounded text-center text-black">
                <span className="font-bold text-[11px] text-slate-900 block uppercase">
                  3RD TERM ONLY — NO ANNUAL CUMULATIVE RESULT
                </span>
                <span className="text-[10px] text-slate-700 block mt-0.5">
                  Student was not enrolled across 1st, 2nd, and 3rd terms (Missing {annualResultsMap[student.id].missingTerms?.join(" & ") || "earlier term records"}). Evaluated strictly on 3rd Term Examination results above.
                </span>
              </div>
            </div>
          )}
          </div>
        )}
      </div>
    </div>
  );
};

interface SingleReportCardDocumentProps {
  student: StudentComputed;
  metadata: ClassMetadata;
  subjects: string[];
  classAverage: number;
  totalStudents: number;
  themeMode?: "screen-gold" | "print-light";
  cardTemplate?: "eagles-mind" | "luxury-gold";
  subjectPositionsMap?: Record<string, Record<string, string>>;
  annualResultsMap?: Record<string, any>;
  isThirdTerm?: boolean;
  effectiveRawStudents?: StudentRaw[];
}

const SingleReportCardDocument: React.FC<SingleReportCardDocumentProps> = ({
  student,
  metadata,
  subjects,
  classAverage,
  totalStudents,
  themeMode = "screen-gold",
  cardTemplate = "eagles-mind",
  subjectPositionsMap = {},
  annualResultsMap = {},
  isThirdTerm = false,
  effectiveRawStudents = [],
}) => {
  const resolvedSubjects = useMemo(() => {
    const set = new Set<string>();
    (subjects || []).forEach((s) => s && s.trim() && set.add(s.trim()));
    if (student?.subjectResults) {
      Object.keys(student.subjectResults).forEach((s) => s && s.trim() && set.add(s.trim()));
    }
    return set.size > 0 ? Array.from(set) : subjects;
  }, [subjects, student]);

  if (cardTemplate === "eagles-mind") {
    return (
      <EaglesMindOfficialReportCard
        student={student}
        metadata={metadata}
        subjects={resolvedSubjects}
        classAverage={classAverage}
        totalStudents={totalStudents}
        subjectPositionsMap={subjectPositionsMap}
        annualResultsMap={annualResultsMap}
        isThirdTerm={isThirdTerm}
        effectiveRawStudents={effectiveRawStudents}
      />
    );
  }

  const isPrintTheme = themeMode === "print-light";
  const activeSchool = typeof window !== "undefined" ? getActiveSchool() : null;
  const schoolLogo =
    (activeSchool?.schoolLogo && activeSchool.schoolLogo.trim()) ||
    (metadata.schoolLogoUrl && metadata.schoolLogoUrl.trim()) ||
    "/assets/website_logo_square.jpg";

  return (
    <div
      className={`rounded-3xl border transition-all duration-300 ${
        isPrintTheme
          ? "bg-white text-slate-900 border-slate-300 p-4 sm:p-8 shadow-2xl printable-card"
          : "bg-[#111827] text-slate-100 border-white/[0.08] p-3 sm:p-8 lg:p-10 shadow-2xl"
      }`}
    >
      {/* Outer Executive Framing */}
      <div
        className={`border p-3.5 sm:p-6 lg:p-8 rounded-2xl relative ${
          isPrintTheme ? "border-slate-300 bg-white" : "border-white/[0.08] bg-[#0B0F19]"
        }`}
      >
        {/* Corner Framing Accents */}
        <div className={`absolute top-2 left-2 w-4 h-4 border-t-2 border-l-2 ${isPrintTheme ? "border-blue-600" : "border-blue-500/60"}`} />
        <div className={`absolute top-2 right-2 w-4 h-4 border-t-2 border-r-2 ${isPrintTheme ? "border-blue-600" : "border-blue-500/60"}`} />
        <div className={`absolute bottom-2 left-2 w-4 h-4 border-b-2 border-l-2 ${isPrintTheme ? "border-blue-600" : "border-blue-500/60"}`} />
        <div className={`absolute bottom-2 right-2 w-4 h-4 border-b-2 border-r-2 ${isPrintTheme ? "border-blue-600" : "border-blue-500/60"}`} />

        {/* 1. Official School Header & Seal */}
        <div className={`text-center pb-5 sm:pb-6 border-b space-y-2 ${isPrintTheme ? "border-slate-200" : "border-white/[0.08]"}`}>
          {/* Official Crest Badge */}
          <div className="flex items-center justify-center gap-3">
            <div
              className={`w-14 h-14 sm:w-16 sm:h-16 rounded-2xl flex items-center justify-center shadow-lg overflow-hidden ${
                isPrintTheme
                  ? "bg-slate-900 text-white border border-slate-300"
                  : "bg-[#111827] border border-blue-500/40 text-blue-400"
              }`}
            >
              {schoolLogo ? (
                <img
                  src={schoolLogo}
                  alt="School Crest"
                  className="w-full h-full object-contain p-1"
                  onError={(e) => {
                    (e.target as HTMLImageElement).src = "/assets/website_logo_square.jpg";
                  }}
                />
              ) : (
                <GraduationCap className="w-7 h-7 sm:w-8 sm:h-8" />
              )}
            </div>
          </div>

          <h1
            className={`font-display font-extrabold text-xl sm:text-2xl lg:text-3xl tracking-wider uppercase ${
              isPrintTheme ? "text-slate-900" : "text-white"
            }`}
          >
            {metadata.schoolName}
          </h1>

          <p className={`text-xs font-sans italic tracking-widest uppercase ${isPrintTheme ? "text-blue-700" : "text-blue-300"}`}>
            &quot;{metadata.schoolMotto}&quot;
          </p>

          <p className={`text-[11px] ${isPrintTheme ? "text-slate-600" : "text-slate-400"}`}>
            {metadata.schoolAddress} • {metadata.schoolContact}
          </p>

          <div className="pt-1 sm:pt-2">
            <span
              className={`inline-block px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-mono-code font-bold uppercase tracking-wider select-none ${
                isPrintTheme
                  ? "bg-blue-50 text-blue-700 border border-blue-200"
                  : "bg-blue-500/15 text-blue-300 border border-blue-500/35"
              }`}
            >
              Official Student Terminal Assessment Report
            </span>
          </div>
        </div>

        {/* 2. Student Bio & Profile Matrix */}
        <div
          className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-4 my-4 sm:my-6 p-3 sm:p-4 rounded-xl border text-xs font-sans-ui ${
            isPrintTheme
              ? "bg-slate-50 border-slate-200 text-slate-800"
              : "bg-[#111827] border-white/[0.08] text-slate-300"
          }`}
        >
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Student Name</span>
            <span className={`font-bold text-xs sm:text-sm block truncate ${isPrintTheme ? "text-slate-900" : "text-white"}`}>
              {student.name}
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Admission / Roll ID</span>
            <span className="font-mono-code tabular-nums font-semibold">{student.rollNumber}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Class / Arm</span>
            <span className="font-semibold">{metadata.className}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Academic Session</span>
            <span className="font-semibold tabular-nums">{metadata.academicYear}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Current Term</span>
            <span className={`font-semibold ${isPrintTheme ? "text-blue-700" : "text-blue-400"}`}>{metadata.term}</span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Class Roll</span>
            <span className="font-semibold tabular-nums">{totalStudents} Enrolled</span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Attendance Record</span>
            <span className="font-semibold tabular-nums">
              {student.attendanceDays} / {student.totalSchoolDays} Days
            </span>
          </div>
          <div>
            <span className="text-[10px] uppercase font-mono-code text-slate-400 block">Sex / Gender</span>
            <span className="font-semibold">{student.gender === "F" ? "Female" : "Male"}</span>
          </div>
        </div>

        {/* 3. Academic Performance Breakdown Table */}
        <div className="my-4 sm:my-6">
          <div className="md:hidden text-[11px] text-blue-300 mb-2 flex items-center gap-1.5 font-medium">
            <span>Swipe table sideways to see Class High/Low/Avg & Remarks</span>
          </div>
          <div className="overflow-x-auto overscroll-x-contain">
            <table
              className={`w-full text-left text-xs border-collapse rounded-xl overflow-hidden min-w-[620px] sm:min-w-full ${
                isPrintTheme ? "border border-slate-300" : "border border-white/[0.08]"
              }`}
            >
              <thead>
                <tr
                  className={`font-mono-code text-[11px] uppercase tracking-wider ${
                    isPrintTheme ? "bg-slate-900 text-white" : "bg-[#161F2C] text-blue-300"
                  }`}
                >
                  <th className="p-2.5 sm:p-3">Subject</th>
                  <th className="p-2.5 sm:p-3 text-center">Test (40)</th>
                  <th className="p-2.5 sm:p-3 text-center">Exam (60)</th>
                  <th className="p-2.5 sm:p-3 text-center font-bold">Total (100)</th>
                  <th className="p-2.5 sm:p-3 text-center">Grade</th>
                  <th className="p-2.5 sm:p-3 text-center">Class Min</th>
                  <th className="p-2.5 sm:p-3 text-center">Class Max</th>
                  <th className="p-2.5 sm:p-3 text-center">Class Avg</th>
                  <th className="p-2.5 sm:p-3">Remark</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.06] font-sans-ui">
                {resolvedSubjects.map((subj, idx) => {
                  const res = student.subjectResults[subj] || {
                    subject: subj,
                    test: 0,
                    exam: 0,
                    total: 0,
                    grade: "-",
                    classLowest: 0,
                    classHighest: 0,
                    classAverage: 0,
                    remarks: "-",
                  };

                  return (
                    <tr
                      key={`res-row-${student.id}-${subj}-${idx}`}
                      className={`${
                        idx % 2 === 0
                          ? isPrintTheme
                            ? "bg-white"
                            : "bg-[#0E131B]"
                          : isPrintTheme
                          ? "bg-slate-50"
                          : "bg-[#111827]"
                      }`}
                    >
                      <td className={`p-2 sm:p-2.5 font-medium ${isPrintTheme ? "text-slate-900" : "text-white"}`}>{subj}</td>
                      <td className="p-2 sm:p-2.5 text-center font-mono-code tabular-nums">{res.test > 0 ? res.test : ""}</td>
                      <td className="p-2 sm:p-2.5 text-center font-mono-code tabular-nums">{res.exam > 0 ? res.exam : ""}</td>
                      <td className={`p-2 sm:p-2.5 text-center font-mono-code tabular-nums font-bold text-sm ${isPrintTheme ? "text-blue-700" : "text-blue-400"}`}>
                        {res.total > 0 ? res.total : ""}
                      </td>
                      <td className="p-2 sm:p-2.5 text-center font-mono-code font-bold">
                        {res.total > 0 && res.grade !== "-" ? (
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] select-none ${
                              res.grade.startsWith("A")
                                ? "bg-emerald-950/70 text-emerald-300 border border-emerald-800"
                                : res.grade.startsWith("B")
                                ? "bg-blue-950/70 text-blue-300 border border-blue-800"
                                : res.grade.startsWith("C")
                                ? "bg-sky-950/70 text-sky-300 border border-sky-800"
                                : "bg-rose-950/70 text-rose-300 border border-rose-800"
                            }`}
                          >
                            {res.grade}
                          </span>
                        ) : null}
                      </td>
                      <td className="p-2 sm:p-2.5 text-center font-mono-code tabular-nums text-slate-400">{res.classLowest > 0 ? res.classLowest : ""}</td>
                      <td className="p-2 sm:p-2.5 text-center font-mono-code tabular-nums text-slate-400">{res.classHighest > 0 ? res.classHighest : ""}</td>
                      <td className="p-2 sm:p-2.5 text-center font-mono-code tabular-nums text-slate-400">{res.classAverage > 0 ? res.classAverage : ""}</td>
                      <td className={`p-2 sm:p-2.5 text-xs ${isPrintTheme ? "text-slate-700" : "text-slate-300"}`}>{res.total > 0 && res.remarks !== "-" ? res.remarks : ""}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* 4. Terminal Performance Key Metrics (Position, Grand Total, Average) */}
        <div
          className={`grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4 p-3 sm:p-5 rounded-2xl border my-4 sm:my-6 ${
            isPrintTheme
              ? "bg-slate-50 border-slate-300 text-slate-900"
              : "bg-[#111827] border-white/[0.08] shadow-lg"
          }`}
        >
          {/* Position Card with Tie-Skipping Badge */}
          <div className={`text-center p-2.5 sm:p-3 rounded-xl border ${isPrintTheme ? "bg-white border-slate-200" : "bg-[#0B0F19] border-white/[0.08]"}`}>
            <span className="text-[10px] uppercase font-mono-code tracking-wider text-slate-400 block mb-1">
              Class Position
            </span>
            <div className="flex items-center justify-center gap-1.5">
              <span className={`text-xl sm:text-3xl font-display font-extrabold tabular-nums ${isPrintTheme ? "text-blue-700" : "text-blue-300"}`}>
                {student.grandTotal > 0 ? getOrdinal(student.classPosition) : ""}
              </span>
              {student.grandTotal > 0 && (
                <span className="text-xs text-slate-400 tabular-nums">/ {totalStudents}</span>
              )}
            </div>
            {student.isTiedPosition && student.grandTotal > 0 && (
              <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[9px] sm:text-[10px] font-mono-code bg-blue-500/20 text-blue-300 border border-blue-500/40 uppercase select-none">
                Tied
              </span>
            )}
          </div>

          {/* Grand Total */}
          <div className={`text-center p-2.5 sm:p-3 rounded-xl border ${isPrintTheme ? "bg-white border-slate-200" : "bg-[#0B0F19] border-white/[0.08]"}`}>
            <span className="text-[10px] uppercase font-mono-code tracking-wider text-slate-400 block mb-1">
              Terminal Total
            </span>
            <div className={`text-xl sm:text-3xl font-mono-code tabular-nums font-bold ${isPrintTheme ? "text-slate-900" : "text-white"}`}>
              {student.grandTotal > 0 ? student.grandTotal : ""}{" "}
              {student.grandTotal > 0 && (
                <span className="text-xs font-normal text-slate-400">/ {student.maxPossibleTotal}</span>
              )}
            </div>
            <span className="text-[10px] text-slate-400 mt-0.5 block truncate tabular-nums">
              {subjects.length} Subjects
            </span>
          </div>

          {/* Average Percentage */}
          <div className={`text-center p-2.5 sm:p-3 rounded-xl border ${isPrintTheme ? "bg-white border-slate-200" : "bg-[#0B0F19] border-white/[0.08]"}`}>
            <span className="text-[10px] uppercase font-mono-code tracking-wider text-slate-400 block mb-1">
              Average %
            </span>
            <div className="text-xl sm:text-3xl font-mono-code tabular-nums font-bold text-emerald-400">
              {student.grandTotal > 0 ? `${student.averagePercentage}%` : ""}
            </div>
            {student.grandTotal > 0 && (
              <span className="text-[10px] text-slate-400 mt-0.5 block truncate tabular-nums">
                Class: {classAverage}%
              </span>
            )}
          </div>

          {/* Classification */}
          <div className={`text-center p-2.5 sm:p-3 rounded-xl border ${isPrintTheme ? "bg-white border-slate-200" : "bg-[#0B0F19] border-white/[0.08]"}`}>
            <span className="text-[10px] uppercase font-mono-code tracking-wider text-slate-400 block mb-1">
              Grade Standing
            </span>
            <div className={`text-base sm:text-lg font-bold font-display ${isPrintTheme ? "text-slate-900" : "text-blue-200"}`}>
              {student.grandTotal > 0 ? student.overallGrade : ""}
            </div>
            <span className="text-[10px] sm:text-[11px] text-emerald-400 font-semibold block mt-0.5 truncate">
              {student.overallClassification}
            </span>
          </div>
        </div>

        {/* 5. Affective & Behavioral Domain Ratings */}
        <div className="my-6">
          <h4
            className={`text-xs font-mono-code uppercase tracking-wider mb-3 flex items-center gap-1.5 ${
              isPrintTheme ? "text-blue-700" : "text-blue-400"
            }`}
          >
            <Star className="w-3.5 h-3.5" />
            <span>Affective & Psychomotor Domain Evaluation (Scale 1 - 5)</span>
          </h4>

          <div
            className={`grid grid-cols-2 sm:grid-cols-5 gap-3 p-3 rounded-xl border text-xs ${
              isPrintTheme ? "bg-slate-50 border-slate-200" : "bg-[#111827] border-white/[0.08]"
            }`}
          >
            {Object.entries(student.behaviorTraits).map(([trait, rawScore], tIdx) => {
              const score = Number(rawScore) || 0;
              return (
                <div key={`trait-${student.id}-${trait}-${tIdx}`} className={`flex flex-col items-center p-2 rounded border ${isPrintTheme ? "bg-white border-slate-200" : "bg-[#0B0F19] border-white/[0.08]"}`}>
                  <span className={`text-[11px] capitalize font-medium mb-1 ${isPrintTheme ? "text-slate-700" : "text-slate-300"}`}>{trait}</span>
                  <div className="flex items-center gap-0.5 text-blue-400">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`w-3 h-3 ${
                          star <= score ? "fill-blue-400 text-blue-400" : "text-slate-700"
                        }`}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 6. Form Teacher & Principal Remarks & Signatures */}
        <div className={`grid grid-cols-1 md:grid-cols-2 gap-6 my-6 pt-4 border-t text-xs font-sans-ui ${isPrintTheme ? "border-slate-200" : "border-white/[0.08]"}`}>
          {/* Form Teacher Column */}
          <div
            className={`p-4 rounded-xl border flex flex-col justify-between ${
              isPrintTheme ? "bg-slate-50 border-slate-200" : "bg-[#111827] border-white/[0.08]"
            }`}
          >
            <div>
              <span className="text-[10px] font-mono-code uppercase text-slate-400 block mb-1">
                Form Teacher&apos;s Assessment
              </span>
              <p className={`italic leading-relaxed ${isPrintTheme ? "text-slate-700" : "text-slate-200"}`}>&quot;{student.teacherRemarks}&quot;</p>
            </div>
            <div className={`mt-6 pt-4 border-t flex items-center justify-between ${isPrintTheme ? "border-slate-200" : "border-white/[0.08]"}`}>
              <div className="flex items-center gap-2.5">
                {metadata.teacherPhotoUrl && (
                  <div className="w-8 h-8 rounded-full overflow-hidden border border-slate-700 shrink-0">
                    <img src={metadata.teacherPhotoUrl} alt="Teacher" className="w-full h-full object-cover" />
                  </div>
                )}
                <div>
                  <span className={`font-semibold block ${isPrintTheme ? "text-slate-900" : "text-white"}`}>{metadata.teacherName}</span>
                  <span className="text-[10px] text-slate-400">Class Master</span>
                </div>
              </div>
              <div className="font-sans font-semibold text-xs text-emerald-400">Signed</div>
            </div>
          </div>

          {/* Principal Column with Official Seal */}
          <div
            className={`p-4 rounded-xl border flex flex-col justify-between relative overflow-hidden ${
              isPrintTheme ? "bg-slate-50 border-slate-200" : "bg-[#111827] border-white/[0.08]"
            }`}
          >
            <div>
              <span className="text-[10px] font-mono-code uppercase text-slate-400 block mb-1">
                Head of School / Principal&apos;s Endorsement
              </span>
              <p className={`italic leading-relaxed ${isPrintTheme ? "text-slate-700" : "text-slate-200"}`}>&quot;{student.principalRemarks}&quot;</p>
            </div>

            <div className={`mt-6 pt-4 border-t flex items-center justify-between ${isPrintTheme ? "border-slate-200" : "border-white/[0.08]"}`}>
              <div>
                <span className={`font-semibold block ${isPrintTheme ? "text-slate-900" : "text-white"}`}>{metadata.principalName}</span>
                <span className="text-[10px] text-slate-400">Principal & Chief Examiner</span>
              </div>

              {/* Official Verified Stamp Graphic */}
              <div className="w-16 h-16 rounded-full border-2 border-blue-500/60 border-dashed flex flex-col items-center justify-center text-center p-1 transform rotate-[-8deg] bg-blue-500/5">
                <ShieldCheck className="w-4 h-4 text-blue-400" />
                <span className="text-[7px] font-bold uppercase tracking-tighter text-blue-400">
                  OFFICIAL SEAL
                </span>
                <span className="text-[6px] text-slate-400">VERIFIED</span>
              </div>
            </div>
          </div>
        </div>

        {/* 6.5 Official Fee & Account Details */}
        {metadata.accountDetails && (
          <div
            className={`p-3 rounded-xl border text-xs font-sans-ui my-4 ${
              isPrintTheme
                ? "bg-slate-50 border-slate-200 text-slate-800"
                : "bg-[#111827] border-white/[0.08] text-slate-300"
            }`}
          >
            <span className="text-[10px] font-mono-code uppercase text-blue-400 block font-bold mb-0.5">
              School Account / Fee Payment Details
            </span>
            <p className={`font-semibold tracking-wide ${isPrintTheme ? "text-slate-900" : "text-white"}`}>{metadata.accountDetails}</p>
          </div>
        )}

        {/* 7. Footer: Next Term Resumption Date */}
        <div
          className={`pt-4 border-t border-dashed flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] ${
            isPrintTheme
              ? "border-slate-300 text-slate-600"
              : "border-white/[0.08] text-slate-400"
          }`}
        >
          <div className="flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5 text-blue-400" />
            <span>
              Next Term Resumes: <strong className={isPrintTheme ? "text-slate-900" : "text-white"}>{metadata.nextTermResumption}</strong>
            </span>
          </div>
          <div className="font-mono-code text-[10px]">
            Generated via Grading Suite • 100% Arithmetic Accuracy
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* THIRD TERM TOTAL ANNUAL RESULT (EXACT 8-LINE SHEET SPACING) */}
        {/* ------------------------------------------------------------- */}
        {isThirdTerm && (() => {
          // Check if First Term, Second Term, and Third Term are in place
          const schoolId = metadata.schoolId || "";
          const className = metadata.className || "";

          // Check 1st Term
          const hasRawTerm1 = effectiveRawStudents.some(
            (s) => s.term1Scores && Object.keys(s.term1Scores).length > 0
          );
          const key1 = `class_term_${className}_1st_term`
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "_");
          const storedTerm1 = schoolId ? getSchoolScopedData<any[]>(schoolId, key1, []) : [];
          const isTerm1Ready = hasRawTerm1 || (Array.isArray(storedTerm1) && storedTerm1.length > 0);

          // Check 2nd Term
          const hasRawTerm2 = effectiveRawStudents.some(
            (s) => s.term2Scores && Object.keys(s.term2Scores).length > 0
          );
          const key2 = `class_term_${className}_2nd_term`
            .toLowerCase()
            .replace(/[^a-z0-9]/g, "_");
          const storedTerm2 = schoolId ? getSchoolScopedData<any[]>(schoolId, key2, []) : [];
          const isTerm2Ready = hasRawTerm2 || (Array.isArray(storedTerm2) && storedTerm2.length > 0);

          const annual = annualResultsMap[student.id];

          // If either First Term or Second Term is empty, notify teacher
          if (!isTerm1Ready || !isTerm2Ready) {
            return (
              <div className="mt-8 pt-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-blue-500/35 text-slate-200 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-blue-300 font-display">
                    <AlertCircle className="w-5 h-5 text-blue-400 shrink-0" />
                    <span>Total Annual Result Not Ready</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {!isTerm1Ready && !isTerm2Ready ? (
                      <>
                        <strong className="text-white">First Term is empty</strong> and{" "}
                        <strong className="text-white">Second Term is empty</strong>. First, Second, and Third term must all be in place before Annual Result can be calculated.
                      </>
                    ) : !isTerm1Ready ? (
                      <>
                        <strong className="text-white">First Term is empty</strong>. First, Second, and Third term must all be in place before Annual Result can be calculated.
                      </>
                    ) : (
                      <>
                        <strong className="text-white">Second Term is empty</strong>. First, Second, and Third term must all be in place before Annual Result can be calculated.
                      </>
                    )}
                  </p>
                </div>
              </div>
            );
          }

          if (!annual) return null;

          if (!annual.hasAnnualResult) {
            return (
              <div className="mt-8 pt-4">
                <div className="p-4 sm:p-5 rounded-2xl bg-slate-900/80 border border-blue-500/35 text-slate-200 text-center space-y-2">
                  <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                    <AlertCircle className="w-4 h-4 text-blue-400" />
                    <span>3rd Term Only • No Annual Cumulative Result</span>
                  </div>
                  <p className="text-xs text-slate-300 max-w-xl mx-auto leading-relaxed">
                    <strong>{student.name}</strong> was not enrolled across all three terms (1st Term, 2nd Term, and 3rd Term). Missing: <strong className="text-blue-300">{annual.missingTerms?.join(" & ") || "earlier terms"}</strong>. As per school academic regulations, students missing earlier terms do not receive cumulative annual ranks or promotion averages, but have their complete <strong>3rd Term examination results</strong> certified above.
                  </p>
                </div>
              </div>
            );
          }

          // When First, Second & Third terms are in place:
          return (
            <div className="mt-8 pt-4">
              {/* Exact 4 Lines Space before Annual Result */}
              <div className="my-5 space-y-1 select-none">
                <div className="flex items-center justify-center gap-3 text-[10px] uppercase font-mono-code text-slate-500 tracking-wider">
                  <div className="h-px bg-slate-700/50 flex-1" />
                  <span>--- 4 Blank Lines Spacing ---</span>
                  <div className="h-px bg-slate-700/50 flex-1" />
                </div>
                <div className="grid grid-cols-1 gap-1 py-1 opacity-25">
                  {[1, 2, 3, 4].map((ln) => (
                    <div
                      key={`sheet-spacer-${ln}`}
                      className="h-2.5 border-b border-dashed border-slate-600 flex items-center justify-between px-2 text-[8px] text-slate-500 font-mono-code"
                    >
                      <span>Line +{ln}</span>
                      <span>[Blank Space]</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Total Annual Result Container */}
              <div
                className={`rounded-2xl border p-4 sm:p-6 transition-all break-inside-avoid print:break-inside-avoid ${
                  isPrintTheme
                    ? "bg-slate-50 border-slate-300 text-slate-900"
                    : "bg-[#111827] border-white/[0.08] shadow-2xl text-slate-100"
                }`}
              >
                {/* 1. Centered Section Header */}
                <div
                  className={`w-full flex flex-col items-center justify-center text-center pb-4 mb-3 border-b ${
                    isPrintTheme ? "border-slate-200" : "border-white/[0.08]"
                  }`}
                >
                  <div className="inline-flex items-center justify-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-mono-code uppercase font-semibold bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 mb-1.5 select-none">
                    <Sparkles className="w-3 h-3" />
                    Cumulative Session Record (1st, 2nd & 3rd Terms Verified)
                  </div>
                  <h3
                    className={`text-base sm:text-lg md:text-xl font-black tracking-wider text-center uppercase font-display ${
                      isPrintTheme ? "text-slate-900" : "text-white"
                    }`}
                  >
                    TOTAL ANNUAL RESULT (CUMULATIVE 1ST, 2ND & 3RD TERMS)
                  </h3>
                  <p
                    className={`text-xs font-mono-code text-center mt-1 tracking-wide ${
                      isPrintTheme ? "text-slate-700" : "text-slate-300"
                    }`}
                  >
                    STUDENT:{" "}
                    <strong className={isPrintTheme ? "text-slate-950 font-bold" : "text-white"}>
                      {student.name.toUpperCase()}
                    </strong>{" "}
                    | CLASS:{" "}
                    <strong className={isPrintTheme ? "text-slate-950 font-bold" : "text-white"}>
                      {(metadata.className || "").toUpperCase()}
                    </strong>{" "}
                    | SESSION:{" "}
                    <strong className={isPrintTheme ? "text-slate-950 font-bold" : "text-white"}>
                      {(metadata.academicYear || "").toUpperCase()}
                    </strong>
                  </p>
                </div>

                {/* Table with Proportional Widths, Full Continuous Gridlines, and Precise Alignment */}
                <div className="overflow-x-auto my-3 w-full">
                  <table
                    className={`w-full border-collapse border text-xs min-w-[580px] sm:min-w-full ${
                      isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                    }`}
                  >
                    <thead>
                      <tr
                        className={`text-[11px] font-mono-code uppercase tracking-wider ${
                          isPrintTheme
                            ? "bg-slate-900 text-white"
                            : "bg-[#161F2C] text-blue-300"
                        }`}
                      >
                        <th
                          className={`p-2.5 text-center w-12 sm:w-14 border ${
                            isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                          }`}
                        >
                          S/N
                        </th>
                        <th
                          className={`p-2.5 text-left border min-w-[190px] ${
                            isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                          }`}
                        >
                          Subject
                        </th>
                        <th
                          className={`p-2.5 text-center font-bold w-28 sm:w-32 border ${
                            isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                          }`}
                        >
                          Total Score (300)
                        </th>
                        <th
                          className={`p-2.5 text-center font-bold w-24 sm:w-28 border ${
                            isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                          }`}
                        >
                          Average (100)
                        </th>
                        <th
                          className={`p-2.5 text-center font-bold w-16 sm:w-20 border ${
                            isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                          }`}
                        >
                          Grade
                        </th>
                        <th
                          className={`p-2.5 text-center font-bold w-24 sm:w-32 border ${
                            isPrintTheme ? "border-slate-300" : "border-white/[0.08]"
                          }`}
                        >
                          Remark
                        </th>
                      </tr>
                    </thead>
                    <tbody className="font-sans-ui text-xs">
                      {annual.annualSubjects.map((sub, sIdx) => (
                        <tr
                          key={`annual-sub-${sub.subject}-${sIdx}`}
                          className={
                            sIdx % 2 === 0
                              ? isPrintTheme
                                ? "bg-white"
                                : "bg-[#0B0F19]"
                              : isPrintTheme
                              ? "bg-slate-50"
                              : "bg-[#111827]"
                          }
                        >
                          <td
                            className={`p-2 text-center font-mono-code tabular-nums border w-12 sm:w-14 ${
                              isPrintTheme
                                ? "text-slate-600 border-slate-200"
                                : "text-slate-400 border-white/[0.08]"
                            }`}
                          >
                            {sIdx + 1}
                          </td>
                          <td
                            className={`p-2.5 text-left font-semibold border min-w-[190px] ${
                              isPrintTheme
                                ? "text-slate-900 border-slate-200"
                                : "text-white border-white/[0.08]"
                            }`}
                          >
                            {sub.subject}
                          </td>
                          <td
                            className={`p-2 text-center font-mono-code tabular-nums font-bold border w-28 sm:w-32 ${
                              isPrintTheme
                                ? "text-slate-900 border-slate-200"
                                : "text-blue-400 border-white/[0.08]"
                            }`}
                          >
                            {sub.totalScore300 > 0 ? sub.totalScore300 : ""}
                          </td>
                          <td
                            className={`p-2 text-center font-mono-code tabular-nums font-bold border w-24 sm:w-28 ${
                              isPrintTheme
                                ? "text-slate-900 border-slate-200"
                                : "text-white border-white/[0.08]"
                            }`}
                          >
                            {sub.totalScore300 > 0 && sub.average100 > 0 ? sub.average100.toFixed(1) : ""}
                          </td>
                          <td
                            className={`p-2 text-center font-mono-code font-bold border w-16 sm:w-20 ${
                              isPrintTheme ? "border-slate-200" : "border-white/[0.08]"
                            }`}
                          >
                            {sub.totalScore300 > 0 ? (
                              <span
                                className={`inline-block min-w-[24px] px-2 py-0.5 rounded-full text-[11px] font-bold select-none ${
                                  sub.grade === "A"
                                    ? "bg-emerald-950/70 text-emerald-300 border border-emerald-800"
                                    : sub.grade === "B"
                                    ? "bg-blue-950/70 text-blue-300 border border-blue-800"
                                    : sub.grade === "C"
                                    ? "bg-sky-950/70 text-sky-300 border border-sky-800"
                                    : sub.grade === "P"
                                    ? "bg-slate-800 text-slate-300 border border-slate-700"
                                    : "bg-rose-950/70 text-rose-300 border border-rose-800"
                                }`}
                              >
                                {sub.grade}
                              </span>
                            ) : null}
                          </td>
                          <td
                            className={`p-2 text-center text-xs font-semibold border w-24 sm:w-32 ${
                              isPrintTheme
                                ? "text-slate-800 border-slate-200"
                                : "text-slate-300 border-white/[0.08]"
                            }`}
                          >
                            {sub.totalScore300 > 0 ? sub.remark : ""}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Boxed Summary Section */}
                <div
                  className={`mt-4 rounded-xl border overflow-hidden ${
                    isPrintTheme
                      ? "bg-white border-slate-300"
                      : "bg-[#0B0F19] border-white/[0.08] shadow-lg"
                  }`}
                >
                  <div
                    className={`grid grid-cols-2 sm:grid-cols-4 divide-x divide-y sm:divide-y-0 ${
                      isPrintTheme ? "divide-slate-200" : "divide-white/[0.08]"
                    }`}
                  >
                    {/* TOTAL */}
                    <div className="p-3 text-center flex flex-col items-center justify-center">
                      <span className="text-[10px] font-mono-code uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                        TOTAL
                      </span>
                      <span
                        className={`text-xl font-black font-mono-code tabular-nums ${
                          isPrintTheme ? "text-blue-700" : "text-blue-400"
                        }`}
                      >
                        {annual.annualGrandTotal}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5 font-mono-code tabular-nums">
                        out of {annual.annualSubjects.length * 300}
                      </span>
                    </div>

                    {/* AVERAGE */}
                    <div className="p-3 text-center flex flex-col items-center justify-center">
                      <span className="text-[10px] font-mono-code uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                        AVERAGE
                      </span>
                      <span className="text-xl font-black font-mono-code tabular-nums text-emerald-400">
                        {annual.annualAverage.toFixed(1)}%
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5 font-mono-code">
                        Cumulative 100%
                      </span>
                    </div>

                    {/* POSITION */}
                    <div className="p-3 text-center flex flex-col items-center justify-center">
                      <span className="text-[10px] font-mono-code uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                        POSITION
                      </span>
                      <span
                        className={`text-xl font-black font-display tabular-nums ${
                          isPrintTheme ? "text-slate-900" : "text-white"
                        }`}
                      >
                        {getOrdinal(annual.annualPosition)}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5 font-mono-code">
                        Class Rank
                      </span>
                    </div>

                    {/* PROMOTION STATUS */}
                    <div className="p-3 text-center flex flex-col items-center justify-center">
                      <span className="text-[10px] font-mono-code uppercase font-bold text-slate-400 block mb-0.5 tracking-wider">
                        PROMOTION STATUS
                      </span>
                      <span
                        className={`text-sm sm:text-base font-black tracking-wide block uppercase ${
                          annual.promotionStatus.includes("NOT")
                            ? "text-rose-400"
                            : annual.promotionStatus.includes("TRIAL")
                            ? "text-blue-400"
                            : "text-emerald-400"
                        }`}
                      >
                        {annual.promotionStatus}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5 font-mono-code">
                        Decision Status
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          );
        })()}
      </div>
    </div>
  );
};
