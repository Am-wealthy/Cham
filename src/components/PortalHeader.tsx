import React from "react";
import {
  GraduationCap,
  Sparkles,
  FileSpreadsheet,
  Award,
  Printer,
  Settings,
  User,
  School,
  ChevronDown,
  Share2,
  ShieldAlert,
  Layers,
  Lock,
} from "lucide-react";
import type { ClassMetadata, AppThemeConfig, SchoolAccount } from "../types";
import { ThemeSwitcher } from "./ThemeSwitcher";
import { isPaymentCompleted } from "../utils/paymentSecurity";

interface PortalHeaderProps {
  currentTab: "capture" | "matrix" | "report";
  onTabChange: (tab: "capture" | "matrix" | "report") => void;
  metadata: ClassMetadata;
  onOpenSettings: () => void;
  onOpenClassSetup: () => void;
  onResetData: () => void;
  onPrintAll: () => void;
  onOpenMoonGate?: () => void;
  studentCount: number;
  classAverage: number;
  themeConfig: AppThemeConfig;
  onThemeChange: (newConfig: AppThemeConfig) => void;
  adminSheetConnected?: boolean;
  activeSchool?: SchoolAccount | null;
  onOpenAuthModal?: () => void;
  onOpenTeacherInvite?: () => void;
  onSwitchClass?: () => void;
  onOpenResultsHub?: () => void;
  onOpenClassWork?: () => void;
  onOpenHeadAdmin?: () => void;
  isTeacherSession?: boolean;
  hasPaidSubscription?: boolean;
  onOpenPaymentModal?: () => void;
}

export const PortalHeader: React.FC<PortalHeaderProps> = ({
  currentTab,
  onTabChange,
  metadata,
  onOpenSettings,
  onOpenClassSetup,
  onPrintAll,
  onOpenMoonGate,
  themeConfig,
  onThemeChange,
  adminSheetConnected,
  activeSchool,
  onOpenAuthModal,
  onOpenTeacherInvite,
  onSwitchClass,
  onOpenResultsHub,
  onOpenClassWork,
  onOpenHeadAdmin,
  isTeacherSession,
  hasPaidSubscription = false,
  onOpenPaymentModal,
}) => {
  const isPaid = Boolean(hasPaidSubscription || isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term));

  const handleTabClick = (tab: "capture" | "matrix" | "report") => {
    const isCurrentPaid = Boolean(hasPaidSubscription || isPaymentCompleted(metadata.schoolId, metadata.className, metadata.term));
    if ((tab === "matrix" || tab === "report") && !isCurrentPaid) {
      if (onOpenPaymentModal) onOpenPaymentModal();
      return; // STRICT SECURITY: Stop! Never switch to matrix or report when unpaid
    }
    onTabChange(tab);
  };
  const displaySchoolName = (
    activeSchool?.schoolName ||
    metadata.schoolName ||
    "THE TEACHERS PRIDE"
  ).toUpperCase();
  const displaySchoolLogo = activeSchool?.schoolLogo || metadata.schoolLogoUrl;

  return (
    <header className="no-print sticky top-0 z-40 border-b border-white/[0.08] bg-[#0B0F19]/92 backdrop-blur-xl transition-all">
      <div className="w-full max-w-[1280px] xl:max-w-[1380px] 2xl:max-w-[1440px] mx-auto px-2.5 sm:px-6 central-content-container">
        <div className="flex items-center justify-between h-14 sm:h-16 gap-1.5 sm:gap-4 min-w-0">
          {/* Left: School Identity, Non-Clickable Class & Term Pills */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl overflow-hidden border border-white/[0.12] bg-[#111827] p-0.5 shrink-0 flex items-center justify-center">
              <img
                src={
                  (displaySchoolLogo && displaySchoolLogo.trim()) ||
                  "/assets/website_logo_square.jpg"
                }
                alt="Logo"
                className="w-full h-full object-cover rounded-lg"
                onError={(e) => {
                  (e.target as HTMLImageElement).src = "/assets/website_logo_square.jpg";
                }}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center px-2 sm:px-2.5 py-0.5 rounded-full text-[11px] sm:text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30 shrink-0 whitespace-nowrap select-none">
                  {metadata.className || "Class"}
                </span>

                <span className="hidden sm:inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-slate-800/80 text-slate-300 border border-white/[0.08] shrink-0 whitespace-nowrap select-none">
                  {metadata.term || "1st Term"}
                </span>
              </div>

              <div className="text-[11px] text-slate-400 truncate hidden lg:flex items-center gap-1.5 mt-0.5 max-w-[200px] xl:max-w-[240px]">
                <span className="truncate">
                  {activeSchool?.accountType === "individual"
                    ? `Teacher: ${activeSchool.teacherName || activeSchool.principalName}`
                    : activeSchool?.principalName
                    ? `Principal: ${activeSchool.principalName}`
                    : metadata.teacherName || "Form Teacher"}
                </span>
                {metadata.academicYear && (
                  <>
                    <span className="opacity-40">•</span>
                    <span className="tabular-nums shrink-0">{metadata.academicYear}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Center: Horizontally Scrollable Mode Switcher (Desktop) */}
          <nav
            aria-label="Portal sections"
            className="hidden md:flex items-center gap-1.5 overflow-x-auto no-scrollbar bg-[#111827] p-1 rounded-xl border border-white/[0.08] shrink-0"
          >
            <button
              type="button"
              onClick={() => handleTabClick("capture")}
              className={`flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                currentTab === "capture"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/60 font-medium"
              }`}
            >
              <Sparkles
                className={`w-3.5 h-3.5 shrink-0 ${
                  currentTab === "capture" ? "text-white" : "text-slate-400"
                }`}
              />
              <span>Scan Sheet</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabClick("matrix")}
              className={`flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                currentTab === "matrix"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/60 font-medium"
              }`}
            >
              <FileSpreadsheet
                className={`w-3.5 h-3.5 shrink-0 ${
                  currentTab === "matrix" ? "text-white" : "text-slate-400"
                }`}
              />
              <span>Sheet Matrix</span>
              {!isPaid && (
                <Lock className={`w-3 h-3 shrink-0 ml-0.5 ${currentTab === "matrix" ? "text-white" : "text-slate-400"}`} />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick("report")}
              className={`flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs whitespace-nowrap shrink-0 transition-all cursor-pointer ${
                currentTab === "report"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white hover:bg-slate-800/60 font-medium"
              }`}
            >
              <Award
                className={`w-3.5 h-3.5 shrink-0 ${
                  currentTab === "report" ? "text-white" : "text-slate-400"
                }`}
              />
              <span>Report Cards</span>
              {!isPaid && (
                <Lock className={`w-3 h-3 shrink-0 ml-0.5 ${currentTab === "report" ? "text-white" : "text-slate-400"}`} />
              )}
            </button>
          </nav>

          {/* Right: Crisp Outline Secondary Actions, Profile & Settings */}
          <div className="flex items-center justify-end gap-1 sm:gap-1.5 min-w-0 shrink">
            {!isTeacherSession ? (
              <button
                type="button"
                onClick={onOpenAuthModal}
                className="flex items-center gap-1 sm:gap-1.5 min-h-[34px] sm:min-h-[36px] min-w-0 px-2 sm:px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 hover:border-slate-500 text-slate-200 text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
                title="School Account & Supabase Profile"
              >
                {activeSchool?.schoolLogo ? (
                  <img
                    src={activeSchool.schoolLogo}
                    alt=""
                    className="w-4 h-4 rounded-full object-contain border border-white/15 shrink-0"
                  />
                ) : (
                  <School className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                )}
                <span className="inline max-w-[56px] sm:max-w-[120px] xl:max-w-[150px] truncate font-medium text-xs">
                  {activeSchool
                    ? (activeSchool.accountType === "individual" ? (activeSchool.teacherName || activeSchool.schoolName) : activeSchool.schoolName)
                    : "Sign In"}
                </span>
              </button>
            ) : (
              <div
                className="flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-white/[0.08] bg-[#111827] text-slate-200 text-xs font-medium select-none whitespace-nowrap"
                title={`Connected to ${activeSchool ? activeSchool.schoolName : "School Portal"}`}
              >
                {activeSchool?.schoolLogo ? (
                  <img
                    src={activeSchool.schoolLogo}
                    alt=""
                    className="w-4 h-4 rounded-full object-contain border border-white/15 shrink-0"
                  />
                ) : (
                  <School className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                )}
                <span className="hidden lg:inline max-w-[120px] truncate text-xs">
                  {activeSchool ? activeSchool.schoolName : "Staff Portal"}
                </span>
              </div>
            )}

            {!isTeacherSession && activeSchool && onOpenTeacherInvite && (
              <button
                type="button"
                onClick={onOpenTeacherInvite}
                className="hidden sm:flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 hover:border-slate-500 text-slate-200 text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
                title="Generate & Copy Staff Direct Access Link"
              >
                <Share2 className="w-3.5 h-3.5 text-slate-300 shrink-0" />
                <span className="hidden 2xl:inline">Staff Link</span>
              </button>
            )}

            {!isTeacherSession && activeSchool && onOpenResultsHub && (
              <button
                type="button"
                onClick={onOpenResultsHub}
                className="hidden md:flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 hover:border-slate-500 text-slate-200 text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
                title="Monitor Live Class Work & Open Master Broadsheets"
              >
                <Layers className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="hidden 2xl:inline">Class Hub</span>
              </button>
            )}

            {isTeacherSession && onOpenClassWork && (
              <button
                type="button"
                onClick={onOpenClassWork}
                className="flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 hover:border-slate-500 text-slate-200 text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
                title="View Active Class Work & Personal Files"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                <span className="hidden sm:inline">My Class Work</span>
              </button>
            )}

            {!isTeacherSession && onOpenHeadAdmin && (
              <button
                type="button"
                onClick={onOpenHeadAdmin}
                className="hidden xl:flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 hover:border-slate-500 text-slate-200 text-xs font-medium transition-all cursor-pointer whitespace-nowrap"
                title="Head Administrator Portal (boboike600@gmail.com)"
              >
                <ShieldAlert className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                <span className="hidden 2xl:inline">Head Admin</span>
              </button>
            )}

            {activeSchool?.registeredClasses &&
              activeSchool.registeredClasses.length > 1 &&
              onSwitchClass && (
                <button
                  type="button"
                  onClick={onSwitchClass}
                  className="hidden lg:flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                  title="Switch Class"
                >
                  <GraduationCap className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                  <span className="max-w-[70px] truncate">
                    {metadata.className || "Class"}
                  </span>
                  <ChevronDown className="w-3 h-3 text-slate-400 shrink-0" />
                </button>
              )}

            <ThemeSwitcher themeConfig={themeConfig} onThemeChange={onThemeChange} />

            <button
              type="button"
              onClick={onPrintAll}
              className="hidden sm:flex items-center gap-1.5 min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 text-slate-200 hover:text-white text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
              title="Print All Cards"
            >
              <Printer className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden 2xl:inline">Print</span>
            </button>

            {!isTeacherSession && (
              <button
                type="button"
                onClick={onOpenSettings}
                className="min-w-[34px] min-h-[34px] sm:min-w-[36px] sm:min-h-[36px] p-1.5 sm:p-2 rounded-xl border border-slate-700 bg-transparent hover:bg-slate-800/70 text-slate-300 hover:text-white transition-colors cursor-pointer flex items-center justify-center shrink-0"
                title="School Account Portal & Settings"
                aria-label="Settings"
              >
                <Settings className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={!isTeacherSession ? onOpenClassSetup : onOpenClassWork}
              className="relative w-8 h-8 sm:w-9 sm:h-9 rounded-full bg-[#111827] border border-slate-700 hover:border-blue-500 flex items-center justify-center shrink-0 overflow-hidden transition-all cursor-pointer"
              title={`Logged in as: ${metadata.teacherName} (${metadata.className})`}
              aria-label="Profile and Class Setup"
            >
              {metadata.teacherPhotoUrl ? (
                <img
                  src={metadata.teacherPhotoUrl}
                  alt="Teacher"
                  className="w-full h-full object-cover"
                />
              ) : (
                <User className="w-4 h-4 text-slate-300" />
              )}
              {adminSheetConnected && (
                <div
                  className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 rounded-full ring-2 ring-[#0B0F19]"
                  title="Admin Google Sheet Connected"
                />
              )}
            </button>
          </div>
        </div>

        {/* Mobile & Tablet Horizontally Scrollable Navigation Bar (Zero Truncation) */}
        <div className="md:hidden pb-2.5 pt-1">
          <div className="w-full overflow-x-auto no-scrollbar flex items-center gap-1 bg-[#111827] p-1 rounded-xl border border-white/[0.08]">
            <button
              type="button"
              onClick={() => handleTabClick("capture")}
              className={`flex items-center justify-center gap-1 sm:gap-1.5 min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap shrink-0 flex-1 min-w-fit transition-all cursor-pointer ${
                currentTab === "capture"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white font-medium"
              }`}
            >
              <Sparkles
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                  currentTab === "capture" ? "text-white" : "text-slate-400"
                }`}
              />
              <span>Scan Sheet</span>
            </button>

            <button
              type="button"
              onClick={() => handleTabClick("matrix")}
              className={`flex items-center justify-center gap-1 sm:gap-1.5 min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap shrink-0 flex-1 min-w-fit transition-all cursor-pointer ${
                currentTab === "matrix"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white font-medium"
              }`}
            >
              <FileSpreadsheet
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                  currentTab === "matrix" ? "text-white" : "text-slate-400"
                }`}
              />
              <span>Sheet Matrix</span>
              {!isPaid && (
                <Lock className={`w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 ${currentTab === "matrix" ? "text-white" : "text-slate-400"}`} />
              )}
            </button>

            <button
              type="button"
              onClick={() => handleTabClick("report")}
              className={`flex items-center justify-center gap-1 sm:gap-1.5 min-h-[36px] py-1.5 px-1.5 sm:px-3 rounded-lg text-[11px] sm:text-xs whitespace-nowrap shrink-0 flex-1 min-w-fit transition-all cursor-pointer ${
                currentTab === "report"
                  ? "bg-[#2563EB] text-white font-semibold shadow-sm"
                  : "text-slate-400 hover:text-white font-medium"
              }`}
            >
              <Award
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0 ${
                  currentTab === "report" ? "text-white" : "text-slate-400"
                }`}
              />
              <span>Report Cards</span>
              {!isPaid && (
                <Lock className={`w-2.5 h-2.5 sm:w-3 sm:h-3 shrink-0 ${currentTab === "report" ? "text-white" : "text-slate-400"}`} />
              )}
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
