import React, { useState } from "react";
import { safeLocalStorage } from "../utils/safeStorage";
import {
  X,
  CheckCircle2,
  AlertTriangle,
  ZoomIn,
  ZoomOut,
  Maximize2,
  FileCheck2,
  Sparkles,
  ArrowRight,
  Calculator,
  Type,
  PenTool,
  Check,
  Eye,
} from "lucide-react";

const sampleGradeSheetImg = "/assets/sample_grade_sheet.jpg";

interface ScanSheetInstructionModalProps {
  isOpen: boolean;
  onClose: () => void;
  onContinue?: () => void;
}

export const ScanSheetInstructionModal: React.FC<ScanSheetInstructionModalProps> = ({
  isOpen,
  onClose,
  onContinue,
}) => {
  const [dontShowAgain, setDontShowAgain] = useState<boolean>(() => {
    try {
      return safeLocalStorage.getItem("tp_hide_sheet_instructions") === "true";
    } catch {
      return false;
    }
  });

  const [isZoomed, setIsZoomed] = useState<boolean>(false);

  if (!isOpen) return null;

  const handleClose = () => {
    try {
      if (dontShowAgain) {
        safeLocalStorage.setItem("tp_hide_sheet_instructions", "true");
      } else {
        safeLocalStorage.removeItem("tp_hide_sheet_instructions");
      }
    } catch {}
    onClose();
    if (onContinue) onContinue();
  };

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 z-[75] flex items-center justify-center bg-black/85 backdrop-blur-md p-3 sm:p-5 overflow-y-auto animate-in fade-in duration-200"
        role="dialog"
        aria-modal="true"
        aria-labelledby="instruction-modal-title"
      >
        <div className="relative w-full max-w-3xl my-auto bg-[#111827] border border-white/10 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
          {/* Top Banner & Header */}
          <div className="relative px-5 py-4 sm:px-7 sm:py-5 border-b border-white/10 bg-[#111827] flex items-start justify-between gap-4">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
                <FileCheck2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 select-none">
                    Scanner Guide
                  </span>
                  <span className="text-xs text-slate-400">Score Extraction Preparation</span>
                </div>
                <h2
                  id="instruction-modal-title"
                  className="text-base sm:text-lg font-bold text-white tracking-tight mt-1"
                >
                  Score Sheet Instructions &amp; Sample Guide
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={handleClose}
              className="btn-secondary-outline p-2 rounded-lg shrink-0"
              title="Close guide"
              aria-label="Close guide"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Modal Scrollable Body */}
          <div className="p-5 sm:p-6 space-y-5 overflow-y-auto flex-1 text-slate-200 text-xs sm:text-sm">
            {/* Highlight Banner */}
            <div className="p-4 rounded-xl bg-blue-500/10 border border-blue-500/25 flex items-start gap-3">
              <Sparkles className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
              <div className="space-y-1 text-xs">
                <div className="font-semibold text-blue-200">
                  Review this checklist before scanning or photographing your score sheet
                </div>
                <p className="text-slate-300 leading-relaxed">
                  Following these formatting guidelines ensures all student names and test/exam marks are extracted accurately.
                </p>
              </div>
            </div>

            {/* 4 Core Rules Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {/* Rule 1 */}
              <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs tabular-nums shrink-0">
                    1
                  </span>
                  <Type className="w-4 h-4 text-blue-400 shrink-0" />
                  <h3 className="font-semibold text-white text-xs sm:text-sm">
                    Names in CAPITAL LETTERS
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed pl-8">
                  Write all student names clearly in{" "}
                  <strong className="text-white uppercase">CAPITAL LETTERS</strong> (e.g.{" "}
                  <span className="font-mono-code text-blue-300 font-semibold">AGUEKWE IFEANYICHUKWU</span>).
                  Uppercase block letters prevent spelling mix-ups.
                </p>
              </div>

              {/* Rule 2 */}
              <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs tabular-nums shrink-0">
                    2
                  </span>
                  <PenTool className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="font-semibold text-white text-xs sm:text-sm">
                    Legible Letters &amp; Numbers
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed pl-8">
                  Write letters and scores cleanly with dark ink. Keep clear distinction between{" "}
                  <span className="font-mono-code font-semibold text-emerald-300">0</span> vs{" "}
                  <span className="font-mono-code font-semibold text-emerald-300">6</span>,{" "}
                  <span className="font-mono-code font-semibold text-emerald-300">1</span> vs{" "}
                  <span className="font-mono-code font-semibold text-emerald-300">7</span>, and{" "}
                  <span className="font-mono-code font-semibold text-emerald-300">3</span> vs{" "}
                  <span className="font-mono-code font-semibold text-emerald-300">8</span>.
                </p>
              </div>

              {/* Rule 3 */}
              <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-blue-600 text-white flex items-center justify-center font-bold text-xs tabular-nums shrink-0">
                    3
                  </span>
                  <Calculator className="w-4 h-4 text-blue-400 shrink-0" />
                  <h3 className="font-semibold text-white text-xs sm:text-sm">
                    Leave Column 100 (Total) Empty
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed pl-8">
                  You can leave the <strong className="text-white">100 (Total) column empty</strong>.
                  Totals, averages, positions, grades, and remarks are computed automatically.
                </p>
              </div>

              {/* Rule 4 */}
              <div className="p-4 rounded-xl bg-[#0B0F19] border border-white/10 space-y-2">
                <div className="flex items-center gap-2.5">
                  <span className="w-6 h-6 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs tabular-nums shrink-0">
                    4
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  <h3 className="font-semibold text-white text-xs sm:text-sm">
                    Cross-Check &amp; Edit Anytime
                  </h3>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed pl-8">
                  Review extracted names and scores in the Sheet Matrix and click any cell to adjust values immediately.
                </p>
              </div>
            </div>

            {/* Picture Preview Section */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Eye className="w-4 h-4 text-blue-400" />
                  <h3 className="font-semibold text-white text-xs sm:text-sm">
                    Sample Grade Sheet Layout
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsZoomed(true)}
                  className="btn-secondary-outline px-3 py-1.5 rounded-lg text-xs flex items-center gap-1.5"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  <span>Zoom &amp; Enlarge</span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => setIsZoomed(true)}
                className="w-full text-left group relative rounded-xl border border-white/10 bg-[#0B0F19] overflow-hidden cursor-pointer hover:border-blue-500/50 transition-all block"
              >
                <img
                  src={sampleGradeSheetImg}
                  alt="Sample Classroom Grade Sheet with student names in capital letters and score columns"
                  className="w-full h-44 sm:h-56 object-cover object-top group-hover:scale-[1.02] transition-transform duration-300"
                  onError={(e) => {
                    (e.currentTarget as HTMLImageElement).src = "/assets/sample_grade_sheet.jpg";
                  }}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80 group-hover:opacity-60 transition-opacity" />

                <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between text-xs text-white font-medium">
                  <span className="bg-[#0B0F19]/90 px-2.5 py-1 rounded-full border border-white/15 flex items-center gap-1.5">
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Capital Student Names • Test (40) • Exam (60)
                  </span>
                  <span className="hidden sm:inline-flex bg-blue-600 text-white font-medium px-2.5 py-0.5 rounded-full text-xs">
                    Total (100) Column Empty
                  </span>
                </div>
              </button>
              <p className="text-xs text-slate-400">
                Handwritten ledger format: student names in capital block letters, test and exam marks entered clearly, and the Total column left empty.
              </p>
            </div>
          </div>

          {/* Modal Footer Controls */}
          <div className="px-5 py-4 sm:px-7 border-t border-white/10 bg-[#0B0F19] flex flex-col sm:flex-row items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-xs text-slate-300 hover:text-white select-none">
              <input
                type="checkbox"
                checked={dontShowAgain}
                onChange={(e) => setDontShowAgain(e.target.checked)}
                className="w-4 h-4 rounded border-slate-600 bg-[#111827] text-blue-600 focus:ring-blue-500/40"
              />
              <span>Don't show this guide automatically every time</span>
            </label>

            <button
              type="button"
              onClick={handleClose}
              className="btn-primary-blue w-full sm:w-auto h-11 px-5 rounded-lg text-sm flex items-center justify-center gap-2"
            >
              <span>I Understand &amp; Continue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Lightbox High-Resolution Zoom Overlay */}
      {isZoomed && (
        <div
          className="fixed inset-0 z-[85] flex items-center justify-center bg-black/95 backdrop-blur-md p-2 sm:p-4"
          onClick={() => setIsZoomed(false)}
        >
          <div
            className="relative max-w-5xl w-full max-h-[96vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-full flex items-center justify-between p-2 text-white">
              <span className="text-xs sm:text-sm font-semibold text-blue-300 flex items-center gap-2">
                <FileCheck2 className="w-4 h-4" />
                Sample Grade Sheet Full-Size Preview
              </span>
              <button
                type="button"
                onClick={() => setIsZoomed(false)}
                className="btn-secondary-outline p-2 rounded-lg"
                title="Close Zoom"
                aria-label="Close Zoom"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="w-full overflow-auto max-h-[85vh] rounded-xl border border-white/10 bg-[#0B0F19] shadow-2xl flex items-center justify-center">
              <img
                src={sampleGradeSheetImg}
                alt="Enlarged Sample Classroom Grade Sheet"
                className="max-w-none w-full object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = "/assets/sample_grade_sheet.jpg";
                }}
              />
            </div>
            <p className="text-xs text-slate-400 mt-2 text-center">
              Click anywhere outside or press Close to return to the guide.
            </p>
          </div>
        </div>
      )}
    </>
  );
};
