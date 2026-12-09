import React from "react";
import { Lock, CreditCard, ArrowLeft, ShieldAlert } from "lucide-react";
import { ClassMetadata } from "../types";

interface PaymentBlockedGateProps {
  metadata: ClassMetadata;
  onOpenPaymentModal: () => void;
  onBackToCapture: () => void;
  targetViewName?: string;
}

export const PaymentBlockedGate: React.FC<PaymentBlockedGateProps> = ({
  metadata,
  onOpenPaymentModal,
  onBackToCapture,
  targetViewName = "Sheet Matrix & Report Cards",
}) => {
  return (
    <div className="w-full max-w-2xl mx-auto my-8 p-6 sm:p-8 rounded-2xl bg-[#111827] border border-white/[0.08] shadow-xl text-center space-y-6 animate-fade-in">
      <div className="mx-auto w-14 h-14 rounded-2xl bg-[#2563EB]/15 border border-[#2563EB]/30 flex items-center justify-center text-blue-400">
        <Lock className="w-7 h-7" />
      </div>

      <div className="space-y-2.5">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/15 border border-blue-500/30 text-blue-300 text-xs font-medium select-none">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Subscription Access Required</span>
        </div>
        <h2 className="font-heading text-xl sm:text-2xl font-bold text-[#F8FAFC] tracking-tight">
          Unlock {targetViewName}
        </h2>
        <p className="text-sm text-slate-300 max-w-lg mx-auto leading-relaxed">
          The calculation for <strong className="text-white font-semibold">{metadata.className || "Class"}</strong> (
          <span className="text-slate-200">{metadata.term || "1st Term"}</span>) is completed and saved.
          Complete your subscription to access the interactive Sheet Matrix and official Report Cards.
        </p>
      </div>

      <div className="p-5 rounded-xl bg-[#0B0F19] border border-white/[0.08] text-left text-xs space-y-3 text-slate-300 max-w-md mx-auto">
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
          <span className="text-slate-400">Class Target</span>
          <span className="font-mono-code font-semibold text-white">{metadata.className || "Class"}</span>
        </div>
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
          <span className="text-slate-400">Academic Session</span>
          <span className="font-mono-code tabular-nums font-semibold text-white">
            {metadata.academicYear || "2025/2026"} • {metadata.term || "1st Term"}
          </span>
        </div>
        <div className="flex items-center justify-between border-b border-white/[0.06] pb-2.5">
          <span className="text-slate-400">Pricing Rate</span>
          <span className="font-medium text-blue-300">Set by Super Administrator per student</span>
        </div>
        <div className="flex items-center justify-between">
          <span className="text-slate-400">Access Status</span>
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800 border border-slate-700 text-slate-200 text-xs font-medium select-none">
            <Lock className="w-3 h-3 text-slate-400" />
            <span>Locked until subscription</span>
          </span>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
        <button
          type="button"
          onClick={onOpenPaymentModal}
          className="btn-primary-blue w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <CreditCard className="w-4 h-4" />
          <span>Open Payment Tab &amp; Subscribe</span>
        </button>

        <button
          type="button"
          onClick={onBackToCapture}
          className="btn-secondary-outline w-full sm:w-auto min-h-[44px] px-5 py-2.5 rounded-xl text-sm flex items-center justify-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4 text-slate-300" />
          <span>Back to Scan Sheet</span>
        </button>
      </div>

      <div className="text-[11px] text-slate-500 font-mono-code">
        Secured via Squad Co Gateway
      </div>
    </div>
  );
};
