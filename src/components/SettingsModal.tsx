import React, { useState, useEffect } from "react";
import { X, Check, School, FlaskConical } from "lucide-react";
import type { ClassMetadata } from "../types";
import {
  isSandboxModeActive,
  setSandboxMode,
  syncSandboxModeFromServer,
} from "../utils/paymentSecurity";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  metadata: ClassMetadata;
  onSaveMetadata: (newMeta: ClassMetadata) => void;
  onOpenClassSetup?: () => void;
  isTeacherSession?: boolean;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  metadata,
  onSaveMetadata,
  onOpenClassSetup,
  isTeacherSession = false,
}) => {
  const [formData, setFormData] = useState<ClassMetadata>({ ...metadata });
  const [schoolSandboxActive, setSchoolSandboxActive] = useState<boolean>(() =>
    isSandboxModeActive(metadata.schoolId)
  );

  useEffect(() => {
    if (isOpen) {
      setSchoolSandboxActive(isSandboxModeActive(metadata.schoolId));
      syncSandboxModeFromServer(metadata.schoolId).then((active) => {
        setSchoolSandboxActive(active);
      });
    }
  }, [isOpen, metadata.schoolId]);

  const handleToggleSchoolSandbox = () => {
    const next = !schoolSandboxActive;
    setSandboxMode(next, metadata.schoolId, false);
    setSchoolSandboxActive(next);
  };

  // Keep form data in sync if metadata prop changes
  useEffect(() => {
    setFormData({ ...metadata });
  }, [metadata]);

  // Prevent background scrolling while modal is active on mobile & desktop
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveMetadata(formData);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto overscroll-none"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="bg-[#111827] border-t sm:border border-white/10 rounded-t-3xl sm:rounded-2xl max-w-xl w-full max-h-[92vh] sm:max-h-[88vh] flex flex-col shadow-2xl overflow-hidden relative"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Mobile Drag/Pull Indicator Bar */}
        <div className="w-12 h-1.5 bg-slate-700 rounded-full mx-auto mt-2.5 mb-1 sm:hidden shrink-0" />

        {/* Modal Header */}
        <div className="flex items-center justify-between px-5 sm:px-6 py-4 border-b border-white/10 shrink-0 bg-[#111827]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <School className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h2
                id="settings-modal-title"
                className="text-base sm:text-lg font-bold text-white truncate"
              >
                School & Report Configuration
              </h2>
              <p className="text-xs text-slate-400 truncate">Branding, titles & term schedule</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="btn-secondary-outline min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg shrink-0 ml-2"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Scrollable Form Body */}
        <form
          onSubmit={handleSubmit}
          className="flex-1 overflow-y-auto overscroll-contain px-5 sm:px-6 py-5 space-y-4 text-sm"
        >
          {/* Quick Access to Class & Admin Setup Form (School Admin Only) */}
          {!isTeacherSession && onOpenClassSetup && (
            <div className="bg-[#0B0F19] border border-blue-500/30 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-white">
                  Class Level, Admin Sheet &amp; Pictures
                </div>
                <div className="text-xs text-slate-400">
                  Switch class levels, upload Teacher/Crest photos, or link Admin Google Sheet.
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenClassSetup();
                }}
                className="btn-primary-blue px-3.5 py-2 rounded-lg text-xs shrink-0"
              >
                Open Class Setup
              </button>
            </div>
          )}

          {/* School Name */}
          <div className="space-y-1.5">
            <label className="text-slate-200 font-medium text-xs block">
              Official School Name
            </label>
            <input
              type="text"
              value={formData.schoolName}
              onChange={(e) => setFormData({ ...formData, schoolName: e.target.value })}
              className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
              placeholder="St. Augustine Royal College"
              required
            />
          </div>

          {/* School Motto & Class Name */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                School Motto
              </label>
              <input
                type="text"
                value={formData.schoolMotto}
                onChange={(e) => setFormData({ ...formData, schoolMotto: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="Excellence & Integrity"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                Class / Grade Name
              </label>
              <input
                type="text"
                value={formData.className}
                onChange={(e) => setFormData({ ...formData, className: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="Grade 10 Alpha"
                required
              />
            </div>
          </div>

          {/* Term & Academic Session */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                Academic Term
              </label>
              <input
                type="text"
                value={formData.term}
                onChange={(e) => setFormData({ ...formData, term: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="First Term"
                required
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                Academic Session
              </label>
              <input
                type="text"
                value={formData.academicYear}
                onChange={(e) => setFormData({ ...formData, academicYear: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="2025/2026"
                required
              />
            </div>
          </div>

          {/* Form Teacher & Principal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                Form Teacher Name
              </label>
              <input
                type="text"
                value={formData.teacherName}
                onChange={(e) => setFormData({ ...formData, teacherName: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="Mrs. Victoria Adeleke"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                Principal / Head of School
              </label>
              <input
                type="text"
                value={formData.principalName}
                onChange={(e) => setFormData({ ...formData, principalName: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="Dr. Alistair Montgomery"
              />
            </div>
          </div>

          {/* Next Term Resumption */}
          <div className="space-y-1.5">
            <label className="text-slate-200 font-medium text-xs block">
              Next Term Resumption Date
            </label>
            <input
              type="text"
              value={formData.nextTermResumption}
              onChange={(e) => setFormData({ ...formData, nextTermResumption: e.target.value })}
              className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
              placeholder="Monday, 12th January 2026"
            />
          </div>

          {/* School Address & LGA / State */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                Official School Address
              </label>
              <input
                type="text"
                value={formData.schoolAddress}
                onChange={(e) => setFormData({ ...formData, schoolAddress: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="No 1 Kings & Queens Close"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-slate-200 font-medium text-xs block">
                LGA / State / Contact Info
              </label>
              <input
                type="text"
                value={formData.schoolContact}
                onChange={(e) => setFormData({ ...formData, schoolContact: e.target.value })}
                className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
                placeholder="Idemili North L.G.A, Anambra State"
              />
            </div>
          </div>

          {/* School Fee Account Details */}
          <div className="space-y-1.5">
            <label className="text-slate-200 font-medium text-xs block">
              School Account / Fee Payment Details (Bottom of Report Card)
            </label>
            <input
              type="text"
              value={formData.accountDetails || ""}
              onChange={(e) => setFormData({ ...formData, accountDetails: e.target.value })}
              className="w-full h-11 px-3.5 rounded-lg bg-[#0B0F19] border border-slate-700 text-white text-sm focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/25"
              placeholder="School Name, Bank Name & Account Number"
            />
          </div>

          {/* School-Wide Sandbox / Staff Testing Mode (School Admin) */}
          {!isTeacherSession && (
            <div className="bg-[#0B0F19] border border-white/10 rounded-xl p-4 flex items-center justify-between gap-3">
              <div className="space-y-0.5">
                <div className="text-xs font-semibold text-blue-300 flex items-center gap-1.5">
                  <FlaskConical className="w-3.5 h-3.5 text-blue-400" />
                  <span>Whole-School Sandbox Testing Mode</span>
                </div>
                <div className="text-xs text-slate-400">
                  Allows staff and teachers in this school to test grade synchronization without payment barriers.
                </div>
              </div>
              <button
                type="button"
                onClick={handleToggleSchoolSandbox}
                className={`px-3.5 py-2 rounded-lg text-xs font-semibold shrink-0 transition-all cursor-pointer ${
                  schoolSandboxActive
                    ? "bg-blue-600 text-white hover:bg-blue-500"
                    : "btn-secondary-outline"
                }`}
              >
                {schoolSandboxActive ? "Sandbox: ON" : "Sandbox: OFF"}
              </button>
            </div>
          )}

          {/* Sticky Bottom Actions inside form */}
          <div className="pt-4 pb-1 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-2.5 border-t border-white/10">
            <button
              type="button"
              onClick={onClose}
              className="btn-secondary-outline h-11 px-5 rounded-lg text-sm text-center"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary-emerald h-11 px-6 rounded-lg text-sm flex items-center justify-center gap-2"
            >
              <Check className="w-4 h-4" />
              <span>Save Configuration</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
