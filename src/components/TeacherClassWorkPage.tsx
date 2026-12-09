import React, { useState, useEffect } from "react";
import {
  FileSpreadsheet,
  Users,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
  Sparkles,
  Lock,
  ArrowRight,
  RefreshCw,
  School,
  FolderLock,
  AlertTriangle,
  Send,
  Loader2,
  X,
} from "lucide-react";
import { SchoolAccount, TeacherSyncLog } from "../types";
import { getTeacherSyncLogs, saveTeacherSyncLog } from "../utils/supabaseClient";
import {
  checkAndAutoPurgeExpiredSessions,
  getAnnualRetentionStatus,
  purgeClassResultsEverywhere,
} from "../utils/sessionRetentionManager";

interface TeacherClassWorkPageProps {
  isOpen: boolean;
  onClose: () => void;
  activeSchool: SchoolAccount | null;
  currentClass: string;
  teacherName: string;
  term: string;
  academicYear: string;
  studentCount: number;
  inviteExpiresAt?: string;
  inviteDuration?: string;
  isInviteExpired?: boolean;
  onTriggerSyncToGoogle?: () => void;
  isSyncing?: boolean;
  lastSyncedSheetUrl?: string;
}

export const TeacherClassWorkPage: React.FC<TeacherClassWorkPageProps> = ({
  isOpen,
  onClose,
  activeSchool,
  currentClass,
  teacherName,
  term,
  academicYear,
  studentCount,
  inviteExpiresAt,
  inviteDuration = "24hrs",
  isInviteExpired,
  onTriggerSyncToGoogle,
  isSyncing,
  lastSyncedSheetUrl,
}) => {
  const [personalFiles, setPersonalFiles] = useState<TeacherSyncLog[]>([]);
  const [isLoadingLogs, setIsLoadingLogs] = useState<boolean>(false);
  const [retentionStatus, setRetentionStatus] = useState<any>(null);

  // Fetch only this teacher's personal files (strict privacy isolation)
  const loadPersonalFiles = () => {
    if (!activeSchool?.id || !teacherName) return;
    setIsLoadingLogs(true);
    try {
      const logs = getTeacherSyncLogs(activeSchool.id, teacherName);
      setPersonalFiles(logs);
    } catch (e) {
      console.warn("Failed to load teacher sync logs:", e);
    } finally {
      setIsLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (isOpen && activeSchool?.id && teacherName) {
      loadPersonalFiles();
    }
  }, [isOpen, activeSchool?.id, teacherName]);

  useEffect(() => {
    if (isOpen && activeSchool?.id) {
      checkAndAutoPurgeExpiredSessions(activeSchool.id).then(() => {
        const status = getAnnualRetentionStatus(activeSchool.id, currentClass, academicYear);
        setRetentionStatus(status);
      });
    }
  }, [isOpen, activeSchool?.id, currentClass, academicYear]);

  if (!isOpen || !activeSchool) return null;

  // Format duration label
  const durationLabel =
    inviteDuration === "2days"
      ? "2 Days Access"
      : inviteDuration === "1week"
      ? "1 Week Access"
      : "24 Hours Access";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-md overflow-y-auto">
      <div className="relative w-full max-w-4xl bg-[#111827] border border-white/[0.08] rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 bg-[#111827] border-b border-white/[0.08] flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/30 flex items-center justify-center text-blue-400 shrink-0">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-heading text-base sm:text-lg font-bold text-white tracking-tight truncate">
                  Teacher Class Monitor &amp; Sheet Hub
                </h2>
                <span className="px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-500/10 text-blue-300 border border-blue-500/25 select-none">
                  {currentClass || "Active Classroom"}
                </span>
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                Form Teacher: <strong className="text-slate-100">{teacherName || "Teacher"}</strong> • {activeSchool.schoolName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="btn-secondary-outline p-2 rounded-lg text-slate-400 hover:text-white shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-6">
          {/* Expiration Warning if expired */}
          {isInviteExpired ? (
            <div className="p-4 rounded-xl bg-red-950/60 border border-red-500/40 text-red-200 text-xs flex items-center gap-3">
              <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
              <div>
                <strong className="block text-white font-semibold">Invite Access Period Expired</strong>
                The {durationLabel} access duration configured by the school administrator has ended. Please request a new invite link from the principal.
              </div>
            </div>
          ) : (
            /* Active Access Badge Banner */
            <div className="p-4 rounded-xl bg-[#0B0F19] border border-emerald-500/25 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-emerald-300 flex-wrap">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  Authorized Form Teacher Access: <strong className="text-white">{durationLabel}</strong>
                </span>
                {inviteExpiresAt && (
                  <span className="text-[11px] text-slate-400 font-mono-code tabular-nums">
                    (Valid until {new Date(inviteExpiresAt).toLocaleDateString()})
                  </span>
                )}
              </div>
              <span className="text-xs text-emerald-300 font-medium bg-emerald-500/15 px-2.5 py-0.5 rounded-full border border-emerald-500/30 select-none">
                No Admin Setup Needed
              </span>
            </div>
          )}

          {/* 10-Day Annual Session Retention Notification */}
          {retentionStatus?.isActive && (
            <div className="p-4 rounded-xl bg-[#0B0F19] border border-blue-500/30 text-slate-200 flex items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-2.5">
                <Clock className="w-4 h-4 text-blue-400 shrink-0" />
                <div>
                  <p className="font-semibold text-white text-xs tabular-nums">
                    10-Day Annual Session Retention: {retentionStatus.timeInfo?.formattedCountdown || "Active"}
                  </p>
                  <p className="text-xs text-slate-400 mt-0.5">
                    1st, 2nd, 3rd term and annual results will be automatically cleared in 10 days to start the next session.
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Current Class Workspace Card */}
          <div className="p-5 sm:p-6 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-4">
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <span className="text-xs font-semibold text-blue-400 uppercase tracking-wider">
                  Class Currently Being Worked On
                </span>
                <h3 className="font-heading text-xl sm:text-2xl font-bold text-white mt-0.5">
                  {currentClass} Assessment
                </h3>
                <p className="text-xs text-slate-400 mt-1 tabular-nums">
                  Term: <strong className="text-slate-100">{term}</strong> • Academic Session:{" "}
                  <strong className="text-slate-100">{academicYear}</strong> • Students Loaded:{" "}
                  <strong className="text-blue-300">{studentCount}</strong>
                </p>
              </div>

              {/* One-Click Sync Button */}
              <button
                type="button"
                onClick={onTriggerSyncToGoogle}
                disabled={isSyncing || studentCount === 0}
                className="btn-primary-emerald px-5 py-2.5 rounded-lg text-xs sm:text-sm flex items-center gap-2 disabled:opacity-50 shrink-0"
              >
                {isSyncing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Syncing to School Sheet...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    <span>Sync {currentClass} to Admin Sheet</span>
                  </>
                )}
              </button>
            </div>

            {/* Explanatory Notice */}
            <div className="p-3.5 bg-[#111827] rounded-lg border border-white/[0.08] text-xs text-slate-400 flex items-center gap-2.5">
              <Sparkles className="w-4 h-4 text-blue-400 shrink-0" />
              <span>
                <strong className="text-slate-200">Zero Configuration:</strong> When you click sync, results automatically save to the school's
                connected Google Sheet link set by the school admin and immediately show in the Admin Results Page.
              </span>
            </div>

            {lastSyncedSheetUrl && (
              <div className="p-3.5 bg-emerald-950/35 rounded-lg border border-emerald-500/30 flex items-center justify-between gap-3 text-xs flex-wrap">
                <span className="text-emerald-300 font-medium">Latest spreadsheet successfully synced.</span>
                <a
                  href={lastSyncedSheetUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-primary-emerald px-3 py-1.5 rounded-lg flex items-center gap-1.5 text-xs"
                >
                  <span>Open Synced Sheet</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            )}
          </div>

          {/* Teacher's Isolated Personal Files Grid */}
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-2">
                <FolderLock className="w-4 h-4 text-blue-400" />
                <h4 className="font-heading text-xs font-bold text-white uppercase tracking-wider tabular-nums">
                  My Personal Synced Broadsheets ({personalFiles.length})
                </h4>
              </div>
              <span className="text-xs text-slate-400">
                Only visible to {teacherName || "you"}
              </span>
            </div>

            {personalFiles.length === 0 ? (
              <div className="p-6 rounded-xl bg-[#0B0F19] border border-white/[0.08] text-center space-y-1.5">
                <FileSpreadsheet className="w-8 h-8 text-slate-500 mx-auto" />
                <p className="text-xs text-slate-300">
                  No previous spreadsheets synced yet for this teacher account.
                </p>
                <p className="text-xs text-slate-500">
                  Click "Sync {currentClass} to Admin Sheet" above to sync your first broadsheet.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {personalFiles.map((file, idx) => (
                  <div
                    key={`personal-file-${file.id}-${idx}`}
                    className="p-4 rounded-xl bg-[#0B0F19] border border-white/[0.08] space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-500/10 text-blue-300 border border-blue-500/25 text-xs font-medium select-none">
                          {file.class_name}
                        </span>
                        <h5 className="font-heading text-sm font-bold text-white mt-1.5 line-clamp-1">
                          {file.sheet_title || `${file.class_name} Broadsheet`}
                        </h5>
                      </div>
                      <span className="text-[11px] text-slate-400 font-mono-code tabular-nums shrink-0">
                        {new Date(file.synced_at).toLocaleDateString()}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-xs pt-2 border-t border-white/[0.06]">
                      <span className="text-slate-400 tabular-nums">
                        {file.student_count} Students Synced
                      </span>
                      <a
                        href={file.generated_sheet_url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-blue-400 hover:text-blue-300 font-semibold flex items-center gap-1"
                      >
                        <span>Open Sheet</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
