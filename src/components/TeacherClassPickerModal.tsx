import React, { useState, useMemo } from "react";
import {
  GraduationCap,
  School,
  Sparkles,
  ArrowRight,
  BookOpen,
  Users,
  CheckCircle2,
  AlertCircle,
  Calendar,
  Layers,
  ArrowLeft,
  FileSpreadsheet,
} from "lucide-react";
import { SchoolAccount } from "../types";
import { getSchoolScopedData } from "../utils/supabaseClient";

interface TeacherClassPickerModalProps {
  isOpen: boolean;
  school: SchoolAccount;
  onSelectClass: (className: string, selectedTerm: string, academicYear?: string) => void;
  onClose?: () => void;
  currentTerm?: string;
  currentAcademicYear?: string;
}

const ALPHABET_ARMS = Array.from({ length: 26 }, (_, i) => String.fromCharCode(65 + i));

export const TeacherClassPickerModal: React.FC<TeacherClassPickerModalProps> = ({
  isOpen,
  school,
  onSelectClass,
  currentTerm = "1st Term",
  currentAcademicYear = "2025/2026",
}) => {
  const registeredClasses = school?.registeredClasses || [];

  // Stage 1: Choose base class (JSS 1, SS 2, Primary 3...)
  // Stage 2: That side disappears, letters A-Z, None, or custom class name appear
  const [pickerStage, setPickerStage] = useState<"base_class" | "arm_selection">("base_class");

  // Academic Year / Session state (e.g. 2025/2026) for individual report cards
  const [academicYear, setAcademicYear] = useState<string>(currentAcademicYear || "2025/2026");

  // Base Class state
  const [baseClass, setBaseClass] = useState<string>(() => {
    const raw = registeredClasses[0] || "JSS 1";
    const match = raw.match(/^(.*?)(\s+[A-Za-z])$/);
    if (match) return match[1];
    return raw;
  });

  // Arm state: "A", "B", ... "Z", "NONE", or custom
  const [selectedArm, setSelectedArm] = useState<string>("A");
  const [customArmInput, setCustomArmInput] = useState<string>("");
  const [customBaseClassInput, setCustomBaseClassInput] = useState<string>("");
  const [showCustomBaseClassInput, setShowCustomBaseClassInput] = useState<boolean>(false);

  // Term state
  const [selectedTerm, setSelectedTerm] = useState<string>(currentTerm || "1st Term");

  // Computed final class name that will strictly be used to name the file in Google Drive folder
  const computedClassName = useMemo(() => {
    const trimmedCustom = customArmInput.trim();
    if (trimmedCustom) {
      if (trimmedCustom.toLowerCase().startsWith(baseClass.toLowerCase())) {
        return trimmedCustom;
      }
      return `${baseClass} ${trimmedCustom}`.trim();
    }
    if (selectedArm === "NONE" || !selectedArm) {
      return baseClass.trim();
    }
    return `${baseClass} ${selectedArm}`.trim();
  }, [baseClass, selectedArm, customArmInput]);

  // Check what has been added in First Term, Second Term, and Third Term for this class
  const termsStatus = useMemo(() => {
    if (!school?.id || !computedClassName) {
      return {
        term1: { hasData: false, count: 0 },
        term2: { hasData: false, count: 0 },
        term3: { hasData: false, count: 0 },
      };
    }

    const checkTerm = (termFullName: string, termSlug: string) => {
      // 1. Direct scoped class-term data
      const scopedKey = `class_term_${computedClassName}_${termFullName}`
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "_");
      const stored = getSchoolScopedData<any[]>(school.id, scopedKey, []);
      if (Array.isArray(stored) && stored.length > 0) {
        return { hasData: true, count: stored.length };
      }

      // Also check base class fallback if arm has no data yet
      if (baseClass && baseClass !== computedClassName) {
        const baseKey = `class_term_${baseClass}_${termFullName}`
          .toLowerCase()
          .replace(/[^a-z0-9]/g, "_");
        const baseStored = getSchoolScopedData<any[]>(school.id, baseKey, []);
        if (Array.isArray(baseStored) && baseStored.length > 0) {
          return { hasData: true, count: baseStored.length };
        }
      }

      // 2. Check sync logs / results hub
      const allResults = getSchoolScopedData<any[]>(school.id, "all_classes_results", []);
      const match = allResults.find(
        (r) =>
          ((r.class_name || "").toLowerCase() === computedClassName.toLowerCase() ||
           (r.class_name || "").toLowerCase() === baseClass.toLowerCase()) &&
          (r.term || "").toLowerCase().includes(termSlug)
      );
      if (
        match &&
        (match.student_count > 0 || (match.student_data && match.student_data.length > 0))
      ) {
        return {
          hasData: true,
          count: match.student_count || match.student_data.length,
        };
      }

      return { hasData: false, count: 0 };
    };

    return {
      term1: checkTerm("1st Term", "1"),
      term2: checkTerm("2nd Term", "2"),
      term3: checkTerm("3rd Term", "3"),
    };
  }, [school?.id, computedClassName, baseClass]);

  if (!isOpen || !school) return null;

  // Standard curriculum classes
  const secondaryBaseOptions = ["JSS 1", "JSS 2", "JSS 3", "SS 1", "SS 2", "SS 3"];
  const primaryBaseOptions = ["Primary 1", "Primary 2", "Primary 3", "Primary 4", "Primary 5", "Primary 6"];
  const nurseryBaseOptions = ["Nursery 1", "Nursery 2", "Nursery 3", "Crèche / KG"];

  // Handle immediate selection of base class
  const handleSelectBaseClass = (chosenBase: string) => {
    setBaseClass(chosenBase);
    // User specification: Immediately when they choose for example JSS 1, that side disappears!
    setPickerStage("arm_selection");
  };

  const handleCustomBaseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (customBaseClassInput.trim()) {
      handleSelectBaseClass(customBaseClassInput.trim());
      setCustomBaseClassInput("");
      setShowCustomBaseClassInput(false);
    }
  };

  const handleConfirm = () => {
    if (computedClassName) {
      onSelectClass(computedClassName, selectedTerm, academicYear);
    }
  };

  const isThirdTermSelected =
    selectedTerm.toLowerCase().includes("3") || selectedTerm.toLowerCase().includes("third");
  const isAnnualReady =
    termsStatus.term1.hasData && termsStatus.term2.hasData && termsStatus.term3.hasData;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-[#0B0F19]/85 backdrop-blur-md overflow-y-auto">
      <div
        className="relative w-full max-w-xl rounded-2xl bg-[#111827] border border-white/[0.08] shadow-2xl p-5 sm:p-6 text-white animate-fadeIn my-auto max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* School Crest & Welcome Header */}
        <div className="flex flex-col items-center text-center mb-5 pb-4 border-b border-white/[0.08]">
          <div className="w-14 h-14 rounded-2xl bg-[#0B0F19] border border-white/[0.12] flex items-center justify-center overflow-hidden shadow-md mb-3">
            {school.schoolLogo ? (
              <img
                src={school.schoolLogo}
                alt=""
                className="w-full h-full object-contain p-1"
              />
            ) : (
              <School className="w-7 h-7 text-blue-400" />
            )}
          </div>

          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-medium mb-2 select-none">
            Official School Portal • Teacher Mode
          </span>

          <h2 className="font-heading text-base sm:text-lg font-bold uppercase text-white tracking-tight leading-tight">
            {school.schoolName}
          </h2>

          <p className="text-xs text-slate-400 mt-1 max-w-sm">
            {pickerStage === "base_class"
              ? "Select your base class below (e.g. JSS 1, SS 2, Primary 4):"
              : `Customize arm/letter or class name for ${baseClass}:`}
          </p>
        </div>

        {/* STAGE 1: CHOOSE BASE CLASS */}
        {pickerStage === "base_class" && (
          <div className="space-y-4 mb-2 animate-in fade-in duration-200">
            <div className="flex items-center justify-between gap-2">
              <span className="font-heading text-xs font-semibold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                <span>1. Choose Class Level</span>
              </span>
              <span className="text-[11px] text-slate-400">
                Tap a class to continue
              </span>
            </div>

            <div className="space-y-4 max-h-[46vh] overflow-y-auto pr-1">
              {/* Secondary Section */}
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
                  <GraduationCap className="w-3.5 h-3.5 text-blue-400" />
                  <span>Secondary School Section</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {secondaryBaseOptions.map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => handleSelectBaseClass(cls)}
                      className="p-3 rounded-xl border border-slate-700/80 bg-[#0B0F19] hover:bg-blue-600/15 hover:border-blue-500 text-white font-semibold text-xs sm:text-sm text-left transition-all cursor-pointer flex items-center justify-between group"
                    >
                      <span>{cls}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Primary Section */}
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Primary / Basic Section</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {primaryBaseOptions.map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => handleSelectBaseClass(cls)}
                      className="p-3 rounded-xl border border-slate-700/80 bg-[#0B0F19] hover:bg-blue-600/15 hover:border-blue-500 text-white font-semibold text-xs sm:text-sm text-left transition-all cursor-pointer flex items-center justify-between group"
                    >
                      <span>{cls}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Nursery Section */}
              <div>
                <div className="text-xs font-semibold text-slate-300 mb-2 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-sky-400" />
                  <span>Early Years / Nursery Section</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                  {nurseryBaseOptions.map((cls) => (
                    <button
                      key={cls}
                      type="button"
                      onClick={() => handleSelectBaseClass(cls)}
                      className="p-3 rounded-xl border border-slate-700/80 bg-[#0B0F19] hover:bg-blue-600/15 hover:border-blue-500 text-white font-semibold text-xs sm:text-sm text-left transition-all cursor-pointer flex items-center justify-between group"
                    >
                      <span>{cls}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-500 group-hover:text-blue-400 group-hover:translate-x-0.5 transition-all" />
                    </button>
                  ))}
                </div>
              </div>

              {/* Custom Class Name Option */}
              <div className="pt-1">
                {!showCustomBaseClassInput ? (
                  <button
                    type="button"
                    onClick={() => setShowCustomBaseClassInput(true)}
                    className="btn-secondary-outline w-full h-11 px-3 rounded-xl text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>+ Enter Custom Class Name</span>
                  </button>
                ) : (
                  <form onSubmit={handleCustomBaseSubmit} className="space-y-2">
                    <label className="block text-xs font-medium text-slate-300">
                      Custom Class Name
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        autoFocus
                        value={customBaseClassInput}
                        onChange={(e) => setCustomBaseClassInput(e.target.value)}
                        placeholder="e.g. Grade 7, Basic 8, SS 1..."
                        className="flex-1 h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                      />
                      <div className="flex gap-2">
                        <button
                          type="submit"
                          disabled={!customBaseClassInput.trim()}
                          className="btn-primary-blue h-11 px-4 rounded-lg text-xs disabled:opacity-50 cursor-pointer"
                        >
                          Proceed
                        </button>
                        <button
                          type="button"
                          onClick={() => setShowCustomBaseClassInput(false)}
                          className="btn-secondary-outline h-11 px-3 rounded-lg text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* STAGE 2: ARM, TERM & SESSION */}
        {pickerStage === "arm_selection" && (
          <div className="space-y-5 mb-2 animate-in fade-in slide-in-from-right-4 duration-200">
            <div className="flex items-center justify-between p-3 bg-[#0B0F19] rounded-xl border border-white/[0.08]">
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-400 font-medium">Base Class:</span>
                <span className="px-2.5 py-0.5 rounded-full bg-blue-500/15 text-blue-300 font-semibold text-xs border border-blue-500/30 select-none">
                  {baseClass}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setPickerStage("base_class")}
                className="btn-secondary-outline text-xs flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Change Class</span>
              </button>
            </div>

            <div className="p-3.5 bg-[#0B0F19] border border-emerald-500/30 rounded-xl flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
                <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[11px] uppercase font-semibold text-emerald-400 tracking-wider">
                  Admin Folder Google Sheet File Name
                </div>
                <div className="text-sm font-bold text-white font-mono-code truncate">
                  "{computedClassName}"
                </div>
              </div>
            </div>

            {/* ARM SELECTION: LETTERS A TO Z */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-heading text-xs font-semibold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5" />
                  <span>Choose Arm Letter (A to Z)</span>
                </span>
                <span className="text-xs text-slate-400 font-mono-code">
                  {selectedArm && selectedArm !== "NONE" ? `Arm ${selectedArm}` : "No arm selected"}
                </span>
              </div>

              <div className="grid grid-cols-7 sm:grid-cols-9 gap-1.5 max-h-[22vh] overflow-y-auto p-2 bg-[#0B0F19] rounded-xl border border-white/[0.08]">
                {ALPHABET_ARMS.map((letter) => {
                  const isSelected = selectedArm === letter && !customArmInput.trim();
                  return (
                    <button
                      key={letter}
                      type="button"
                      onClick={() => {
                        setSelectedArm(letter);
                        setCustomArmInput("");
                      }}
                      className={`h-9 rounded-lg font-bold text-xs transition-all cursor-pointer flex items-center justify-center ${
                        isSelected
                          ? "bg-[#2563EB] text-white shadow-sm ring-2 ring-blue-400/50"
                          : "bg-[#111827] border border-slate-700 text-slate-200 hover:text-white hover:border-slate-500"
                      }`}
                    >
                      {letter}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  setSelectedArm("NONE");
                  setCustomArmInput("");
                }}
                className={`w-full h-11 px-3 rounded-xl border text-xs font-semibold transition-all cursor-pointer flex items-center justify-center gap-2 ${
                  selectedArm === "NONE" && !customArmInput.trim()
                    ? "bg-blue-600/15 border-blue-500 text-blue-200"
                    : "bg-[#0B0F19] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500"
                }`}
              >
                {selectedArm === "NONE" && !customArmInput.trim() && (
                  <CheckCircle2 className="w-4 h-4 text-blue-400" />
                )}
                <span>No arm letter (keep as "{baseClass}")</span>
              </button>

              <div className="pt-1 space-y-1.5">
                <label className="block text-xs font-medium text-slate-300">
                  Custom Class or Arm Name (Optional)
                </label>
                <input
                  type="text"
                  value={customArmInput}
                  onChange={(e) => setCustomArmInput(e.target.value)}
                  placeholder={`e.g. Diamond, Gold, Alpha (becomes "${baseClass} Diamond")`}
                  className="w-full h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none"
                />
                <p className="text-[11px] text-slate-400">
                  Example: Entering "Gold" names the Google Sheet file <strong className="text-slate-200">"{baseClass} Gold"</strong>.
                </p>
              </div>
            </div>

            {/* 2. CHOOSE TERM */}
            <div className="space-y-3 pt-4 border-t border-white/[0.08]">
              <span className="font-heading text-xs font-semibold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5" />
                <span>2. Choose Term for {computedClassName}</span>
              </span>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  { id: "1st Term", label: "First Term", status: termsStatus.term1 },
                  { id: "2nd Term", label: "Second Term", status: termsStatus.term2 },
                  { id: "3rd Term", label: "Third Term", status: termsStatus.term3 },
                ].map((t) => {
                  const isActive = selectedTerm === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTerm(t.id)}
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                        isActive
                          ? "bg-blue-600/15 border-blue-500 ring-1 ring-blue-500/40"
                          : "bg-[#0B0F19] border-slate-700/80 hover:border-slate-500"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-white">{t.label}</span>
                        {isActive && <CheckCircle2 className="w-4 h-4 text-blue-400 shrink-0" />}
                      </div>
                      <div>
                        {t.status.hasData ? (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-300 bg-emerald-500/15 px-2 py-0.5 rounded-full border border-emerald-500/30 tabular-nums">
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            <span>Added ({t.status.count})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full border border-slate-700">
                            <AlertCircle className="w-3 h-3 text-slate-400" />
                            <span>Empty</span>
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {isThirdTermSelected && (
                <div
                  className={`p-3.5 rounded-xl border text-xs leading-relaxed ${
                    isAnnualReady
                      ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-200"
                      : "bg-[#0B0F19] border-blue-500/30 text-slate-300"
                  }`}
                >
                  {isAnnualReady ? (
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-white font-semibold">
                          First, Second &amp; Third Terms Ready
                        </strong>
                        All three term score sheets are detected for {computedClassName}. Annual cumulative results and promotion rankings can be calculated.
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 text-blue-400 shrink-0 mt-0.5" />
                      <div>
                        <strong className="block text-white font-semibold mb-0.5">
                          Annual Result Requirement
                        </strong>
                        {!termsStatus.term1.hasData && !termsStatus.term2.hasData ? (
                          <span>
                            First and second terms are empty. All 3 terms must be entered before annual results can be calculated.
                          </span>
                        ) : !termsStatus.term1.hasData ? (
                          <span>First term is empty.</span>
                        ) : !termsStatus.term2.hasData ? (
                          <span>Second term is empty.</span>
                        ) : (
                          <span>Third term is empty.</span>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. ACADEMIC SESSION */}
            <div className="space-y-2.5 pt-4 border-t border-white/[0.08]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-heading text-xs font-semibold text-blue-300 uppercase tracking-wider flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>3. Academic Session / Year</span>
                </span>
                <span className="text-xs font-medium text-emerald-300 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 select-none">
                  Added to Report Cards
                </span>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-medium text-slate-300">
                  Select or Type Academic Session
                </label>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {["2025/2026", "2024/2025", "2026/2027"].map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => setAcademicYear(yr)}
                        className={`h-11 px-3.5 rounded-lg text-xs font-semibold tabular-nums transition-all cursor-pointer border ${
                          academicYear === yr
                            ? "bg-blue-600/15 border-blue-500 text-blue-200"
                            : "bg-[#0B0F19] border-slate-700 text-slate-300 hover:text-white hover:border-slate-500"
                        }`}
                      >
                        {yr}
                      </button>
                    ))}
                  </div>

                  <input
                    type="text"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="e.g. 2025/2026"
                    className="flex-1 h-11 px-3.5 bg-[#0B0F19] border border-slate-700 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25 rounded-lg text-sm text-white placeholder-slate-500 focus:outline-none font-mono-code tabular-nums"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                Stamped automatically on all student broadsheets and individual report cards.
              </p>
            </div>

            <button
              type="button"
              onClick={handleConfirm}
              className="btn-primary-blue w-full min-h-[46px] px-4 py-3 rounded-xl text-xs sm:text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <span>
                Open {computedClassName} ({selectedTerm} • {academicYear}) Workspace
              </span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
