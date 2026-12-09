import React, { useState, useEffect, useMemo } from "react";
import {
  FileSpreadsheet,
  Link as LinkIcon,
  Check,
  ExternalLink,
  Loader2,
  Copy,
  AlertCircle,
  Download,
  X,
  UploadCloud,
  CheckCircle2,
  GraduationCap,
  Calendar,
  Layers,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Mail,
  Send,
  Folder,
  FolderCheck,
} from "lucide-react";
import {
  extractSpreadsheetId,
  requestGoogleAccessToken,
  exportToGoogleSheet,
  fetchFromGoogleSheet,
} from "../utils/googleSheetsService";
import { StudentRaw, StudentComputed, ClassMetadata, AdminDestinationType } from "../types";
import { getOrdinal } from "../utils/gradeEngine";
import { getActiveSchool } from "../utils/supabaseClient";
import { GoogleSignInButton } from "./GoogleSignInButton";

interface AdminSheetConnectorProps {
  adminSheetUrl: string;
  onAdminSheetUrlChange: (url: string) => void;
  metadata: ClassMetadata;
  students: StudentRaw[];
  subjects: string[];
  computedStudents: StudentComputed[];
  onImportStudents?: (importedStudents: StudentRaw[], importedSubjects?: string[]) => void;
  onUpdateMetadata?: (updater: (prev: ClassMetadata) => ClassMetadata) => void;
}

// Standard Nigerian & International Class Levels from JSS 1 to SS 3
const CLASS_LEVELS = [
  { id: "JSS 1", label: "JSS 1", desc: "Junior Sec 1" },
  { id: "JSS 2", label: "JSS 2", desc: "Junior Sec 2" },
  { id: "JSS 3", label: "JSS 3", desc: "Junior Sec 3" },
  { id: "SS 1", label: "SS 1", desc: "Senior Sec 1" },
  { id: "SS 2", label: "SS 2", desc: "Senior Sec 2" },
  { id: "SS 3", label: "SS 3", desc: "Senior Sec 3" },
];

const STANDARD_ARMS = ["A", "B", "C", "D"];
const SENIOR_STREAMS = ["Science", "Arts", "Commercial"];
const TERMS = ["1st Term", "2nd Term", "3rd Term"];
const ACADEMIC_YEARS = ["2025/2026", "2026/2027", "2024/2025"];

export const AdminSheetConnector: React.FC<AdminSheetConnectorProps> = ({
  adminSheetUrl,
  onAdminSheetUrlChange,
  metadata,
  students,
  subjects,
  computedStudents,
  onImportStudents,
  onUpdateMetadata,
}) => {
  // Parse initial class level and arm from existing metadata.className
  const initialParsed = useMemo(() => {
    const raw = (metadata.className || "").trim();
    for (const lvl of CLASS_LEVELS) {
      if (raw.toUpperCase().startsWith(lvl.id.toUpperCase())) {
        const remainder = raw.slice(lvl.id.length).trim();
        return {
          level: lvl.id,
          arm: remainder || "A",
          isCustom: false,
          customName: "",
        };
      }
    }
    return {
      level: "JSS 1",
      arm: "A",
      isCustom: raw.length > 0 && !raw.toUpperCase().includes("JSS") && !raw.toUpperCase().includes("SS"),
      customName: raw,
    };
  }, []);

  const [selectedLevel, setSelectedLevel] = useState<string>(initialParsed.level);
  const [selectedArm, setSelectedArm] = useState<string>(initialParsed.arm);
  const [isCustomClass, setIsCustomClass] = useState<boolean>(initialParsed.isCustom);
  const [customClassName, setCustomClassName] = useState<string>(initialParsed.customName || "");

  const [selectedTerm, setSelectedTerm] = useState<string>(metadata.term || "1st Term");
  const [selectedYear, setSelectedYear] = useState<string>(metadata.academicYear || "2025/2026");

  const [destinationType, setDestinationType] = useState<AdminDestinationType>(
    metadata.adminDestinationType || "sheet_url"
  );
  const [adminEmail, setAdminEmail] = useState<string>(
    metadata.adminEmail || ""
  );

  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isFetching, setIsFetching] = useState<boolean>(false);
  const [syncSuccess, setSyncSuccess] = useState<{
    spreadsheetId: string;
    spreadsheetUrl: string;
    tabName: string;
    studentCount: number;
    timestamp: string;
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
  const [syncError, setSyncError] = useState<string | null>(null);
  const [copiedData, setCopiedData] = useState<boolean>(false);
  const [includeStudentTabs, setIncludeStudentTabs] = useState<boolean>(false);
  const [isExpanded, setIsExpanded] = useState<boolean>(true);

  // Derive target class name and sheet tab name (e.g. "JSS 1A", "JSS 2B", "SS 1 Science")
  const computedClassName = useMemo(() => {
    if (isCustomClass) {
      return customClassName.trim() || "Custom Class";
    }
    const cleanArm = selectedArm.trim();
    if (!cleanArm) return selectedLevel;
    if (cleanArm.length === 1) {
      return `${selectedLevel}${cleanArm}`;
    }
    return `${selectedLevel} ${cleanArm}`;
  }, [isCustomClass, customClassName, selectedLevel, selectedArm]);

  // Keep app metadata in sync when class or term changes
  useEffect(() => {
    if (onUpdateMetadata && computedClassName) {
      onUpdateMetadata((prev) => {
        if (
          prev.className === computedClassName &&
          prev.term === selectedTerm &&
          prev.academicYear === selectedYear &&
          prev.adminDestinationType === destinationType &&
          prev.adminEmail === adminEmail
        ) {
          return prev;
        }
        return {
          ...prev,
          className: computedClassName,
          term: selectedTerm,
          academicYear: selectedYear,
          adminDestinationType: destinationType,
          adminEmail: adminEmail,
        };
      });
    }
  }, [computedClassName, selectedTerm, selectedYear, destinationType, adminEmail, onUpdateMetadata]);

  const extractedId = extractSpreadsheetId(adminSheetUrl);
  const isValidAdminLink = Boolean(extractedId);

  // Paste from clipboard helper
  const handlePasteFromClipboard = async () => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          onAdminSheetUrlChange(text.trim());
        }
      }
    } catch {
      // Ignore clipboard permission errors
    }
  };

  // Perform sync directly into the Admin's Google Sheet or create new sheet in Admin Gmail / Drive folder
  const handleSyncToSheet = async () => {
    setIsSyncing(true);
    setSyncError(null);

    try {
      const activeSchool = getActiveSchool();
      const token = await requestGoogleAccessToken(false);
      const isEmailMode = destinationType === "admin_email";
      const targetId = !isEmailMode ? extractedId || undefined : undefined;
      const targetEmail = isEmailMode ? adminEmail.trim() : undefined;
      const targetFolderId =
        activeSchool?.googleDriveFolderId ||
        activeSchool?.google_drive_folder_id ||
        metadata.googleDriveFolderId ||
        metadata.google_drive_folder_id;

      const result = await exportToGoogleSheet({
        metadata: {
          ...metadata,
          className: computedClassName,
          term: selectedTerm,
          academicYear: selectedYear,
          adminDestinationType: destinationType,
          adminEmail: adminEmail.trim(),
        },
        students,
        subjects,
        computedStudents,
        token,
        targetSpreadsheetId: targetId,
        targetTabName: computedClassName,
        syncStudentTabs: includeStudentTabs,
        adminEmail: targetEmail,
        googleDriveFolderId: targetFolderId,
      });

      const now = new Date();
      const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

      setSyncSuccess({
        spreadsheetId: result.spreadsheetId,
        spreadsheetUrl: result.spreadsheetUrl,
        tabName: computedClassName,
        studentCount: students.length,
        timestamp: timeStr,
        sharedWithEmail: result.sharedWithEmail,
        emailShareSuccess: result.emailShareSuccess,
        folderId: result.folderId,
        folderUrl: result.folderUrl,
        folderName: result.folderName,
        individualSheets: result.individualSheets,
      });
    } catch (err: any) {
      console.error("Sync to Admin Sheet failed:", err);
      setSyncError(err?.message || "Failed to sync to Google Sheet.");
    } finally {
      setIsSyncing(false);
    }
  };

  // Pull existing student list from Admin's Google Sheet for this class
  const handleFetchFromAdminSheet = async () => {
    if (!extractedId) {
      setSyncError("Please enter a valid Admin Google Sheet link first.");
      return;
    }

    setIsFetching(true);
    setSyncError(null);

    try {
      const token = await requestGoogleAccessToken(false);
      // Fetch specifically from tab `computedClassName` if it exists, otherwise broadsheet
      const data = await fetchFromGoogleSheet(extractedId, token, computedClassName);

      if (!data.rows || data.rows.length === 0) {
        throw new Error(
          `No student rows found in sheet for tab '${computedClassName}'. Please verify the Admin has entered names in that tab.`
        );
      }

      // Detect student name column (usually Col 0 or Col 1)
      let nameColIdx = 0;
      data.headers.forEach((h, idx) => {
        const hLow = h.toLowerCase();
        if (hLow.includes("name") || hLow.includes("student")) {
          nameColIdx = idx;
        }
      });

      // Extract raw students
      const newStudents: StudentRaw[] = [];
      data.rows.forEach((row, rIdx) => {
        const rawName = row[nameColIdx]?.trim();
        if (!rawName || rawName.toLowerCase() === "student name") return;

        const scoreMap: Record<string, { test: number; exam: number }> = {};
        subjects.forEach((subj) => {
          scoreMap[subj] = { test: 0, exam: 0 };
        });

        newStudents.push({
          id: `stu-sheet-${rIdx + 1}-${Date.now()}`,
          name: rawName,
          gender: rIdx % 2 === 0 ? "F" : "M",
          rollNumber: `SAR/2026/${String(100 + rIdx + 1).padStart(3, "0")}`,
          scores: scoreMap,
        });
      });

      if (newStudents.length > 0 && onImportStudents) {
        onImportStudents(newStudents);
        setSyncSuccess({
          spreadsheetId: extractedId,
          spreadsheetUrl: `https://docs.google.com/spreadsheets/d/${extractedId}/edit`,
          tabName: computedClassName,
          studentCount: newStudents.length,
          timestamp: `Imported ${newStudents.length} students from ${computedClassName}`,
        });
      } else {
        throw new Error(`Could not detect any valid student names in tab '${computedClassName}'.`);
      }
    } catch (err: any) {
      console.error("Fetch from Admin Sheet failed:", err);
      setSyncError(err?.message || "Failed to load data from Admin Google Sheet.");
    } finally {
      setIsFetching(false);
    }
  };

  // 1-Click Copy Tab-Separated Values (TSV) for direct paste into cell A1 of the Admin Sheet tab
  const handleCopyFormattedForSheet = () => {
    let header = "Student Name\tRoll Number";
    subjects.forEach((subj) => {
      header += `\t${subj} Test (40)\t${subj} Exam (60)\t${subj} Total (100)\t${subj} Grade`;
    });
    header += "\tGrand Total\tAverage %\tClass Position\tRemarks\n";

    const computedMap = new Map<string, StudentComputed>();
    computedStudents.forEach((cs) => computedMap.set(cs.id, cs));

    let rows = "";
    students.forEach((stu) => {
      const comp = computedMap.get(stu.id);
      rows += `${stu.name}\t${comp?.rollNumber || ""}`;
      subjects.forEach((subj) => {
        const score = stu.scores[subj] || { test: 0, exam: 0 };
        const subComp = comp?.subjectResults[subj];
        rows += `\t${score.test}\t${score.exam}\t${subComp?.total || 0}\t${subComp?.grade || ""}`;
      });
      rows += `\t${comp?.grandTotal || 0}\t${comp?.averagePercentage || 0}%\t${
        comp ? getOrdinal(comp.classPosition) : ""
      }${comp?.isTiedPosition ? " (Tied)" : ""}\t${comp?.overallClassification || ""}\n`;
    });

    navigator.clipboard.writeText(header + rows);
    setCopiedData(true);
    setTimeout(() => setCopiedData(false), 2500);
  };

  // 1-Click Copy & Open Google Sheets (Zero-Auth, no Google login required)
  const handleCopyAndOpenGoogleSheets = () => {
    handleCopyFormattedForSheet();
    const url = isValidAdminLink ? adminSheetUrl : "https://sheets.new";
    window.open(url, "_blank", "noopener,noreferrer");
  };

  const isSeniorClass = selectedLevel.startsWith("SS");

  return (
    <div className="bg-[#111827] border border-white/[0.08] rounded-2xl p-5 sm:p-6 shadow-xl space-y-5 text-slate-100">
      {/* Form Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/[0.08]">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-heading text-base sm:text-lg font-bold text-white tracking-tight">
                Admin Google Sheet Submission Form
              </h3>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono-code font-medium bg-emerald-500/10 text-emerald-300 border border-emerald-500/25 select-none">
                Tab: {computedClassName}
              </span>
            </div>
            <p className="text-xs text-slate-400 mt-0.5">
              Fill this form to sync all student marks directly into a dedicated{" "}
              <strong className="text-emerald-300 font-semibold">{computedClassName}</strong> tab in the Admin Teacher's Google Sheet.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setIsExpanded((prev) => !prev)}
          className="btn-secondary-outline self-end sm:self-center px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5 shrink-0"
        >
          <span>{isExpanded ? "Collapse Form" : "Expand Form"}</span>
          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {isExpanded && (
        <div className="space-y-5">
          {/* Google Workspace Connection Bar */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08]">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-blue-500/10 border border-blue-500/25 flex items-center justify-center text-blue-400 shrink-0">
                <Folder className="w-4 h-4" />
              </div>
              <div>
                <h4 className="font-heading text-xs font-bold text-white">Google Drive &amp; Sheets Integration</h4>
                <p className="text-xs text-slate-400 mt-0.5">
                  Connect your Google account to automatically save broadsheets &amp; individual student result cards into your Drive folder.
                </p>
              </div>
            </div>
            <GoogleSignInButton compact={false} />
          </div>

          {/* Section 1: Where to Send Scores (Toggle: Admin Link vs Admin Gmail) */}
          <div className="space-y-4 p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08]">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <Send className="w-3.5 h-3.5 text-blue-400" />
                <span>1. Delivery Method</span>
              </div>

              {/* Segmented Toggle */}
              <div className="inline-flex p-1 bg-[#111827] rounded-lg border border-white/[0.08] gap-1 self-start sm:self-auto">
                <button
                  type="button"
                  onClick={() => setDestinationType("sheet_url")}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    destinationType === "sheet_url"
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  <LinkIcon className="w-3.5 h-3.5" />
                  <span>Admin Link</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDestinationType("admin_email")}
                  className={`py-1.5 px-3 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
                    destinationType === "admin_email"
                      ? "bg-[#2563EB] text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800"
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Admin Gmail</span>
                </button>
              </div>
            </div>

            {/* Option A: Admin Link */}
            {destinationType === "sheet_url" ? (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label htmlFor="admin-sheet-url-input" className="text-xs font-medium text-slate-200">
                    Admin Google Sheet Link
                  </label>
                  {isValidAdminLink ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 select-none">
                      <Check className="w-3 h-3" />
                      Sheet Connected
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">
                      Provided by Admin Teacher
                    </span>
                  )}
                </div>

                <div className="relative flex items-center">
                  <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                    <LinkIcon className="w-4 h-4" />
                  </div>
                  <input
                    id="admin-sheet-url-input"
                    type="text"
                    value={adminSheetUrl}
                    onChange={(e) => onAdminSheetUrlChange(e.target.value)}
                    placeholder="https://docs.google.com/spreadsheets/d/..."
                    className="w-full h-11 pl-10 pr-24 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                  <div className="absolute right-2 flex items-center gap-1.5">
                    {adminSheetUrl ? (
                      <button
                        type="button"
                        onClick={() => onAdminSheetUrlChange("")}
                        className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Clear link"
                        aria-label="Clear link"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handlePasteFromClipboard}
                        className="btn-secondary-outline px-2.5 py-1 text-xs rounded-md"
                      >
                        Paste
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-400">
                  Scores will write straight into the dedicated <strong className="text-slate-200 font-semibold">{computedClassName}</strong> tab in that Admin Google Sheet.
                </p>
              </div>
            ) : (
              /* Option B: Admin Gmail */
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <label htmlFor="admin-email-dest-input" className="text-xs font-medium text-slate-200">
                    Admin Gmail / School Email Address
                  </label>
                  {adminEmail.includes("@") ? (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/25 select-none">
                      <Check className="w-3 h-3" />
                      Email Ready
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400">e.g. principal@gmail.com</span>
                  )}
                </div>

                <div className="relative flex items-center">
                  <div className="absolute left-3.5 text-slate-400 pointer-events-none">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    id="admin-email-dest-input"
                    type="email"
                    value={adminEmail}
                    onChange={(e) => setAdminEmail(e.target.value)}
                    placeholder="Enter Admin Gmail (e.g. principal@school.edu.ng)"
                    className="w-full h-11 pl-10 pr-28 bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                  <div className="absolute right-2 flex items-center gap-1.5">
                    {!adminEmail.includes("@") && (
                      <button
                        type="button"
                        onClick={() => setAdminEmail(adminEmail ? `${adminEmail}@gmail.com` : "admin@gmail.com")}
                        className="btn-secondary-outline px-2 py-1 text-[11px] rounded-md"
                      >
                        + @gmail.com
                      </button>
                    )}
                    {adminEmail && (
                      <button
                        type="button"
                        onClick={() => setAdminEmail("")}
                        className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Clear email"
                        aria-label="Clear email"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed">
                  Creates a brand new Google Sheet in Drive named <strong className="text-slate-200">"{metadata.schoolName || 'School'} - {computedClassName} Marks"</strong> and automatically shares it with <strong className="text-slate-200">{adminEmail || "the admin email"}</strong> with full edit access.
                </p>
              </div>
            )}
          </div>

          {/* Section 2: Class Level (JSS 1 to SS 3) & Arm Selector */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 pt-1">
            {/* Class Level Selection Tiles (JSS 1 to SS 3) */}
            <div className="md:col-span-7 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-blue-400" />
                <span>2. Class Level (JSS 1 to SS 3)</span>
              </div>

              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                {CLASS_LEVELS.map((lvl) => {
                  const isActive = !isCustomClass && selectedLevel === lvl.id;
                  return (
                    <button
                      key={lvl.id}
                      type="button"
                      onClick={() => {
                        setSelectedLevel(lvl.id);
                        setIsCustomClass(false);
                      }}
                      className={`relative px-3 py-2.5 rounded-lg text-xs font-semibold transition-all flex flex-col items-center justify-center cursor-pointer border ${
                        isActive
                          ? "bg-blue-600/15 text-white border-blue-500 ring-1 ring-blue-500/30"
                          : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700 hover:border-slate-500"
                      }`}
                    >
                      {isActive && (
                        <Check className="w-3 h-3 text-blue-400 absolute top-1.5 right-1.5" />
                      )}
                      <span>{lvl.label}</span>
                      <span className={`text-[10px] font-normal ${isActive ? "text-blue-300" : "text-slate-500"}`}>
                        {lvl.desc.replace("Junior Sec", "JSS").replace("Senior Sec", "SS")}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Custom Class Toggle */}
              <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setIsCustomClass((prev) => !prev)}
                  className={`text-xs px-3 py-2 rounded-lg border transition-colors flex items-center gap-1.5 self-start ${
                    isCustomClass
                      ? "bg-blue-600/15 border-blue-500 text-blue-300 font-semibold"
                      : "bg-[#0B0F19] border-slate-700 text-slate-300 hover:text-white"
                  }`}
                >
                  {isCustomClass && <Check className="w-3.5 h-3.5 text-blue-400" />}
                  <span>{isCustomClass ? "Using Custom Class Name" : "+ Need Custom Class (e.g. Primary, Gold)?"}</span>
                </button>

                {isCustomClass && (
                  <input
                    type="text"
                    value={customClassName}
                    onChange={(e) => setCustomClassName(e.target.value)}
                    placeholder="e.g. JSS 1 Gold, Primary 6, Basic 5..."
                    className="flex-1 h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                  />
                )}
              </div>
            </div>

            {/* Arm / Section Selector */}
            <div className="md:col-span-5 space-y-2.5">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-blue-400" />
                <span>3. Class Arm / Section / Stream</span>
              </div>

              {!isCustomClass ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap gap-2">
                    {STANDARD_ARMS.map((arm) => {
                      const isActive = selectedArm === arm;
                      return (
                        <button
                          key={arm}
                          type="button"
                          onClick={() => setSelectedArm(arm)}
                          className={`min-w-[44px] h-11 px-3 rounded-lg text-xs font-semibold transition-all cursor-pointer border flex items-center justify-center gap-1 ${
                            isActive
                              ? "bg-blue-600/15 text-white border-blue-500 ring-1 ring-blue-500/30"
                              : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700 hover:border-slate-500"
                          }`}
                        >
                          {isActive && <Check className="w-3 h-3 text-blue-400" />}
                          <span>{arm}</span>
                        </button>
                      );
                    })}

                    {/* Senior Streams for SS 1 - SS 3 */}
                    {isSeniorClass &&
                      SENIOR_STREAMS.map((stream) => {
                        const isActive = selectedArm === stream;
                        return (
                          <button
                            key={stream}
                            type="button"
                            onClick={() => setSelectedArm(stream)}
                            className={`px-3 h-11 rounded-lg text-xs font-semibold transition-all cursor-pointer border flex items-center gap-1 ${
                              isActive
                                ? "bg-blue-600/15 text-white border-blue-500 ring-1 ring-blue-500/30"
                                : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700 hover:border-slate-500"
                            }`}
                          >
                            {isActive && <Check className="w-3 h-3 text-blue-400" />}
                            <span>{stream}</span>
                          </button>
                        );
                      })}
                  </div>

                  {/* Or Custom Arm Input */}
                  <div>
                    <label htmlFor="custom-arm-input" className="block text-xs font-medium text-slate-300 mb-1.5">
                      Custom Arm (Optional)
                    </label>
                    <input
                      id="custom-arm-input"
                      type="text"
                      value={STANDARD_ARMS.includes(selectedArm) || SENIOR_STREAMS.includes(selectedArm) ? "" : selectedArm}
                      onChange={(e) => setSelectedArm(e.target.value)}
                      placeholder="e.g. Diamond, Emerald..."
                      className="w-full h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-500/25"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-xs text-slate-400 pt-2">
                  Custom class name active above. Arm is included directly in the name.
                </p>
              )}
            </div>
          </div>

          {/* Section 3: Term and Academic Year */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                <span>4. Academic Term</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {TERMS.map((t) => {
                  const isActive = selectedTerm === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setSelectedTerm(t)}
                      className={`h-11 px-2 rounded-lg text-xs font-semibold transition-all cursor-pointer border flex items-center justify-center gap-1 ${
                        isActive
                          ? "bg-blue-600/15 text-white border-blue-500 ring-1 ring-blue-500/30"
                          : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700 hover:border-slate-500"
                      }`}
                    >
                      {isActive && <Check className="w-3 h-3 text-blue-400 shrink-0" />}
                      <span>{t}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-400" />
                <span>5. Academic Session</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ACADEMIC_YEARS.map((y) => {
                  const isActive = selectedYear === y;
                  return (
                    <button
                      key={y}
                      type="button"
                      onClick={() => setSelectedYear(y)}
                      className={`h-11 px-2 rounded-lg text-xs font-semibold tabular-nums transition-all cursor-pointer border flex items-center justify-center gap-1 ${
                        isActive
                          ? "bg-blue-600/15 text-white border-blue-500 ring-1 ring-blue-500/30"
                          : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700 hover:border-slate-500"
                      }`}
                    >
                      {isActive && <Check className="w-3 h-3 text-blue-400 shrink-0" />}
                      <span>{y}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 4: Visual Admin Perspective Mockup & Explanation */}
          <div className="bg-[#0B0F19] border border-white/[0.08] rounded-xl p-5 space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-blue-400" />
                <span>Admin Teacher's View in Google Sheets:</span>
              </span>
              <span className="text-xs text-emerald-300 font-mono-code font-semibold inline-flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Destination Tab: {computedClassName}</span>
              </span>
            </div>

            {/* Google Sheet bottom tab bar preview */}
            <div className="bg-[#111827] border border-white/[0.08] rounded-lg p-2.5 flex flex-wrap items-center gap-2 text-xs">
              <span className="text-slate-500 font-mono-code text-[11px] mr-1">Sheets Tabs:</span>
              <div className="px-3 py-1.5 rounded-md bg-emerald-600 text-white font-semibold flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>{computedClassName}</span>
                <span className="text-[10px] bg-slate-950/40 text-emerald-100 px-1.5 py-0.5 rounded-full">Target</span>
              </div>
              <div className="px-2.5 py-1.5 rounded-md bg-[#0B0F19] text-slate-400 border border-white/[0.06] flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                <span>{selectedLevel === "JSS 1" ? "JSS 1B" : "JSS 1A"}</span>
              </div>
              <div className="px-2.5 py-1.5 rounded-md bg-[#0B0F19] text-slate-400 border border-white/[0.06] flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                <span>JSS 2A</span>
              </div>
              <div className="px-2.5 py-1.5 rounded-md bg-[#0B0F19] text-slate-400 border border-white/[0.06] flex items-center gap-1.5">
                <FileSpreadsheet className="w-3.5 h-3.5 text-slate-500" />
                <span>SS 1 Science</span>
              </div>
            </div>

            <p className="text-xs text-slate-400 leading-relaxed tabular-nums">
              When the Admin opens their Google Sheet, they simply click the tab named{" "}
              <strong className="text-emerald-300 font-semibold">{computedClassName}</strong>. Inside{" "}
              <strong className="text-white font-semibold">{computedClassName}</strong>, they will see all{" "}
              <strong className="text-white font-semibold">{students.length} students</strong> with their Test (out of 40),
              Exam (out of 60), Subject Totals (out of 100), Grades, Grand Totals, Average %, and Class Positions.
            </p>
          </div>

          {/* Section 5: Action Buttons */}
          <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pt-2">
            {/* Optional student report cards toggle */}
            <label className="flex items-center gap-2.5 cursor-pointer hover:text-white select-none text-xs text-slate-300">
              <input
                type="checkbox"
                checked={includeStudentTabs}
                onChange={(e) => setIncludeStudentTabs(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 text-blue-600 focus:ring-blue-500 bg-[#0B0F19]"
              />
              <span className="tabular-nums">
                Also create individual student tabs for {computedClassName} ({students.length} student cards)
              </span>
            </label>

            <div className="flex flex-wrap items-center gap-2.5 self-end lg:self-auto">
              {/* Zero-Auth 1-Click Copy & Open Google Sheets */}
              <button
                type="button"
                onClick={handleCopyAndOpenGoogleSheets}
                className="btn-secondary-outline px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 text-xs"
                title="Copy all broadsheet rows and open Google Sheets in a new tab without needing Google login"
              >
                <ExternalLink className="w-4 h-4 text-emerald-400" />
                <span>Copy &amp; Open Google Sheets (No Login)</span>
              </button>

              {/* Fallback TSV Copy */}
              <button
                type="button"
                onClick={handleCopyFormattedForSheet}
                className="btn-secondary-outline px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 text-xs"
                title={`Copy ${computedClassName} data to paste into cell A1`}
              >
                {copiedData ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-blue-400" />}
                <span>{copiedData ? "Copied" : "Copy Rows"}</span>
              </button>

              {/* Pull Students from Admin Sheet */}
              {isValidAdminLink && onImportStudents && (
                <button
                  type="button"
                  onClick={handleFetchFromAdminSheet}
                  disabled={isFetching}
                  className="btn-secondary-outline px-3.5 py-2.5 rounded-lg flex items-center gap-1.5 text-xs disabled:opacity-50"
                  title={`Import student names from tab ${computedClassName} in Admin's Sheet`}
                >
                  {isFetching ? (
                    <Loader2 className="w-4 h-4 animate-spin text-blue-400" />
                  ) : (
                    <Download className="w-4 h-4 text-blue-400" />
                  )}
                  <span>Pull {computedClassName} Students</span>
                </button>
              )}

              {/* Primary Sync Button */}
              <button
                type="button"
                onClick={handleSyncToSheet}
                disabled={isSyncing}
                className="btn-primary-emerald min-h-[44px] px-5 py-2.5 rounded-lg text-xs sm:text-sm flex items-center justify-center gap-2 disabled:opacity-60 shrink-0"
              >
                {isSyncing ? (
                  <Loader2 className="w-4 h-4 animate-spin text-white" />
                ) : (
                  <UploadCloud className="w-4 h-4 text-white" />
                )}
                <span>
                  {isSyncing
                    ? destinationType === "admin_email"
                      ? "Creating & Sharing Sheet..."
                      : `Syncing ${computedClassName}...`
                    : destinationType === "admin_email"
                    ? adminEmail
                      ? `Create & Send to ${adminEmail}`
                      : "Create & Send to Admin Gmail"
                    : isValidAdminLink
                    ? `Sync ${computedClassName} to Admin Sheet`
                    : `Sync ${computedClassName} to Google Sheets`}
                </span>
              </button>
            </div>
          </div>

          {/* Sync Success Banner */}
          {syncSuccess && (
            <div className="bg-[#0B0F19] border border-emerald-500/35 rounded-xl p-5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shrink-0">
                  <CheckCircle2 className="w-5 h-5" />
                </div>
                <div>
                  <h4 className="font-heading font-bold text-white text-sm">
                    {syncSuccess.folderUrl
                      ? `Master Broadsheet & ${syncSuccess.studentCount} Student Results Synced to Drive`
                      : syncSuccess.sharedWithEmail
                      ? `Created & Shared with ${syncSuccess.sharedWithEmail}`
                      : `Successfully Synced ${syncSuccess.tabName} to Google Sheet`}
                  </h4>
                  <p className="text-slate-300 text-xs mt-0.5 tabular-nums">
                    {syncSuccess.folderUrl ? (
                      <span>
                        Files saved inside your school Google Drive folder: <strong className="text-white">Master Broadsheet</strong> plus <strong className="text-white">{syncSuccess.individualSheets?.length || syncSuccess.studentCount} individual student result sheets</strong> with official continuous assessments and remarks.
                      </span>
                    ) : syncSuccess.sharedWithEmail ? (
                      <span>
                        A new Google Sheet was created in Google Drive with tab <strong className="text-white">{syncSuccess.tabName}</strong> ({syncSuccess.studentCount} students) and shared with <strong className="text-white">{syncSuccess.sharedWithEmail}</strong> with full editor access.
                      </span>
                    ) : (
                      <span>
                        Tab <strong className="text-white">{syncSuccess.tabName}</strong> is updated with all {syncSuccess.studentCount} students, continuous assessment, exam marks, and positions.
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 self-end sm:self-center">
                {syncSuccess.folderUrl && (
                  <a
                    href={syncSuccess.folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary-blue px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5"
                  >
                    <Folder className="w-3.5 h-3.5 text-white" />
                    <span>Open School Drive Folder</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
                <a
                  href={syncSuccess.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary-emerald px-3.5 py-2 rounded-lg text-xs flex items-center gap-1.5"
                >
                  <span>Open Master Broadsheet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
                <button
                  type="button"
                  onClick={() => setSyncSuccess(null)}
                  className="btn-secondary-outline px-3 py-2 rounded-lg text-xs"
                >
                  Dismiss
                </button>
              </div>
            </div>
          )}

          {/* Sync Error Banner */}
          {syncError && (
            <div className="bg-[#0B0F19] border border-rose-500/40 rounded-xl p-5 text-xs text-rose-200 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                  <div>
                    <h4 className="font-heading font-bold text-rose-100 text-sm">Google Sheets Authorization Notice</h4>
                    <p className="mt-0.5 text-rose-200/90 leading-relaxed text-xs">
                      {syncError}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSyncError(null)}
                  className="btn-secondary-outline px-2.5 py-1 text-xs rounded-md"
                >
                  Dismiss
                </button>
              </div>

              {/* Special Actionable Guide for Google "Access Blocked / Error 403: access_denied / Testing Mode" */}
              {(syncError.includes("Testing") ||
                syncError.includes("verification") ||
                syncError.includes("testers") ||
                syncError.includes("access_denied") ||
                syncError.includes("closed")) && (
                <div className="p-4 bg-[#111827] rounded-xl border border-blue-500/30 text-slate-200 space-y-3">
                  <div className="font-heading font-bold text-xs text-blue-300 flex items-center gap-1.5">
                    <Sparkles className="w-4 h-4 text-blue-400" />
                    <span>Why did Google show "Access blocked: has not completed verification"?</span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed">
                    Google Cloud OAuth consent screens start in <strong className="text-blue-300 font-semibold">"Testing"</strong> mode by default. In Testing mode, Google blocks any teacher whose email isn't on the approved test users list (giving <code className="text-rose-300 font-mono-code">Error 403: access_denied</code>).
                  </p>

                  <div className="space-y-1.5 text-xs text-slate-300 bg-[#0B0F19] p-3.5 rounded-lg border border-white/[0.08]">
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
                        and click <strong className="text-white bg-emerald-950 px-1.5 py-0.5 rounded border border-emerald-700">"PUBLISH APP"</strong>. This switches status from "Testing" to "In Production", allowing any teacher to sign in.
                      </li>
                      <li>
                        <strong>Add Individual Teachers:</strong> In the same consent screen under <strong>"Test users"</strong>, click <strong>"+ ADD USERS"</strong> and enter their Gmail address.
                      </li>
                    </ol>
                  </div>

                  {/* Immediate Zero-Auth Action */}
                  <div className="pt-1 flex flex-wrap items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={handleCopyAndOpenGoogleSheets}
                      className="btn-primary-emerald px-3.5 py-2 rounded-lg flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-4 h-4 text-white" />
                      <span>1-Click Copy &amp; Open Google Sheets (No Login Required)</span>
                    </button>
                    <a
                      href="https://console.cloud.google.com/apis/credentials/consent?project=gen-lang-client-0666207801"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn-secondary-outline px-3 py-2 rounded-lg flex items-center gap-1.5"
                    >
                      <span>Open Google Cloud Settings</span>
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  </div>
                </div>
              )}

              <div className="bg-[#111827] rounded-lg p-3 border border-white/[0.08] text-xs text-slate-300 flex items-center justify-between gap-2 flex-wrap">
                <span>
                  Tip: You can always click <strong>"Copy &amp; Open Google Sheets (No Login)"</strong> to paste all marks into cell A1 with zero permissions needed.
                </span>
                <button
                  type="button"
                  onClick={handleCopyFormattedForSheet}
                  className="btn-secondary-outline px-2.5 py-1 rounded-md text-xs shrink-0"
                >
                  Copy Rows
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
