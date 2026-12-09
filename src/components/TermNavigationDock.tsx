import React from "react";
import { Calendar, CheckCircle2, Sparkles, Layers, ArrowRight } from "lucide-react";

interface TermNavigationDockProps {
  currentTerm: string;
  onSwitchTerm: (term: "1st Term" | "2nd Term" | "3rd Term") => void;
  className?: string;
  variant?: "floating" | "inline";
  totalStudents?: number;
  annualEligibleCount?: number;
  termStudentCounts?: Record<"1st Term" | "2nd Term" | "3rd Term", number>;
}

export const TermNavigationDock: React.FC<TermNavigationDockProps> = ({
  currentTerm,
  onSwitchTerm,
  className = "",
  variant = "floating",
  totalStudents,
  annualEligibleCount,
  termStudentCounts,
}) => {
  const terms: Array<{
    id: "1st Term" | "2nd Term" | "3rd Term";
    label: string;
    sublabel: string;
    badge?: string;
    count?: number;
  }> = [
    {
      id: "1st Term",
      label: "1st Term",
      sublabel:
        termStudentCounts !== undefined
          ? termStudentCounts["1st Term"] > 0
            ? `${termStudentCounts["1st Term"]} Students`
            : "Empty (No data yet)"
          : "Foundation",
      count: termStudentCounts ? termStudentCounts["1st Term"] : undefined,
    },
    {
      id: "2nd Term",
      label: "2nd Term",
      sublabel:
        termStudentCounts !== undefined
          ? termStudentCounts["2nd Term"] > 0
            ? `${termStudentCounts["2nd Term"]} Students`
            : "Empty (No data yet)"
          : "Mid-Session",
      count: termStudentCounts ? termStudentCounts["2nd Term"] : undefined,
    },
    {
      id: "3rd Term",
      label: "3rd Term",
      sublabel:
        termStudentCounts !== undefined
          ? termStudentCounts["3rd Term"] > 0
            ? `${termStudentCounts["3rd Term"]} Students`
            : "Empty (No data yet)"
          : "Promotion",
      badge: "Annual Result",
      count: termStudentCounts ? termStudentCounts["3rd Term"] : undefined,
    },
  ];

  const isThirdTerm = (currentTerm || "").toLowerCase().includes("3") || (currentTerm || "").toLowerCase().includes("third");
  const isSecondTerm = (currentTerm || "").toLowerCase().includes("2") || (currentTerm || "").toLowerCase().includes("second");
  const activeIndex = isThirdTerm ? 2 : isSecondTerm ? 1 : 0;

  if (variant === "inline") {
    return (
      <div className={`w-full bg-[#111827] border border-white/[0.08] rounded-2xl p-5 sm:p-6 shadow-xl space-y-4 dynamic-card ${className}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-3.5 border-b border-white/[0.08]">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <Calendar className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#F8FAFC] font-display flex items-center gap-2 flex-wrap">
                <span>Academic Term Navigation</span>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/15 text-blue-300 border border-blue-500/30">
                  {currentTerm}
                </span>
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Toggle terms to enter and manage marks. Data is saved per term.
              </p>
            </div>
          </div>

          {isThirdTerm && totalStudents !== undefined && annualEligibleCount !== undefined && (
            <div className="text-xs font-mono-code tabular-nums text-slate-300 bg-[#0B0F19] px-3 py-1.5 rounded-xl border border-white/[0.08] shrink-0">
              <span className="text-emerald-400 font-bold">{annualEligibleCount}</span> / {totalStudents} annual eligible
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {terms.map((t, idx) => {
            const isActive = idx === activeIndex;

            return (
              <button
                key={`inline-term-${t.id}`}
                type="button"
                onClick={() => onSwitchTerm(t.id)}
                className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between group min-h-[56px] ${
                  isActive
                    ? "bg-blue-500/15 text-[#F8FAFC] border-blue-500 shadow-sm"
                    : "bg-[#0B0F19] hover:bg-slate-800/60 text-slate-300 hover:text-white border-slate-800"
                }`}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-semibold">{t.label}</span>
                    {t.badge && (
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${
                          isActive
                            ? "bg-blue-500/20 text-blue-200 border border-blue-400/30"
                            : "bg-slate-800 text-slate-400 border border-slate-700"
                        }`}
                      >
                        {t.badge}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] block mt-0.5 text-slate-400 tabular-nums">
                    {t.sublabel}
                  </span>
                </div>
                <div
                  className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-transform group-hover:translate-x-0.5 ${
                    isActive
                      ? "bg-[#2563EB] text-white"
                      : "bg-slate-800 text-slate-400 border border-slate-700"
                  }`}
                >
                  {isActive ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ArrowRight className="w-3 h-3" />}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // Floating Midnight Slate Bottom Dock with Smooth Sliding Royal Blue Indicator
  return (
    <div
      className={`no-print fixed bottom-3 sm:bottom-4 inset-x-0 mx-auto z-40 w-[calc(100%-1.5rem)] max-w-[420px] transition-all pointer-events-auto ${className}`}
      style={{
        filter: "drop-shadow(0 16px 32px rgba(0, 0, 0, 0.72))",
      }}
    >
      <div className="relative bg-[#111827]/95 backdrop-blur-2xl border border-white/[0.1] rounded-2xl p-1 shadow-2xl">
        <div className="relative grid grid-cols-3 items-center">
          {/* Smooth Sliding Active Indicator */}
          <div
            aria-hidden="true"
            className="absolute top-0 bottom-0 left-0 w-1/3 rounded-xl bg-[#2563EB] shadow-sm transition-transform duration-300 ease-out pointer-events-none"
            style={{
              transform: `translateX(${activeIndex * 100}%)`,
            }}
          />

          {terms.map((t, idx) => {
            const isActive = idx === activeIndex;

            return (
              <button
                key={`dock-term-${t.id}`}
                type="button"
                onClick={() => onSwitchTerm(t.id)}
                className={`relative z-10 w-full min-w-0 min-h-[40px] px-2 py-1.5 rounded-xl text-xs transition-colors cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  isActive
                    ? "text-white font-semibold"
                    : "text-slate-400 hover:text-slate-200 font-medium"
                }`}
                title={`Switch to ${t.label}`}
              >
                <span>{t.label}</span>
                {t.count !== undefined && (
                  <span
                    className={`text-[10px] px-1.5 py-0.5 rounded-full font-mono-code tabular-nums shrink-0 hidden xs:inline-block ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-slate-800 text-slate-400"
                    }`}
                  >
                    {t.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
