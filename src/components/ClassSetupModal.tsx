import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Check,
  GraduationCap,
  Link as LinkIcon,
  Layers,
  Calendar,
  Camera,
  Upload,
  User,
  School,
  FileSpreadsheet,
  Trash2,
  Sparkles,
  Mail,
  Send,
  HelpCircle,
  Copy,
  ExternalLink,
  AlertCircle,
  Loader2,
  HardDrive,
} from "lucide-react";
import type { ClassMetadata, AdminDestinationType } from "../types";
import { extractSpreadsheetId } from "../utils/googleSheetsService";
import {
  getActiveSchool,
  updateSchoolGoogleDriveFolder,
  extractFolderIdFromInput,
} from "../utils/supabaseClient";

interface ClassSetupModalProps {
  isOpen: boolean;
  onClose: () => void;
  metadata: ClassMetadata;
  onSaveMetadata: (newMeta: ClassMetadata) => void;
  adminSheetUrl: string;
  onAdminSheetUrlChange: (url: string) => void;
}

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

export const ClassSetupModal: React.FC<ClassSetupModalProps> = ({
  isOpen,
  onClose,
  metadata,
  onSaveMetadata,
  adminSheetUrl,
  onAdminSheetUrlChange,
}) => {
  // Active inner tab in the centered modal
  const [activeTab, setActiveTab] = useState<"class_sheet" | "pictures" | "school_info">("class_sheet");

  // Form State
  const [formData, setFormData] = useState<ClassMetadata>({ ...metadata });
  const [localAdminUrl, setLocalAdminUrl] = useState<string>(adminSheetUrl);
  const [adminDestType, setAdminDestType] = useState<AdminDestinationType>(
    metadata.adminDestinationType || "sheet_url"
  );
  const [localAdminEmail, setLocalAdminEmail] = useState<string>(
    metadata.adminEmail || ""
  );

  // Parse Class Level & Arm
  const [selectedLevel, setSelectedLevel] = useState<string>(() => {
    const raw = (metadata.className || "").trim();
    for (const lvl of CLASS_LEVELS) {
      if (raw.toUpperCase().startsWith(lvl.id.toUpperCase())) {
        return lvl.id;
      }
    }
    return "JSS 1";
  });

  const [selectedArm, setSelectedArm] = useState<string>(() => {
    const raw = (metadata.className || "").trim();
    for (const lvl of CLASS_LEVELS) {
      if (raw.toUpperCase().startsWith(lvl.id.toUpperCase())) {
        const rem = raw.slice(lvl.id.length).trim();
        return rem || "A";
      }
    }
    return "A";
  });

  const [isCustomClass, setIsCustomClass] = useState<boolean>(false);
  const [customClassName, setCustomClassName] = useState<string>("");

  // Pictures state
  const [teacherPhoto, setTeacherPhoto] = useState<string>(metadata.teacherPhotoUrl || "");
  const [schoolLogo, setSchoolLogo] = useState<string>(metadata.schoolLogoUrl || "");

  // Google Drive SaaS Multi-School Folder Integration State
  const [driveFolderInput, setDriveFolderInput] = useState<string>(() => {
    const sc = getActiveSchool();
    return sc?.googleDriveFolderId || sc?.google_drive_folder_id || "";
  });
  const [isVerifyingDrive, setIsVerifyingDrive] = useState<boolean>(false);
  const [driveVerifySuccess, setDriveVerifySuccess] = useState<string | null>(() => {
    const sc = getActiveSchool();
    return (sc?.googleDriveFolderId || sc?.google_drive_folder_id) ? "Connection Verified" : null;
  });
  const [driveVerifyError, setDriveVerifyError] = useState<string | null>(null);

  const handleVerifyAndSaveDriveFolder = async () => {
    const activeSchool = getActiveSchool();
    if (!activeSchool) {
      setDriveVerifyError("Please log in to a registered school to save the Google Sheet or Drive folder.");
      return;
    }

    const folderId = extractFolderIdFromInput(driveFolderInput);
    if (!folderId) {
      setDriveVerifyError("Please enter a valid Google Sheet or Google Drive folder link.");
      return;
    }

    setIsVerifyingDrive(true);
    setDriveVerifyError(null);
    setDriveVerifySuccess(null);

    try {
      const res = await updateSchoolGoogleDriveFolder(activeSchool.id, folderId);
      if (!res.success) {
        setDriveVerifyError(res.error || "Failed to verify access. Please ensure access permissions are set to 'Editor'.");
      } else {
        const successLabel = res.isSpreadsheet
          ? `Master Broadsheet Connected: ${res.folderName || "Spreadsheet"}`
          : `Google Drive Folder Connected: ${res.folderName || "Folder"}`;
        setDriveVerifySuccess(successLabel);
        if (res.spreadsheetUrl) {
          setLocalAdminUrl(res.spreadsheetUrl);
        }
      }
    } catch (err: any) {
      setDriveVerifyError(err.message || "Failed to save Google Sheet or Drive folder.");
    } finally {
      setIsVerifyingDrive(false);
    }
  };

  const teacherInputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);

  // Synchronize when opening
  useEffect(() => {
    setFormData({ ...metadata });
    setLocalAdminUrl(adminSheetUrl);
    setAdminDestType(metadata.adminDestinationType || "sheet_url");
    setLocalAdminEmail(metadata.adminEmail || "");
    setTeacherPhoto(metadata.teacherPhotoUrl || "");
    const sc = getActiveSchool();
    setSchoolLogo(sc?.schoolLogo || metadata.schoolLogoUrl || "");
    if (sc?.googleDriveFolderId || sc?.google_drive_folder_id) {
      setDriveFolderInput(sc.googleDriveFolderId || sc.google_drive_folder_id || "");
    }
  }, [metadata, adminSheetUrl, isOpen]);

  // Compute combined class tab name (e.g. "JSS 1A", "SS 2 Science")
  const computedClassName = React.useMemo(() => {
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

  // Prevent background scrolling while modal is open
  useEffect(() => {
    if (isOpen) {
      const originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
      return () => {
        document.body.style.overflow = originalOverflow;
      };
    }
  }, [isOpen]);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  // Handle Photo Upload (Resize & convert to Base64)
  const handlePhotoUpload = (
    e: React.ChangeEvent<HTMLInputElement>,
    type: "teacher" | "logo"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const base64 = event.target?.result as string;
      if (type === "teacher") {
        setTeacherPhoto(base64);
      } else {
        setSchoolLogo(base64);
      }
    };
    reader.readAsDataURL(file);
  };

  const handlePasteFromClipboard = async () => {
    try {
      if (navigator?.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text) {
          setLocalAdminUrl(text.trim());
        }
      }
    } catch {}
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAdminSheetUrlChange(localAdminUrl.trim());

    if (driveFolderInput.trim()) {
      const activeSchool = getActiveSchool();
      const folderId = extractFolderIdFromInput(driveFolderInput);
      if (activeSchool && folderId) {
        updateSchoolGoogleDriveFolder(activeSchool.id, folderId).catch(() => {});
      }
    }

    const updatedMeta: ClassMetadata = {
      ...formData,
      className: computedClassName,
      teacherPhotoUrl: teacherPhoto,
      schoolLogoUrl: schoolLogo,
      adminDestinationType: adminDestType,
      adminEmail: localAdminEmail.trim(),
    };

    onSaveMetadata(updatedMeta);
    onClose();
  };

  const extractedId = extractSpreadsheetId(localAdminUrl);
  const isSeniorClass = selectedLevel.startsWith("SS");

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="class-setup-title"
      className="fixed inset-0 z-50 bg-[#0B0F19]/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      {/* Centered Modal Card */}
      <div
        className="relative bg-[#111827] border border-white/[0.08] rounded-2xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 pt-5 pb-4 bg-[#111827] border-b border-white/[0.08] shrink-0">
          <div className="flex items-start sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
              <div className="w-10 h-10 rounded-xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-blue-400 shrink-0">
                <GraduationCap className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 id="class-setup-title" className="font-heading text-base sm:text-lg font-bold text-white tracking-tight">
                    Class &amp; Sheet Configuration
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-mono-code font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                    Tab: {computedClassName}
                  </span>
                </div>
                <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
                  Setup your class marks routing, pictures, and admin sheet sync
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="Cancel and close form"
              className="w-9 h-9 flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 border border-transparent hover:border-slate-700 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Inner Navigation Tabs */}
          <div className="flex items-center gap-1.5 p-1 bg-[#0B0F19] rounded-xl border border-white/[0.08] text-xs overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => setActiveTab("class_sheet")}
              className={`flex-1 whitespace-nowrap shrink-0 py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "class_sheet"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-300 font-medium hover:text-white hover:bg-slate-800/60"
              }`}
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>1. Class &amp; Sheet</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("pictures")}
              className={`flex-1 whitespace-nowrap shrink-0 py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "pictures"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-300 font-medium hover:text-white hover:bg-slate-800/60"
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>2. Pictures</span>
              {(teacherPhoto || schoolLogo) && (
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 ml-0.5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("school_info")}
              className={`flex-1 whitespace-nowrap shrink-0 py-2 px-3 rounded-lg flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                activeTab === "school_info"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-300 font-medium hover:text-white hover:bg-slate-800/60"
              }`}
            >
              <School className="w-3.5 h-3.5" />
              <span>3. School Info</span>
            </button>
          </div>
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5 text-slate-200 text-xs sm:text-sm">
          {/* TAB 1: Class Level, Arm & Admin Google Sheet */}
          {activeTab === "class_sheet" && (
            <div className="space-y-5 animate-in fade-in duration-150">
              {/* Admin Destination Option */}
              <div className="p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                  <div className="flex items-center gap-2">
                    <Send className="w-4 h-4 text-blue-400" />
                    <span className="font-heading text-xs font-semibold uppercase tracking-wider text-white">
                      Where Should Student Scores Go?
                    </span>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-medium select-none self-start sm:self-auto">
                    {adminDestType === "sheet_url" ? "Target Existing Link" : "Create New in Admin Gmail"}
                  </span>
                </div>

                {/* Toggle Switch */}
                <div className="grid grid-cols-2 p-1 bg-[#111827] rounded-xl border border-white/[0.08] gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAdminDestType("sheet_url")}
                    className={`h-10 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      adminDestType === "sheet_url"
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                    }`}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    <span>Admin Link</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAdminDestType("admin_email")}
                    className={`h-10 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                      adminDestType === "admin_email"
                        ? "bg-[#2563EB] text-white shadow-sm"
                        : "text-slate-300 hover:text-white hover:bg-slate-800/60"
                    }`}
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Admin Gmail</span>
                  </button>
                </div>

                {/* Sub-form A: Admin Google Sheet Link */}
                {adminDestType === "sheet_url" && (
                  <div className="space-y-2 pt-1 animate-in fade-in duration-150">
                    <label className="block text-xs font-medium text-slate-200">
                      Admin Google Sheet Link
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="text"
                        value={localAdminUrl}
                        onChange={(e) => setLocalAdminUrl(e.target.value)}
                        placeholder="https://docs.google.com/spreadsheets/d/..."
                        className="w-full h-11 pl-3.5 pr-20 bg-[#111827] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
                      />
                      <div className="absolute right-2 flex items-center gap-1">
                        {localAdminUrl ? (
                          <button
                            type="button"
                            onClick={() => setLocalAdminUrl("")}
                            className="p-1.5 rounded text-slate-400 hover:text-white cursor-pointer"
                            title="Clear"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={handlePasteFromClipboard}
                            className="px-2.5 py-1 text-xs font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 rounded-md cursor-pointer"
                          >
                            Paste
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">
                        Marks sync directly into the <strong className="text-white">"{computedClassName}"</strong> tab.
                      </span>
                      {extractedId && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium select-none">
                          <Check className="w-3 h-3" />
                          <span>Valid Sheet ID</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Sub-form B: Admin Gmail */}
                {adminDestType === "admin_email" && (
                  <div className="space-y-2 pt-1 animate-in fade-in duration-150">
                    <label className="block text-xs font-medium text-slate-200">
                      Admin Gmail or School Email Address
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="email"
                        value={localAdminEmail}
                        onChange={(e) => setLocalAdminEmail(e.target.value)}
                        placeholder="e.g. principal@school.edu.ng"
                        className="w-full h-11 pl-3.5 pr-24 bg-[#111827] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-xs sm:text-sm text-white placeholder-slate-500 focus:outline-none"
                      />
                      <div className="absolute right-2 flex items-center gap-1">
                        {!localAdminEmail.includes("@") && (
                          <button
                            type="button"
                            onClick={() => setLocalAdminEmail((prev) => (prev.trim() ? `${prev.trim()}@gmail.com` : "admin@gmail.com"))}
                            className="px-2 py-1 text-[11px] font-medium text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 rounded-md cursor-pointer"
                          >
                            + @gmail.com
                          </button>
                        )}
                        {localAdminEmail && (
                          <button
                            type="button"
                            onClick={() => setLocalAdminEmail("")}
                            className="p-1.5 rounded text-slate-400 hover:text-white cursor-pointer"
                            title="Clear"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400 leading-normal">
                        Creates a Google Sheet titled <strong className="text-slate-200">"{formData.schoolName || 'School'} - {computedClassName}"</strong> and shares editor access.
                      </span>
                      {localAdminEmail.includes("@") && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-medium select-none">
                          <Check className="w-3 h-3" />
                          <span>Email Valid</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Class Level Selector */}
              <div className="space-y-2.5">
                <label className="block text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5" />
                  <span>Class Level (JSS 1 to SS 3)</span>
                </label>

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
                        className={`py-2.5 px-2 rounded-xl text-xs font-semibold transition-all flex flex-col items-center justify-center cursor-pointer border ${
                          isActive
                            ? "bg-blue-600/20 border-blue-500 text-white ring-1 ring-blue-500/40"
                            : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500"
                        }`}
                      >
                        <div className="flex items-center gap-1">
                          {isActive && <Check className="w-3 h-3 text-blue-400" />}
                          <span>{lvl.label}</span>
                        </div>
                        <span className={`text-[10px] font-normal ${isActive ? "text-blue-200" : "text-slate-500"}`}>
                          {lvl.desc.replace("Junior Sec", "JSS").replace("Senior Sec", "SS")}
                        </span>
                      </button>
                    );
                  })}
                </div>

                {/* Custom toggle */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setIsCustomClass((prev) => !prev)}
                    className={`h-9 px-3 rounded-lg text-xs border transition-colors cursor-pointer shrink-0 ${
                      isCustomClass
                        ? "bg-blue-600/15 border-blue-500 text-blue-200 font-semibold"
                        : "btn-secondary-outline"
                    }`}
                  >
                    {isCustomClass ? "Using Custom Class Name" : "+ Custom Class Name"}
                  </button>

                  {isCustomClass && (
                    <input
                      type="text"
                      value={customClassName}
                      onChange={(e) => setCustomClassName(e.target.value)}
                      placeholder="e.g. JSS 1 Gold, Primary 5..."
                      className="flex-1 h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                  )}
                </div>
              </div>

              {/* Class Arm / Stream */}
              {!isCustomClass && (
                <div className="space-y-2.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5" />
                    <span>Class Arm / Stream</span>
                  </label>

                  <div className="flex flex-wrap gap-2">
                    {STANDARD_ARMS.map((arm) => {
                      const isActive = selectedArm === arm;
                      return (
                        <button
                          key={arm}
                          type="button"
                          onClick={() => setSelectedArm(arm)}
                          className={`w-11 h-11 rounded-xl text-xs font-semibold transition-all cursor-pointer border ${
                            isActive
                              ? "bg-blue-600/20 border-blue-500 text-white ring-1 ring-blue-500/40"
                              : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500"
                          }`}
                        >
                          {arm}
                        </button>
                      );
                    })}

                    {isSeniorClass &&
                      SENIOR_STREAMS.map((st) => {
                        const isActive = selectedArm === st;
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() => setSelectedArm(st)}
                            className={`px-3.5 h-11 rounded-xl text-xs font-semibold transition-all cursor-pointer border flex items-center gap-1.5 ${
                              isActive
                                ? "bg-blue-600/20 border-blue-500 text-white ring-1 ring-blue-500/40"
                                : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500"
                            }`}
                          >
                            {isActive && <Check className="w-3 h-3 text-blue-400" />}
                            <span>{st}</span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Term and Academic Year */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Academic Term</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {TERMS.map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setFormData({ ...formData, term: t })}
                        className={`h-10 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${
                          formData.term === t
                            ? "bg-blue-600/20 border-blue-500 text-white"
                            : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500"
                        }`}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>Academic Session</span>
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {ACADEMIC_YEARS.map((y) => (
                      <button
                        key={y}
                        type="button"
                        onClick={() => setFormData({ ...formData, academicYear: y })}
                        className={`h-10 rounded-lg text-xs font-semibold tabular-nums transition-all cursor-pointer border ${
                          formData.academicYear === y
                            ? "bg-blue-600/20 border-blue-500 text-white"
                            : "bg-[#0B0F19] text-slate-300 hover:text-white border-slate-700/80 hover:border-slate-500"
                        }`}
                      >
                        {y}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Preview Routing Card */}
              <div className="bg-[#0B0F19] border border-white/[0.08] rounded-xl p-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">
                  When you sync marks, the Admin Teacher opens the{" "}
                  <strong className="text-white font-semibold">{computedClassName}</strong> tab to view all students, CA (40), Exam (60), Totals, and Ranks.
                </p>
              </div>
            </div>
          )}

          {/* TAB 2: Pictures & Identity */}
          {activeTab === "pictures" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="bg-[#0B0F19] border border-white/[0.08] rounded-2xl p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-heading text-xs font-semibold uppercase tracking-wider text-blue-300 flex items-center gap-1.5">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Pictures (Teacher Photo &amp; School Crest)</span>
                  </span>
                  <span className="text-xs text-slate-400">Optional • Shown on reports</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Teacher Profile Photo */}
                  <div className="flex items-center gap-3 bg-[#111827] p-4 rounded-xl border border-white/[0.08]">
                    <div className="relative w-16 h-16 rounded-full bg-slate-800 border-2 border-blue-500/60 overflow-hidden flex items-center justify-center shrink-0">
                      {teacherPhoto ? (
                        <img src={teacherPhoto} alt="Teacher" className="w-full h-full object-cover" />
                      ) : (
                        <User className="w-8 h-8 text-slate-400" />
                      )}
                      <button
                        type="button"
                        onClick={() => teacherInputRef.current?.click()}
                        className="absolute inset-0 bg-black/50 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] cursor-pointer"
                        title="Upload picture"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-white text-xs truncate">Teacher Picture</div>
                      <div className="text-[11px] text-slate-400 truncate mb-2">Report card signature</div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => teacherInputRef.current?.click()}
                          className="btn-primary-blue px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{teacherPhoto ? "Change" : "Upload"}</span>
                        </button>
                        {teacherPhoto && (
                          <button
                            type="button"
                            onClick={() => setTeacherPhoto("")}
                            className="p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="file"
                        ref={teacherInputRef}
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(e, "teacher")}
                      />
                    </div>
                  </div>

                  {/* School Logo / Crest */}
                  <div className="flex items-center gap-3 bg-[#111827] p-4 rounded-xl border border-white/[0.08]">
                    <div className="relative w-16 h-16 rounded-xl bg-slate-800 border-2 border-emerald-500/60 overflow-hidden flex items-center justify-center shrink-0 p-1">
                      {schoolLogo ? (
                        <img src={schoolLogo} alt="School Logo" className="w-full h-full object-contain" />
                      ) : (
                        <GraduationCap className="w-8 h-8 text-emerald-400" />
                      )}
                      <button
                        type="button"
                        onClick={() => logoInputRef.current?.click()}
                        className="absolute inset-0 bg-black/50 opacity-0 hover:opacity-100 transition-opacity flex items-center justify-center text-white text-[10px] cursor-pointer"
                        title="Upload logo"
                      >
                        Edit
                      </button>
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="font-semibold text-white text-xs truncate">School Crest Badge</div>
                      <div className="text-[11px] text-slate-400 truncate mb-2">Emblem on header</div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => logoInputRef.current?.click()}
                          className="btn-primary-emerald px-3 py-1.5 rounded-lg text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Upload className="w-3 h-3" />
                          <span>{schoolLogo ? "Change" : "Upload"}</span>
                        </button>
                        {schoolLogo && (
                          <button
                            type="button"
                            onClick={() => setSchoolLogo("")}
                            className="p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/40 cursor-pointer"
                            title="Remove"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                      <input
                        type="file"
                        ref={logoInputRef}
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => handlePhotoUpload(e, "logo")}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 3: School Information */}
          {activeTab === "school_info" && (
            <div className="space-y-4 animate-in fade-in duration-150">
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">Official School Name</label>
                <input
                  type="text"
                  value={formData.schoolName}
                  onChange={(e) => setFormData({ ...formData, schoolName: e.target.value })}
                  placeholder="e.g. Kings and Queens Senior Secondary School"
                  className="w-full h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-200">Form Teacher Name</label>
                  <input
                    type="text"
                    value={formData.teacherName}
                    onChange={(e) => setFormData({ ...formData, teacherName: e.target.value })}
                    placeholder="e.g. Mr. Emmanuel Okon"
                    className="w-full h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-medium text-slate-200">Principal Name</label>
                  <input
                    type="text"
                    value={formData.principalName}
                    onChange={(e) => setFormData({ ...formData, principalName: e.target.value })}
                    placeholder="e.g. Chief Examiner"
                    className="w-full h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-slate-200">School Motto</label>
                <input
                  type="text"
                  value={formData.schoolMotto}
                  onChange={(e) => setFormData({ ...formData, schoolMotto: e.target.value })}
                  placeholder="e.g. Excellence, Integrity & Leadership"
                  className="w-full h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                />
              </div>

              {/* Multi-School SaaS Storage */}
              <div className="mt-4 p-5 rounded-2xl bg-[#0B0F19] border border-white/[0.08] space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                      <HardDrive className="w-4 h-4" />
                    </div>
                    <div>
                      <h4 className="font-heading text-xs font-semibold text-white">
                        School Master Google Sheet / Drive Folder
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Automated class sheet syncing directly inside your school account
                      </p>
                    </div>
                  </div>
                  {driveVerifySuccess && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 flex items-center gap-1 select-none">
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>{driveVerifySuccess}</span>
                    </span>
                  )}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-medium text-slate-200">
                    Master Google Sheet Link or Drive Folder URL
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      value={driveFolderInput}
                      onChange={(e) => {
                        setDriveFolderInput(e.target.value);
                        if (driveVerifyError) setDriveVerifyError(null);
                      }}
                      placeholder="Paste Master Sheet URL or Folder Link"
                      className="flex-1 h-11 px-3.5 bg-[#111827] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={handleVerifyAndSaveDriveFolder}
                      disabled={isVerifyingDrive || !driveFolderInput.trim()}
                      className="btn-primary-blue h-11 px-4 rounded-lg text-xs flex items-center justify-center gap-1.5 disabled:opacity-50 cursor-pointer shrink-0"
                    >
                      {isVerifyingDrive ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Verifying...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Verify &amp; Connect</span>
                        </>
                      )}
                    </button>
                  </div>
                  <div>
                    <a
                      href="https://sheets.new"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-blue-400 hover:text-blue-300 underline font-medium inline-flex items-center gap-1 text-xs"
                    >
                      <span>Create a new sheet at sheets.new</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {driveVerifySuccess && (
                    <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs font-medium flex items-center gap-2 break-words">
                      <Check className="w-4 h-4 text-emerald-400 shrink-0" />
                      <span>Connection Verified</span>
                    </div>
                  )}

                  {driveVerifyError && (
                    <div className="p-2.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs flex items-center gap-1.5 break-words">
                      <AlertCircle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span>{driveVerifyError}</span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </form>

        {/* Modal Footer Actions */}
        <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-between gap-2.5 px-5 sm:px-6 py-4 border-t border-white/[0.08] bg-[#111827] shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="btn-secondary-outline h-11 px-4 rounded-xl text-xs cursor-pointer text-center"
          >
            Cancel / Skip for Now
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            className="btn-primary-blue h-11 px-6 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer text-center"
          >
            <Check className="w-4 h-4" />
            <span>Save &amp; Continue to {computedClassName}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
